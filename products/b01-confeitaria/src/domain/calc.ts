import { priceFor } from '../../../../packages/factory/src/money.ts';
import type { Channel, FixedCost, Ingredient, Recipe, Settings } from './model.ts';
import { compatible, toBase } from './units.ts';

/**
 * Cálculos do app. Tudo em centavos; frações ficam em ponto flutuante até o fim e o resultado
 * final é arredondado para cima (custo nunca é subestimado). O custo por porção é a soma das partes
 * já arredondadas, para a conta mostrada fechar centavo a centavo.
 */

export interface LineCost {
  ingredientId: string;
  name: string;
  qty: number;
  unit: string;
  costCents: number;
}

export interface RecipeCost {
  ok: boolean;
  problems: string[];
  lines: LineCost[];
  ingredientsCents: number;
  laborCents: number;
  fixedShareCents: number;
  packagingCents: number;
  /** Custo da receita inteira (sem embalagem). */
  totalCents: number;
  /** Porções que sobram depois da perda. */
  effectivePortions: number;
  /** Partes do custo por porção, cada uma arredondada para cima. */
  perPortion: {
    ingredientsCents: number;
    laborCents: number;
    fixedShareCents: number;
    packagingCents: number;
  };
  /** Soma exata das partes de `perPortion`: a conta mostrada na tela sempre fecha. */
  perPortionCents: number;
}

/** Custo de uma quantidade de insumo, pela proporção da embalagem. */
export function ingredientCost(ing: Ingredient, qty: number, unit: Ingredient['unit']): number {
  if (!compatible(ing.unit, unit)) throw new Error(`unidade incompatível: ${ing.unit} x ${unit}`);
  const pkg = toBase(ing.packageQty, ing.unit);
  return (ing.packagePriceCents * toBase(qty, unit)) / pkg;
}

/** Custos fixos mensais por minuto de produção. */
export function fixedPerMinute(costs: FixedCost[], s: Pick<Settings, 'workHoursPerMonth'>): number {
  const total = costs.reduce((a, c) => a + c.monthlyCents, 0);
  return total / (s.workHoursPerMonth * 60);
}

export function recipeCost(
  r: Recipe,
  ingredients: Ingredient[],
  costs: FixedCost[],
  s: Pick<Settings, 'hourRateCents' | 'workHoursPerMonth'>,
): RecipeCost {
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const problems: string[] = [];
  const lines: LineCost[] = [];
  let ingredientsRaw = 0;
  for (const it of r.items) {
    const ing = byId.get(it.ingredientId);
    if (!ing) {
      problems.push('Um insumo desta receita foi apagado: edite a receita');
      continue;
    }
    if (!compatible(ing.unit, it.unit)) {
      problems.push(`${ing.name}: unidade da receita (${it.unit}) não combina com a da compra (${ing.unit})`);
      continue;
    }
    const c = ingredientCost(ing, it.qty, it.unit);
    ingredientsRaw += c;
    lines.push({ ingredientId: ing.id, name: ing.name, qty: it.qty, unit: it.unit, costCents: Math.ceil(c) });
  }
  const laborRaw = (r.prepMinutes * s.hourRateCents) / 60;
  const fixedRaw = r.prepMinutes * fixedPerMinute(costs, s);
  const totalRaw = ingredientsRaw + laborRaw + fixedRaw;
  const effectivePortions = (r.yieldPortions * (10_000 - r.lossBps)) / 10_000;
  const each = (raw: number) => (effectivePortions > 0 ? Math.ceil(raw / effectivePortions - 1e-9) : 0);
  const perPortion = {
    ingredientsCents: each(ingredientsRaw),
    laborCents: each(laborRaw),
    fixedShareCents: each(fixedRaw),
    packagingCents: r.packagingCents,
  };
  return {
    ok: problems.length === 0 && r.items.length > 0,
    problems: r.items.length === 0 ? ['Adicione pelo menos um insumo', ...problems] : problems,
    lines,
    ingredientsCents: Math.ceil(ingredientsRaw),
    laborCents: Math.ceil(laborRaw),
    fixedShareCents: Math.ceil(fixedRaw),
    packagingCents: r.packagingCents,
    totalCents: Math.ceil(totalRaw),
    effectivePortions,
    perPortion,
    perPortionCents:
      perPortion.ingredientsCents +
      perPortion.laborCents +
      perPortion.fixedShareCents +
      perPortion.packagingCents,
  };
}

export interface ChannelPrice {
  channelId: string;
  channelName: string;
  ok: boolean;
  reason?: string;
  /** Preço por porção, sem a taxa fixa (que é cobrada uma vez por pedido). */
  priceCents: number;
  feesCents: number;
  taxCents: number;
  profitCents: number;
  marginBps: number;
  /** Valor a somar UMA vez por pedido para cobrir a taxa fixa do canal (0 se não houver). */
  orderFeeCents: number;
  /** Dias desde a conferência da taxa. */
  rateAgeDays: number;
  stale: boolean;
}

/** Taxa conferida há mais que isso gera aviso (HIPÓTESE de projeto, ui-spec 3.4). */
export const STALE_DAYS = 90;
/** Preço de insumo mais velho que isso ganha etiqueta (ui-spec 3.2). */
export const INGREDIENT_PRICE_STALE_DAYS = 60;

