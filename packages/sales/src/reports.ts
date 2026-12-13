import { type Currency, type LedgerEntry, type PeriodSummary, summarize } from '../../finance/src/index.ts';
import type { Env, SalesDb } from './store.ts';

/**
 * Relatórios comerciais e financeiros a partir do banco de vendas. Regras:
 * - teste e produção nunca se misturam (sempre filtrado por ambiente);
 * - moedas nunca se somam;
 * - "a receber" (venda aprovada, ainda na garantia) não é saldo disponível;
 * - atribuição por UTM mostra de onde a venda veio, não prova que o anúncio causou a venda.
 */

interface LedgerRow {
  id: string;
  occurred_on: string;
  settled_on: string | null;
  category: LedgerEntry['category'];
  amount_cents: number;
  currency: Currency;
  product_id: string | null;
  offer_id: string | null;
  campaign: string | null;
  source: string;
}

export function salesLedger(
  db: SalesDb,
  env: Env,
): (LedgerEntry & { offerId: string | null; campaign: string | null })[] {
  return db
    .all<LedgerRow>('SELECT * FROM sales_ledger WHERE environment = ? ORDER BY occurred_on, id', env)
    .map((r) => ({
      id: r.id,
      occurredOn: r.occurred_on,
      settledOn: r.settled_on,
      category: r.category,
      amountCents: r.amount_cents,
      currency: r.currency,
      productId: r.product_id,
      source: r.source,
      offerId: r.offer_id,
      campaign: r.campaign,
    }));
}

export interface Breakdown {
  key: string;
  summary: PeriodSummary;
}

/**
 * Resumo do período e quebra por produto, oferta e campanha. `extra` traz custos que não vêm do
 * checkout (anúncio, IA, infraestrutura), lançados no ledger financeiro com fonte.
 */
export function financialReport(
  db: SalesDb,
  env: Env,
  opts: { from: string; to: string; currency: Currency; extra?: LedgerEntry[] },
) {
  const entries = salesLedger(db, env);
  const all: LedgerEntry[] = [...entries, ...(opts.extra ?? [])];
  const period = { from: opts.from, to: opts.to, currency: opts.currency };
  const group = (keyOf: (e: (typeof entries)[number]) => string | null): Breakdown[] => {
    const keys = [...new Set(entries.map(keyOf).filter((k): k is string => !!k))].sort();
    return keys.map((key) => ({
      key,
      summary: summarize(
        entries.filter((e) => keyOf(e) === key),
        period,
      ),
    }));
  };
  return {
    environment: env,
    total: summarize(all, period),
    byProduct: keys(group((e) => e.productId)),
    byOffer: keys(group((e) => (e.offerId ? `${e.productId}/${e.offerId}` : null))),
    byCampaign: keys(group((e) => e.campaign ?? 'sem campanha')),
    receivables: receivables(db, env, opts.currency),
  };
}

const keys = (b: Breakdown[]) => b.filter((x) => x.summary.entries > 0);

/** Valor líquido estimado por situação do pedido. Nada aqui é "disponível para saque". */
export function receivables(db: SalesDb, env: Env, currency: Currency) {
  const row = (statuses: string[]) =>
    db.get<{ n: number; net: number | null }>(
      `SELECT COUNT(*) AS n, SUM(o.gross_cents - COALESCE(l.amount_cents, 0)) AS net
       FROM orders o LEFT JOIN sales_ledger l ON l.id = o.provider || ':' || o.provider_order_id || ':platform_fee'
       WHERE o.environment = ? AND o.currency = ? AND o.provider != 'admin' AND o.status IN (${statuses.map(() => '?').join(',')})`,
      env,
      currency,
      ...statuses,
    ) ?? { n: 0, net: 0 };
  const inWarranty = row(['approved', 'protest']);
  const warrantyEnded = row(['complete']);
  return {
    currency,
    inWarranty: {
      orders: inWarranty.n,
      netCents: inWarranty.net ?? 0,
      note: 'Aprovado e ainda na garantia: pode virar reembolso.',
    },
    warrantyEnded: {
      orders: warrantyEnded.n,
      netCents: warrantyEnded.net ?? 0,
      note: 'Garantia encerrada: a liberação para saque segue o prazo da plataforma (conferir no painel da Hotmart).',
    },
  };
}

export interface ProviderSale {
  orderId: string;
  status: string;
  grossCents: number;
  currency: Currency;
}

/**
 * Conciliação: compara as vendas do provedor (relatório exportado ou API de histórico, Etapa 09)
 * com os pedidos registrados. Mostra o que falta de cada lado e onde status ou valor divergem.
 */
export function reconcile(db: SalesDb, env: Env, provider: string, sales: ProviderSale[]) {
  const ours = db.all<{ provider_order_id: string; status: string; gross_cents: number; currency: string }>(
    'SELECT provider_order_id, status, gross_cents, currency FROM orders WHERE provider = ? AND environment = ?',
    provider,
    env,
  );
  const mine = new Map(ours.map((o) => [o.provider_order_id, o]));
  const theirs = new Map(sales.map((s) => [s.orderId, s]));
  const missingLocally = sales.filter((s) => !mine.has(s.orderId)).map((s) => s.orderId);
  const missingAtProvider = ours
    .filter((o) => !theirs.has(o.provider_order_id))
    .map((o) => o.provider_order_id);
  const statusMismatch: { orderId: string; ours: string; provider: string }[] = [];
  const amountMismatch: { orderId: string; oursCents: number; providerCents: number }[] = [];
  for (const s of sales) {
    const o = mine.get(s.orderId);
    if (!o) continue;
    if (o.status !== s.status.toLowerCase())
      statusMismatch.push({ orderId: s.orderId, ours: o.status, provider: s.status });
    if (o.gross_cents !== s.grossCents || o.currency !== s.currency)
      amountMismatch.push({ orderId: s.orderId, oursCents: o.gross_cents, providerCents: s.grossCents });
  }
  return {
    ok:
      !missingLocally.length && !missingAtProvider.length && !statusMismatch.length && !amountMismatch.length,
    missingLocally,
    missingAtProvider,
    statusMismatch,
    amountMismatch,
  };
}

/** Funil comercial a partir dos eventos de tracking (primários, sem dado pessoal). */
export function funnelCounts(db: SalesDb, env: Env, productId?: string) {
  const rows = db.all<{ name: string; n: number }>(
    `SELECT name, COUNT(*) AS n FROM tracking_events WHERE environment = ? ${productId ? 'AND product_id = ?' : ''} GROUP BY name`,
    ...(productId ? [env, productId] : [env]),
  );
  const get = (n: string) => rows.find((r) => r.name === n)?.n ?? 0;
  const views = get('page_view');
  const clicks = get('cta_click');
  const checkouts = get('checkout_start');
  const purchases = get('purchase');
  const rate = (a: number, b: number) => (b > 0 ? Math.round((a * 10_000) / b) / 100 : null);
  return {
    views,
    clicks,
    checkouts,
    purchases,
    refunds: get('refund'),
    abandoned: get('checkout_abandoned'),
    clickRate: rate(clicks, views),
    checkoutRate: rate(checkouts, clicks),
    purchaseRate: rate(purchases, checkouts),
    note: 'Taxas observadas; com pouco volume são indício, não prova. Origem por UTM não prova causalidade.',
  };
}
