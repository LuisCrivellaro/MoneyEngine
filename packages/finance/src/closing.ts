import { ValidationError } from '../../shared/src/index.ts';
import { type PeriodSummary, workingCapital } from './ledger.ts';
import { allocateProfit, distributions } from './planning.ts';

export function closedPeriod(cadence: string, now = new Date()) {
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const start = new Date(local);
  if (cadence === 'monthly') start.setUTCDate(1);
  else if (cadence === 'weekly') start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  else if (cadence !== 'daily') throw new ValidationError('Período esperado daily, weekly ou monthly');
  const day = (date: Date) => date.toISOString().slice(0, 10);
  const to = day(new Date(start.getTime() - 86400000));
  if (cadence === 'monthly') start.setUTCMonth(start.getUTCMonth() - 1);
  else start.setUTCDate(start.getUTCDate() - (cadence === 'daily' ? 1 : 7));
  return { from: day(start), to };
}

export interface Position {
  asOf: string;
  currency: string;
  source: string;
  settledBalance: number;
  obligations: number;
  operatingReserve: number;
  currentAssets: number;
  currentLiabilities: number;
  profitTax: number;
  financialExpense: number;
}
/** Posição informada no fechamento. Despesas financeiras e tributos sobre lucro ainda não incluídos na operação. */
export function closePosition(t: PeriodSummary, p: Position) {
  if (
    !p ||
    p.asOf !== t.to ||
    p.currency !== t.currency ||
    typeof p.source !== 'string' ||
    !p.source.trim() ||
    ![
      p.settledBalance,
      p.obligations,
      p.operatingReserve,
      p.currentAssets,
      p.currentLiabilities,
      p.profitTax,
      p.financialExpense,
    ].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    p.currentAssets < p.settledBalance
  )
    throw new ValidationError('Conferir fonte, moeda, data e valores da posição');
  const netEstimate = t.operatingProfit - p.profitTax - p.financialExpense;
  const distribute = (weights: typeof distributions.conservadora) =>
    allocateProfit(netEstimate, p.settledBalance, p.obligations, p.operatingReserve, weights);
  return {
    asOf: p.asOf,
    currency: t.currency,
    netEstimate,
    workingCapital: workingCapital(p.currentAssets, p.currentLiabilities),
    freeBalance: p.settledBalance - p.obligations - p.operatingReserve,
    hypothetical: {
      conservadora: distribute(distributions.conservadora),
      crescimento: distribute(distributions.crescimento),
    },
  };
}
