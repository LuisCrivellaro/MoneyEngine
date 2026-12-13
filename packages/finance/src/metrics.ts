import { ValidationError } from '../../shared/src/index.ts';
import { type MaxCacInput, maxCac } from './policy.ts';

/**
 * Fórmulas verificáveis de economia unitária e de mídia paga.
 * Valores em centavos (inteiros) e taxas em pontos-base (1% = 100), como no resto do pacote.
 * Resultados que dependem de projeção vêm marcados `hypothesis: true`: nunca são fato.
 */

const int = (v: number, k: string) => {
  if (!Number.isInteger(v) || v < 0) throw new ValidationError(`${k}: inteiro >= 0`);
  return v;
};

export interface UnitEconomicsInput extends Omit<MaxCacInput, 'targetMarginBps'> {
  /** CAC real ou estimado por venda (centavos). */
  cacCents: number;
}

export interface UnitEconomicsResult {
  priceCents: number;
  deductionsCents: number;
  variableCostsCents: number;
  /** Margem de contribuição por venda antes do anúncio. */
  contributionBeforeAdsCents: number;
  cacCents: number;
  /** Lucro por venda depois do anúncio (antes dos custos fixos). Negativo = cada venda dá prejuízo. */
  profitPerSaleCents: number;
  /** Lucro por venda / preço, em pontos-base. */
  profitMarginBps: number;
  /** ROAS mínimo para não ter prejuízo por venda = preço / margem antes do anúncio. null se a margem <= 0. */
  breakEvenRoas: number | null;
}

/** Lucro por venda com um CAC conhecido. Reaproveita as deduções do cálculo de CAC máximo. */
export function unitEconomics(i: UnitEconomicsInput): UnitEconomicsResult {
  int(i.cacCents, 'unit.cacCents');
  const base = maxCac({ ...i, targetMarginBps: 0 });
  const profit = base.contributionBeforeAdsCents - i.cacCents;
  return {
    priceCents: base.priceCents,
    deductionsCents: base.deductionsCents,
    variableCostsCents: base.variableCostsCents,
    contributionBeforeAdsCents: base.contributionBeforeAdsCents,
    cacCents: i.cacCents,
    profitPerSaleCents: profit,
    profitMarginBps: Math.round((profit * 10_000) / base.priceCents),
    breakEvenRoas:
      base.contributionBeforeAdsCents > 0
        ? Math.round((base.priceCents / base.contributionBeforeAdsCents) * 100) / 100
        : null,
  };
}

/** Vendas necessárias para cobrir os custos fixos do período. null se cada venda não deixa lucro. */
export function breakEvenUnits(fixedCostsCents: number, profitPerSaleCents: number): number | null {
  int(fixedCostsCents, 'breakEven.fixedCostsCents');
  if (!Number.isInteger(profitPerSaleCents))
    throw new ValidationError('breakEven.profitPerSaleCents: inteiro');
  if (profitPerSaleCents <= 0) return null;
  return Math.ceil(fixedCostsCents / profitPerSaleCents);
}

export interface ScenarioInput {
  name: string;
  sales: number;
  unit: UnitEconomicsInput;
  fixedCostsCents: number;
}

export interface ScenarioResult {
  name: string;
  sales: number;
  /** Faturamento bruto: preço × vendas (não é dinheiro recebido nem lucro). */
  grossRevenueCents: number;
  contributionCents: number;
  adSpendCents: number;
  fixedCostsCents: number;
  /** Lucro operacional = (lucro por venda × vendas) − custos fixos. */
  operatingProfitCents: number;
  hypothesis: true;
}

/** Cenários de projeção (pessimista, base, otimista...). Sempre hipótese. */
export function scenarios(list: ScenarioInput[]): ScenarioResult[] {
  return list.map((s) => {
    int(s.sales, `scenario.${s.name}.sales`);
    int(s.fixedCostsCents, `scenario.${s.name}.fixedCostsCents`);
    const u = unitEconomics(s.unit);
    return {
      name: s.name,
      sales: s.sales,
      grossRevenueCents: u.priceCents * s.sales,
      contributionCents: u.contributionBeforeAdsCents * s.sales,
      adSpendCents: u.cacCents * s.sales,
      fixedCostsCents: s.fixedCostsCents,
      operatingProfitCents: u.profitPerSaleCents * s.sales - s.fixedCostsCents,
      hypothesis: true,
    };
  });
}

/**
 * LTV projetado = margem de contribuição por compra × compras esperadas por cliente.
 * É hipótese até haver histórico; o LTV observado está em `ltvObserved`.
 */
export function ltvProjected(contributionPerPurchaseCents: number, expectedPurchases: number) {
  if (!Number.isInteger(contributionPerPurchaseCents))
    throw new ValidationError('ltv.contributionPerPurchaseCents: inteiro');
  if (!(expectedPurchases > 0)) throw new ValidationError('ltv.expectedPurchases: maior que zero');
  return {
    ltvCents: Math.round(contributionPerPurchaseCents * expectedPurchases),
    hypothesis: true as const,
  };
}

