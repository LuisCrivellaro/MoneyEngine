import { ValidationError } from '../../shared/src/index.ts';
import { CURRENCIES, type Currency } from './ledger.ts';
import { scenarios } from './metrics.ts';
import {
  checkSpend,
  type FinancePolicy,
  maxCac,
  parseFinancePolicy,
  type SpendCheck,
  type SpendCheckInput,
} from './policy.ts';

const assumptions = [
  { name: 'Pessimista', taxBps: 1550, refundBps: 1000, supportPerSaleCents: 500, cacCents: 6000 },
  { name: 'Intermediário', taxBps: 600, refundBps: 700, supportPerSaleCents: 250, cacCents: 3500 },
  { name: 'Otimista', taxBps: 600, refundBps: 300, supportPerSaleCents: 100, cacCents: 1500 },
];

/** Hipóteses de products/b01-confeitaria/financeiro.json. Uma coorte mensal, sem clientes anteriores.
 * Suporte por venda cobre entrada. Manutenção recorrente adicional inclui tempo e infraestrutura.
 * Giro conservador cobre uma coorte inteira antes do repasse, exceto a taxa retida na fonte.
 * ROAS unitário arredondado para cima para preservar a margem mínima. */
export function caldaScenarios() {
  return assumptions.flatMap(({ name, ...a }) => {
    const unit = {
      priceCents: 4900,
      platformFeeBps: 990,
      platformFixedFeeCents: 249,
      aiPerSaleCents: 0,
      infraPerSaleCents: 0,
      ...a,
    };
    const { maxCacCents, breakEvenCacCents } = maxCac({ ...unit, targetMarginBps: 2000 });
    const roas = (cac: number) => Math.ceil((unit.priceCents * 100) / cac) / 100;
    return scenarios(
      [10, 50, 100, 500, 1000, 10000].map((sales) => ({
        name,
        sales,
        unit,
        fixedCostsCents: sales <= 10 ? 4600 : sales <= 100 ? 8500 : sales <= 1000 ? 23500 : 128500,
      })),
    ).map((row) => ({
      ...row,
      unit,
      maxCacCents,
      breakEvenCacCents,
      targetRoas: roas(maxCacCents),
      breakEvenRoas: roas(breakEvenCacCents),
      workingCapitalCents:
        row.grossRevenueCents -
        row.operatingProfitCents -
        row.sales *
          (Math.round((unit.priceCents * unit.platformFeeBps) / 10000) + unit.platformFixedFeeCents),
    }));
  });
}

export interface RiskLimits {
  weeklyCents: number;
  productCents: number;
  campaignCents: number;
  dailyAiCents: number;
  dailyLossCents: number;
  minimumMarginBps: number;
  refundReserveBps: number;
}

export const draftLimits: Readonly<RiskLimits> = Object.freeze({
  weeklyCents: 0,
  productCents: 0,
  campaignCents: 0,
  dailyAiCents: 0,
  dailyLossCents: 0,
  minimumMarginBps: 2000,
  refundReserveBps: 700,
});

interface Exposure extends SpendCheckInput {
  spentWeekCents: number;
  productMonthCents: number;
  campaignMonthCents: number;
  aiTodayCents: number;
  dailyProfitCents: number;
  refundableGrossCents: number;
  marginBps: number | null;
  reconciled: boolean;
  attributionClosed: boolean;
}

function natural(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw new ValidationError('Esperado inteiro seguro não negativo');
  return n;
}

/** Avaliação adicional, sem autorização automática. Todos os valores na moeda da política.
 * O saldo informado ainda não deve ter sido reduzido pela reserva de estorno. */
