import { int, isRecord, oneOf, str, ValidationError } from '../../shared/src/index.ts';
import { CURRENCIES, type Currency, ENTRY_CATEGORIES, type LedgerEntry } from './ledger.ts';

/**
 * Política financeira da operação (configs/finance-policy.json).
 * Só vale quando `status` é "approved" com o Luis como aprovador; rascunho bloqueia qualquer gasto.
 * Valores em centavos inteiros na moeda da política.
 */
export interface FinancePolicy {
  status: 'draft' | 'approved';
  approvedBy: string | null;
  approvedOn: string | null;
  currency: Currency;
  dailyAdBudgetCents: number;
  monthlyAdBudgetCents: number;
  maxLossCents: number;
  maxCacCents: number;
  /** Caixa que nunca pode ser usado em anúncios. */
  cashReserveCents: number;
  /** Capital de giro mínimo para operar (taxas, reembolsos e custos fixos do mês). */
  minWorkingCapitalCents: number;
}

export function parseFinancePolicy(raw: unknown): FinancePolicy {
  if (!isRecord(raw)) throw new ValidationError('finance-policy: objeto');
  const c = (k: string) => int(raw[k], `finance-policy.${k}`, { min: 0 }) as number;
  const p: FinancePolicy = {
    status: oneOf(raw.status, 'finance-policy.status', ['draft', 'approved'] as const),
    approvedBy: typeof raw.approvedBy === 'string' ? raw.approvedBy : null,
    approvedOn: typeof raw.approvedOn === 'string' ? raw.approvedOn : null,
    currency: oneOf(raw.currency, 'finance-policy.currency', CURRENCIES),
    dailyAdBudgetCents: c('dailyAdBudgetCents'),
    monthlyAdBudgetCents: c('monthlyAdBudgetCents'),
    maxLossCents: c('maxLossCents'),
    maxCacCents: c('maxCacCents'),
    cashReserveCents: c('cashReserveCents'),
    minWorkingCapitalCents: c('minWorkingCapitalCents'),
  };
  if (p.status === 'approved' && (p.approvedBy !== 'luis' || !p.approvedOn))
    throw new ValidationError('finance-policy: política aprovada precisa de approvedBy "luis" e approvedOn');
  if (p.monthlyAdBudgetCents && p.dailyAdBudgetCents > p.monthlyAdBudgetCents)
    throw new ValidationError('finance-policy: orçamento diário maior que o mensal');
  return p;
}

export interface SpendCheckInput {
  amountCents: number;
  spentTodayCents: number;
  spentMonthCents: number;
  /** Lucro operacional acumulado do produto/campanha (negativo = prejuízo). */
  accumulatedProfitCents: number;
  currentCacCents: number | null;
  /** Saldo de caixa disponível hoje. null = desconhecido (bloqueia). */
  cashBalanceCents: number | null;
}

export type SpendCheck = { decision: 'blocked' | 'needs_approval'; reasons: string[] };

/**
 * Checagem completa de um gasto proposto. O melhor resultado possível é "needs_approval":
 * nenhuma regra automática autoriza gasto sem o Luis.
 */
export function checkSpend(policy: FinancePolicy, s: SpendCheckInput): SpendCheck {
  const r: string[] = [];
  if (policy.status !== 'approved') r.push('Política financeira em rascunho: nenhum gasto autorizado');
  if (!Number.isInteger(s.amountCents) || s.amountCents <= 0) r.push('Valor do gasto inválido');
  if (policy.dailyAdBudgetCents <= 0) r.push('Orçamento diário não definido');
  else if (s.spentTodayCents + s.amountCents > policy.dailyAdBudgetCents)
    r.push(
      `Ultrapassa o orçamento diário (${s.spentTodayCents + s.amountCents} > ${policy.dailyAdBudgetCents})`,
    );
  if (policy.monthlyAdBudgetCents <= 0) r.push('Orçamento mensal não definido');
  else if (s.spentMonthCents + s.amountCents > policy.monthlyAdBudgetCents)
    r.push(
      `Ultrapassa o orçamento mensal (${s.spentMonthCents + s.amountCents} > ${policy.monthlyAdBudgetCents})`,
    );
  if (policy.maxLossCents <= 0) r.push('Limite de prejuízo não definido');
  else if (-s.accumulatedProfitCents >= policy.maxLossCents)
    r.push(`Limite de prejuízo atingido (${-s.accumulatedProfitCents} >= ${policy.maxLossCents}): pausar`);
  if (policy.maxCacCents <= 0) r.push('CAC máximo não definido');
  else if (s.currentCacCents !== null && s.currentCacCents > policy.maxCacCents)
    r.push(`CAC atual ${s.currentCacCents} acima do máximo ${policy.maxCacCents}`);
  if (s.cashBalanceCents === null) r.push('Saldo de caixa desconhecido');
  else {
    const free = s.cashBalanceCents - policy.cashReserveCents - policy.minWorkingCapitalCents;
    if (s.amountCents > free)
      r.push(`Gasto invade a reserva de caixa ou o capital de giro (livre: ${Math.max(free, 0)})`);
  }
  if (r.length) return { decision: 'blocked', reasons: r };
  return {
    decision: 'needs_approval',
    reasons: ['Dentro da política aprovada; ainda requer aprovação explícita do Luis'],
  };
}