/** Meses para recuperar o CAC com a margem mensal por cliente (assinaturas). null se a margem <= 0. */
export function paybackMonths(cacCents: number, monthlyContributionCents: number): number | null {
  int(cacCents, 'payback.cacCents');
  if (monthlyContributionCents <= 0) return null;
  return Math.ceil(cacCents / monthlyContributionCents);
}

export interface AdStats {
  spendCents: number;
  impressions: number;
  clicks: number;
  conversions: number;
  /** Receita atribuída pela plataforma ou pelo rastreamento próprio (centavos). */
  revenueCents: number;
}

export interface AdMetrics {
  /** Cliques / impressões, em pontos-base. */
  ctrBps: number | null;
  /** Custo por mil impressões. */
  cpmCents: number | null;
  cpcCents: number | null;
  /** Custo por conversão (CPA). */
  cpaCents: number | null;
  /** Conversões / cliques, em pontos-base. */
  conversionRateBps: number | null;
  roas: number | null;
}

/** Métricas de mídia a partir de números brutos. Divisão por zero vira null (sem dado), nunca zero. */
export function adMetrics(s: AdStats): AdMetrics {
  for (const [k, v] of Object.entries(s)) int(v, `ads.${k}`);
  const div = (a: number, b: number, mult = 1) => (b > 0 ? Math.round((a * mult) / b) : null);
  return {
    ctrBps: div(s.clicks, s.impressions, 10_000),
    cpmCents: div(s.spendCents, s.impressions, 1000),
    cpcCents: div(s.spendCents, s.clicks),
    cpaCents: div(s.spendCents, s.conversions),
    conversionRateBps: div(s.conversions, s.clicks, 10_000),
    roas: s.spendCents > 0 ? Math.round((s.revenueCents / s.spendCents) * 100) / 100 : null,
  };
}

export type AdVerdict = 'cortar' | 'observar' | 'manter' | 'candidato_a_escala' | 'sem_dados';

/**
 * Leitura de um conjunto/criativo contra o CAC máximo. Regras conservadoras:
 * - sem conversão e gasto >= 1 CAC máximo → cortar;
 * - CPA acima do CAC máximo com pelo menos `minConversions` → cortar;
 * - CPA até o CAC máximo com poucas conversões → observar (amostra pequena);
 * - CPA até 80% do CAC máximo com amostra suficiente → candidato a escala (escala é decisão do Luis);
 * Nenhuma regra de lance (inclusive Bid Cap) garante ausência de prejuízo: o controle é o gasto real.
 */
export function readAdSet(
  s: AdStats,
  maxCacCents: number,
  minConversions = 10,
): { verdict: AdVerdict; reason: string } {
  int(maxCacCents, 'ads.maxCacCents');
  const m = adMetrics(s);
  if (s.spendCents === 0) return { verdict: 'sem_dados', reason: 'Sem gasto no período.' };
  if (maxCacCents === 0)
    return { verdict: 'cortar', reason: 'CAC máximo zero: a oferta não comporta mídia paga.' };
  if (s.conversions === 0)
    return s.spendCents >= maxCacCents
      ? { verdict: 'cortar', reason: 'Gastou ao menos 1 CAC máximo sem conversão.' }
      : { verdict: 'observar', reason: 'Gasto abaixo de 1 CAC máximo, ainda sem conversão.' };
  const cpa = m.cpaCents as number;
  if (cpa > maxCacCents)
    return s.conversions >= minConversions
      ? { verdict: 'cortar', reason: `CPA ${cpa} acima do CAC máximo ${maxCacCents} com amostra suficiente.` }
      : s.spendCents >= maxCacCents * 3
        ? {
            verdict: 'cortar',
            reason: `CPA ${cpa} acima do CAC máximo e gasto já passou de 3 CACs máximos (${s.spendCents}); amostra pequena não justifica continuar.`,
          }
        : {
            verdict: 'observar',
            reason: `CPA ${cpa} acima do CAC máximo, mas só ${s.conversions} conversão(ões).`,
          };
  if (s.conversions < minConversions)
    return { verdict: 'observar', reason: `CPA dentro do limite, amostra pequena (${s.conversions}).` };
  if (cpa <= Math.floor(maxCacCents * 0.8))
    return { verdict: 'candidato_a_escala', reason: 'CPA até 80% do CAC máximo com amostra suficiente.' };
  return { verdict: 'manter', reason: 'CPA dentro do CAC máximo, com pouca folga.' };
}

/** Monta uma URL com UTMs padronizadas (minúsculas, sem espaços). Não altera parâmetros já existentes. */
export function withUtm(
  url: string,
  utm: { source: string; medium: string; campaign: string; content?: string; term?: string },
): string {
  const u = new URL(url);
  const clean = (v: string) =>
    v
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '');
  for (const [k, v] of Object.entries(utm)) {
    if (v === undefined) continue;
    const key = `utm_${k}`;
    if (!u.searchParams.has(key)) {
      const c = clean(v);
      if (!c) throw new ValidationError(`utm.${k}: vazio`);
      u.searchParams.set(key, c);
    }
  }
  return u.toString();
}