export function reviewSpend(
  policy: FinancePolicy,
  s: Exposure,
  limits: RiskLimits = draftLimits,
): SpendCheck {
  const p = parseFinancePolicy(policy);
  for (const key of Object.keys(draftLimits) as (keyof RiskLimits)[]) natural(limits[key]);
  for (const [key, value] of Object.entries(p)) if (key.endsWith('Cents')) natural(value);
  if (limits.minimumMarginBps > 10000 || limits.refundReserveBps > 10000)
    throw new ValidationError('Percentual fora de faixa');
  for (const n of [
    s.amountCents,
    s.spentTodayCents,
    s.spentMonthCents,
    s.spentWeekCents,
    s.productMonthCents,
    s.campaignMonthCents,
    s.aiTodayCents,
    s.refundableGrossCents,
  ])
    natural(n);
  if (s.currentCacCents !== null) natural(s.currentCacCents);
  if (s.cashBalanceCents !== null) natural(s.cashBalanceCents);
  if (!Number.isSafeInteger(s.dailyProfitCents) || !Number.isSafeInteger(s.accumulatedProfitCents))
    throw new ValidationError('Lucro inválido');
  const reserve = Math.ceil(natural(s.refundableGrossCents * limits.refundReserveBps) / 10000);
  const base = checkSpend(p, {
    ...s,
    cashBalanceCents: s.cashBalanceCents === null ? null : s.cashBalanceCents - reserve,
  });
  const reasons = base.decision === 'blocked' ? [...base.reasons] : [];
  if (s.spentWeekCents + s.amountCents > limits.weeklyCents) reasons.push('Teto semanal');
  if (s.productMonthCents + s.amountCents > limits.productCents) reasons.push('Teto mensal do produto');
  if (s.campaignMonthCents + s.amountCents > limits.campaignCents) reasons.push('Teto mensal da campanha');
  if (s.aiTodayCents > limits.dailyAiCents) reasons.push('Custo diário de IA excedido');
  if (!limits.dailyLossCents || s.amountCents - s.dailyProfitCents > limits.dailyLossCents)
    reasons.push('Risco de prejuízo diário');
  if (s.amountCents - s.accumulatedProfitCents > p.maxLossCents) reasons.push('Risco de prejuízo acumulado');
  if (
    s.marginBps === null ||
    !Number.isSafeInteger(s.marginBps) ||
    s.marginBps < limits.minimumMarginBps ||
    s.marginBps > 10000
  )
    reasons.push('Margem insuficiente ou desconhecida');
  if (s.reconciled !== true || s.attributionClosed !== true || s.currentCacCents === null)
    reasons.push('Aguardar conciliação, atribuição e CAC');
  return reasons.length ? { decision: 'blocked', reasons } : base;
}

export const distributions = {
  conservadora: { ads: 1000, products: 1500, reserve: 5500, infrastructure: 1000, owners: 1000 },
  crescimento: { ads: 3000, products: 2000, reserve: 3000, infrastructure: 1000, owners: 1000 },
};
type Distribution = typeof distributions.conservadora;

/** Simulação em centavos. Informar obrigações ainda não pagas, inclusive tributos e provisões. */
export function allocateProfit(
  netProfitCents: number,
  settledCents: number,
  obligationsCents: number,
  workingCapitalCents: number,
  weights: Distribution,
) {
  if (!Number.isSafeInteger(netProfitCents)) throw new ValidationError('Resultado inválido');
  const available = Math.max(
    0,
    Math.min(
      netProfitCents,
      natural(settledCents) - natural(obligationsCents) - natural(workingCapitalCents),
    ),
  );
  const total = (Object.keys(distributions.conservadora) as (keyof Distribution)[]).reduce(
    (sum, k) => sum + natural(weights[k]),
    0,
  );
  if (total !== 10000) throw new ValidationError('Distribuição deve somar 100%');
  const share = (bps: number) => Math.floor(natural(available * bps) / 10000);
  const ads = share(weights.ads),
    products = share(weights.products),
    infrastructure = share(weights.infrastructure),
    owners = share(weights.owners);
  return {
    ads,
    products,
    infrastructure,
    owners,
    reserve: available - ads - products - infrastructure - owners,
  };
}

/** Taxa explícita em milionésimos da moeda de destino por unidade de origem. Não altera o ledger. */
export function convertCents(cents: number, from: Currency, to: Currency, rateMicros: number) {
  if (
    !CURRENCIES.includes(from) ||
    !CURRENCIES.includes(to) ||
    !natural(rateMicros) ||
    (from === to && rateMicros !== 1000000)
  )
    throw new ValidationError('Câmbio inválido');
  return natural(Number((BigInt(natural(cents)) * BigInt(rateMicros) + 500000n) / 1000000n));
}