export interface MaxCacInput {
  priceCents: number;
  /** Taxa percentual da plataforma/gateway em pontos-base (1% = 100). */
  platformFeeBps: number;
  /** Taxa fixa por venda (centavos). */
  platformFixedFeeCents: number;
  taxBps: number;
  /** Taxa de reembolso esperada (pontos-base): perda média por venda = preço × taxa. */
  refundBps: number;
  infraPerSaleCents: number;
  supportPerSaleCents: number;
  aiPerSaleCents: number;
  /** Margem desejada sobre o preço, depois do anúncio (pontos-base). */
  targetMarginBps: number;
}

export interface MaxCacResult {
  priceCents: number;
  deductionsCents: number;
  variableCostsCents: number;
  /** Margem de contribuição por venda antes do anúncio. */
  contributionBeforeAdsCents: number;
  targetMarginCents: number;
  /** CAC máximo para manter a margem desejada. <= 0 = oferta inviável com mídia paga. */
  maxCacCents: number;
  /** CAC de equilíbrio (lucro zero por venda). */
  breakEvenCacCents: number;
  viable: boolean;
}

const bps = (cents: number, b: number) => Math.round((cents * b) / 10_000);

/** CAC máximo a partir de preço, taxas, impostos, reembolsos, infraestrutura, suporte e margem desejada. */
export function maxCac(i: MaxCacInput): MaxCacResult {
  for (const [k, v] of Object.entries(i))
    if (!Number.isInteger(v) || v < 0) throw new ValidationError(`max-cac.${k}: inteiro >= 0`);
  if (i.priceCents <= 0) throw new ValidationError('max-cac.priceCents: maior que zero');
  for (const k of ['platformFeeBps', 'taxBps', 'refundBps', 'targetMarginBps'] as const)
    if (i[k] > 10_000) throw new ValidationError(`max-cac.${k}: no máximo 10000 (100%)`);
  const deductions =
    bps(i.priceCents, i.platformFeeBps) +
    i.platformFixedFeeCents +
    bps(i.priceCents, i.taxBps) +
    bps(i.priceCents, i.refundBps);
  const variable = i.infraPerSaleCents + i.supportPerSaleCents + i.aiPerSaleCents;
  const contribution = i.priceCents - deductions - variable;
  const target = bps(i.priceCents, i.targetMarginBps);
  const max = contribution - target;
  return {
    priceCents: i.priceCents,
    deductionsCents: deductions,
    variableCostsCents: variable,
    contributionBeforeAdsCents: contribution,
    targetMarginCents: target,
    maxCacCents: max,
    breakEvenCacCents: contribution,
    viable: max > 0,
  };
}

export interface ExternalRecord {
  /** Mesmo identificador usado no ledger (ex.: id da transação na plataforma). */
  id: string;
  occurredOn: string;
  category: string;
  amountCents: number;
  currency: string;
}

export interface Reconciliation {
  matched: number;
  amountMismatches: { id: string; ledgerCents: number; externalCents: number }[];
  missingInLedger: ExternalRecord[];
  missingInExternal: LedgerEntry[];
  ok: boolean;
}

/**
 * Reconciliação do ledger com o relatório de uma plataforma (export). Casa por id e compara valor,
 * categoria e moeda. Qualquer divergência deixa `ok = false` e bloqueia recomendações de escala.
 */
export function reconcile(ledger: LedgerEntry[], external: ExternalRecord[]): Reconciliation {
  const ext = new Map<string, ExternalRecord>();
  for (const e of external) {
    str(e.id, 'external.id');
    if (!(ENTRY_CATEGORIES as readonly string[]).includes(e.category))
      throw new ValidationError(`external ${e.id}: categoria desconhecida ${e.category}`);
    if (ext.has(e.id)) throw new ValidationError(`external: id repetido ${e.id}`);
    ext.set(e.id, e);
  }
  const res: Reconciliation = {
    matched: 0,
    amountMismatches: [],
    missingInLedger: [],
    missingInExternal: [],
    ok: true,
  };
  const seen = new Set<string>();
  for (const l of ledger) {
    const e = ext.get(l.id);
    if (!e) {
      res.missingInExternal.push(l);
      continue;
    }
    seen.add(l.id);
    if (e.amountCents !== l.amountCents || e.currency !== l.currency || e.category !== l.category)
      res.amountMismatches.push({ id: l.id, ledgerCents: l.amountCents, externalCents: e.amountCents });
    else res.matched++;
  }
  for (const e of external) if (!seen.has(e.id)) res.missingInLedger.push(e);
  res.ok = !res.amountMismatches.length && !res.missingInLedger.length && !res.missingInExternal.length;
  return res;
}
