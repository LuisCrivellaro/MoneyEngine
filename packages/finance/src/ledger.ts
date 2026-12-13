import { int, oneOf, str, ValidationError } from '../../shared/src/index.ts';

/**
 * Modelo financeiro do MoneyEngine. Valores sempre em CENTAVOS inteiros (sem ponto flutuante).
 * Regra: faturamento (receita bruta) nunca é lucro. Lucro só depois de deduções e custos.
 */

export const CURRENCIES = ['BRL', 'USD', 'EUR'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const ENTRY_CATEGORIES = [
  // entradas
  'gross_revenue', // venda aprovada (valor cobrado do cliente)
  // deduções da receita
  'platform_fee', // taxas Hotmart/gateway/afiliado
  'tax', // impostos sobre a venda
  'refund', // reembolsos
  'chargeback', // contestações
  // custos variáveis
  'ad_spend', // anúncios
  'ai_cost', // APIs de IA, tokens
  'support', // atendimento
  'variable_other',
  // custos fixos
  'infrastructure', // hospedagem, domínios, ferramentas
  'fixed_other',
] as const;
export type EntryCategory = (typeof ENTRY_CATEGORIES)[number];

const DEDUCTIONS: readonly EntryCategory[] = ['platform_fee', 'tax', 'refund', 'chargeback'];
const VARIABLE: readonly EntryCategory[] = ['ad_spend', 'ai_cost', 'support', 'variable_other'];
const FIXED: readonly EntryCategory[] = ['infrastructure', 'fixed_other'];

export interface LedgerEntry {
  id: string;
  /** Data de competência (AAAA-MM-DD): quando a venda/custo aconteceu. */
  occurredOn: string;
  /** Data de caixa (AAAA-MM-DD): quando o dinheiro entrou/saiu. null = ainda não liquidado. */
  settledOn: string | null;
  category: EntryCategory;
  amountCents: number; // sempre positivo; o sinal vem da categoria
  currency: Currency;
  productId: string | null;
  /** De onde veio o número (export, relatório da plataforma). Obrigatório: nada de valor inventado. */
  source: string;
  note?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateEntry(e: Partial<LedgerEntry>): LedgerEntry {
  return {
    id: str(e.id, 'id'),
    occurredOn: str(e.occurredOn, 'occurredOn', { pattern: DATE }),
    settledOn: e.settledOn ? str(e.settledOn, 'settledOn', { pattern: DATE }) : null,
    category: oneOf(e.category, 'category', ENTRY_CATEGORIES),
    amountCents: int(e.amountCents, 'amountCents', { min: 0 }) as number,
    currency: oneOf(e.currency, 'currency', CURRENCIES),
    productId: e.productId ?? null,
    source: str(e.source, 'source', { min: 3 }),
    ...(e.note ? { note: e.note } : {}),
  };
}

export interface PeriodSummary {
  currency: Currency;
  from: string;
  to: string;
  entries: number;
  grossRevenue: number;
  platformFees: number;
  taxes: number;
  refunds: number;
  chargebacks: number;
  netRevenue: number;
  variableCosts: number;
  adSpend: number;
  aiCosts: number;
  supportCosts: number;
  contributionMargin: number;
  /** Margem de contribuição / receita líquida, em pontos-base (1% = 100). null sem receita. */
  contributionMarginBps: number | null;
  fixedCosts: number;
  operatingProfit: number;
  cashIn: number;
  cashOut: number;
  netCashFlow: number;
}

/** Resume o período [from, to] (inclusive) para UMA moeda. Moedas diferentes nunca são somadas. */
export function summarize(
  entries: LedgerEntry[],
  opts: { from: string; to: string; currency: Currency; productId?: string },
): PeriodSummary {
  if (!DATE.test(opts.from) || !DATE.test(opts.to) || opts.from > opts.to)
    throw new ValidationError('Período inválido');
  const inPeriod = (d: string) => d >= opts.from && d <= opts.to;
  const sel = entries.filter(
    (e) => e.currency === opts.currency && (!opts.productId || e.productId === opts.productId),
  );
  const comp = sel.filter((e) => inPeriod(e.occurredOn));
  const sum = (cats: readonly EntryCategory[]) =>
    comp.filter((e) => cats.includes(e.category)).reduce((a, e) => a + e.amountCents, 0);
  const grossRevenue = sum(['gross_revenue']);
  const platformFees = sum(['platform_fee']);
  const taxes = sum(['tax']);
  const refunds = sum(['refund']);
  const chargebacks = sum(['chargeback']);
  const netRevenue = grossRevenue - sum(DEDUCTIONS);
  const variableCosts = sum(VARIABLE);
  const contributionMargin = netRevenue - variableCosts;
  const fixedCosts = sum(FIXED);
  const cash = sel.filter((e) => e.settledOn && inPeriod(e.settledOn));
  const cashIn = cash.filter((e) => e.category === 'gross_revenue').reduce((a, e) => a + e.amountCents, 0);
  const cashOut = cash.filter((e) => e.category !== 'gross_revenue').reduce((a, e) => a + e.amountCents, 0);
  return {
    currency: opts.currency,
    from: opts.from,
    to: opts.to,
    entries: comp.length,
    grossRevenue,
    platformFees,
    taxes,
    refunds,
    chargebacks,
    netRevenue,
    variableCosts,
    adSpend: sum(['ad_spend']),
    aiCosts: sum(['ai_cost']),
    supportCosts: sum(['support']),
    contributionMargin,
    contributionMarginBps: netRevenue > 0 ? Math.round((contributionMargin * 10_000) / netRevenue) : null,
    fixedCosts,
    operatingProfit: contributionMargin - fixedCosts,
    cashIn,
    cashOut,
    netCashFlow: cashIn - cashOut,
  };
}

/** ROAS = receita bruta atribuída / gasto em anúncios. null se não houve gasto. */
export const roas = (revenueCents: number, adSpendCents: number): number | null =>
  adSpendCents > 0 ? Math.round((revenueCents / adSpendCents) * 100) / 100 : null;

/** CAC = custo de aquisição (anúncios + outros custos de aquisição) / novos clientes. */
export const cac = (acquisitionCostCents: number, newCustomers: number): number | null =>
  newCustomers > 0 ? Math.round(acquisitionCostCents / newCustomers) : null;

/** LTV observado = margem de contribuição acumulada / clientes (sem projeção). */
export const ltvObserved = (contributionMarginCents: number, customers: number): number | null =>
  customers > 0 ? Math.round(contributionMarginCents / customers) : null;

/** Capital de giro = ativo circulante - passivo circulante. */
export const workingCapital = (currentAssetsCents: number, currentLiabilitiesCents: number) =>
  currentAssetsCents - currentLiabilitiesCents;

export function formatMoney(cents: number, currency: Currency): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(cents / 100);
}