export function daysBetween(fromIso: string, today: string): number {
  return Math.floor((Date.parse(today) - Date.parse(fromIso)) / 86_400_000);
}

/**
 * Preço por porção em cada canal: custo ÷ (1 − taxas − imposto − margem). A taxa entra dividindo,
 * não somando; o imposto é tratado como taxa sobre o preço. A taxa fixa do canal é POR PEDIDO:
 * vira `orderFeeCents` = taxa fixa ÷ (mesmo divisor), somado uma vez ao pedido, nunca por porção
 * (antes entrava em cada porção e um orçamento de 50 unidades cobrava a taxa 50 vezes).
 */
export function channelPrices(
  perPortionCents: number,
  list: Channel[],
  s: Pick<Settings, 'marginBps' | 'taxBps'>,
  today: string,
): ChannelPrice[] {
  return list
    .filter((c) => c.active)
    .map((c) => {
      const age = daysBetween(c.checkedAt, today);
      const base = {
        channelId: c.id,
        channelName: c.name,
        rateAgeDays: age,
        stale: age > STALE_DAYS,
      };
      if (c.percentBps + s.taxBps + s.marginBps >= 10_000)
        return {
          ...base,
          ok: false,
          reason: 'Taxas, imposto e margem somam 100% ou mais: não existe preço possível',
          priceCents: 0,
          feesCents: 0,
          taxCents: 0,
          profitCents: 0,
          marginBps: 0,
          orderFeeCents: 0,
        };
      const r = priceFor({
        costCents: perPortionCents,
        percentFeesBps: [c.percentBps, s.taxBps],
        targetMarginBps: s.marginBps,
      });
      const orderFeeCents = c.fixedCents
        ? priceFor({
            costCents: c.fixedCents,
            percentFeesBps: [c.percentBps, s.taxBps],
            targetMarginBps: s.marginBps,
          }).priceCents
        : 0;
      const taxCents = Math.round((r.priceCents * s.taxBps) / 10_000);
      return {
        ...base,
        ok: true,
        priceCents: r.priceCents,
        feesCents: r.feesCents - taxCents,
        taxCents,
        profitCents: r.profitCents,
        marginBps: r.marginBps,
        orderFeeCents,
      };
    });
}

/** Canais iniciais. Taxas do iFood lidas na calculadora oficial em 2026-12-13; a cliente confere as do seu contrato. */
export function defaultChannels(today: string): Omit<Channel, 'updatedAt'>[] {
  const ifoodSrc = 'https://blog-parceiros.ifood.com.br/calculadora-de-precificacao/';
  return [
    {
      id: 'balcao',
      name: 'Balcão (dinheiro)',
      percentBps: 0,
      fixedCents: 0,
      checkedAt: today,
      source: '',
      note: 'Sem taxa.',
      active: true,
      confirmed: true,
    },
    {
      id: 'pix',
      name: 'Pix',
      percentBps: 0,
      fixedCents: 0,
      checkedAt: today,
      source: '',
      note: 'Confira se o seu banco cobra tarifa no Pix recebido.',
      active: true,
      confirmed: false,
    },
    {
      id: 'whatsapp',
      name: 'WhatsApp (entrega própria)',
      percentBps: 0,
      fixedCents: 0,
      checkedAt: today,
      source: '',
      note: 'Se cobra entrega à parte, não precisa mudar.',
      active: true,
      confirmed: true,
    },
    {
      id: 'cartao',
      name: 'Cartão (maquininha)',
      percentBps: 0,
      fixedCents: 0,
      checkedAt: today,
      source: '',
      note: 'Preencha a taxa da sua maquininha (débito ou crédito).',
      active: true,
      confirmed: false,
    },
    {
      id: 'ifood-basico',
      name: 'Marketplace de delivery (ex.: iFood), plano básico',
      percentBps: 1_520,
      fixedCents: 0,
      checkedAt: '2026-12-13',
      source: ifoodSrc,
      note: 'Exemplo: 12% de comissão + 3,2% de pagamento online. Confira no seu contrato. App não afiliado ao iFood.',
      active: false,
      confirmed: false,
    },
    {
      id: 'ifood-entrega',
      name: 'Marketplace de delivery (ex.: iFood), plano com entrega',
      percentBps: 2_620,
      fixedCents: 0,
      checkedAt: '2026-12-13',
      source: ifoodSrc,
      note: 'Exemplo: 23% de comissão + 3,2% de pagamento online. Confira no seu contrato. App não afiliado ao iFood.',
      active: false,
      confirmed: false,
    },
  ];
}

export const DEMO_RECIPE_LIMIT = 3;

/** Dias sem backup que disparam o lembrete (HIPÓTESE de projeto, ui-spec 3.8). */
export const BACKUP_REMINDER_DAYS = 30;

/** Lembrete de backup: nunca feito ou feito há mais de 30 dias, só se houver algo a perder e não estiver adiado. */
export function backupDue(lastBackupAt: string, hasData: boolean, now: Date, snoozeUntil = ''): boolean {
  if (!hasData) return false;
  if (snoozeUntil && Date.parse(snoozeUntil) > now.getTime()) return false;
  if (!lastBackupAt) return true;
  return now.getTime() - Date.parse(lastBackupAt) > BACKUP_REMINDER_DAYS * 86_400_000;
}
