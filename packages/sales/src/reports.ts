import { type Currency, type LedgerEntry, type PeriodSummary, summarize } from '../../finance/src/index.ts';
import { ValidationError } from '../../shared/src/index.ts';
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
  channel: string | null;
  creative: string | null;
  country: string | null;
  details: string | null;
  source: string;
}

export function salesLedger(db: SalesDb, env: Env) {
  return db
    .all<LedgerRow>(
      `SELECT l.id,l.occurred_on,COALESCE(p.settled_on,l.settled_on) settled_on,l.category,l.amount_cents,l.currency,l.product_id,l.offer_id,l.campaign,l.source,COALESCE(p.channel,u.channel) channel,COALESCE(p.creative,u.creative) creative,COALESCE(p.country,u.country) country,COALESCE(NULLIF(p.details,'{}'),u.details) details FROM sales_ledger l LEFT JOIN statement_matches p ON p.entry_id=l.id AND p.environment=l.environment AND p.stage='paid' LEFT JOIN statement_matches u ON u.entry_id=l.id AND u.environment=l.environment AND u.stage='open' WHERE l.environment = ? ORDER BY l.occurred_on, l.id`,
      env,
    )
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
      channel: r.channel,
      creative: r.creative,
      country: r.country,
      details: r.details,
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
  opts: { from: string; to: string; currency: Currency; extra?: LedgerEntry[]; brands?: Map<string, string> },
) {
  const entries = [
    ...salesLedger(db, env),
    ...(opts.extra ?? []).map((e) => ({
      ...e,
      offerId: null,
      campaign: null,
      creative: null,
      channel: null,
      country: null,
      details: null,
    })),
  ];
  if (new Set(entries.map((e) => e.id)).size !== entries.length)
    throw new ValidationError('Lançamento duplicado entre livros');
  const period = { from: opts.from, to: opts.to, currency: opts.currency };
  const group = (keyOf: (e: (typeof entries)[number]) => string | null): Breakdown[] => {
    const buckets = new Map<string, LedgerEntry[]>();
    for (const entry of entries) {
      const key = keyOf(entry);
      if (!key) continue;
      const bucket = buckets.get(key) ?? [];
      bucket.push(entry);
      buckets.set(key, bucket);
    }
    return [...buckets.keys()]
      .sort()
      .map((key) => ({ key, summary: summarize(buckets.get(key) ?? [], period) }));
  };
  const total = summarize(entries, period);
  const selected = entries.filter(
    (e) => e.currency === period.currency && e.occurredOn >= period.from && e.occurredOn <= period.to,
  );
  const orders = selected.filter((e) => e.category === 'gross_revenue').length;
  const alerts: string[] = [];
  if (total.operatingProfit < 0) alerts.push('Prejuízo operacional. Revisar custos antes de investir.');
  if (total.adSpend > 0 && !orders)
    alerts.push('Mídia sem venda atribuída. Conferir a janela de atribuição.');
  if (selected.some((e) => e.source.startsWith('estimativa')))
    alerts.push('Há taxas estimadas. Conferir o extrato.');
  if (orders && !total.taxes) alerts.push('Não há provisão tributária registrada. Resultado incompleto.');
  return {
    environment: env,
    total,
    alerts,
    orders,
    ticketCents: orders ? Math.round(total.grossRevenue / orders) : null,
    variablePerOrderCents: orders ? Math.round(total.variableCosts / orders) : null,
    byBrand: keys(group((e) => (e.productId ? (opts.brands?.get(e.productId) ?? null) : null))),
    byCreative: keys(group((e) => e.creative)),
    byChannel: keys(group((e) => e.channel)),
    byCountry: keys(group((e) => e.country)),
    byDay: keys(group((e) => e.occurredOn)),
    ai: selected
      .filter((e) => e.category === 'ai_cost' && e.details)
      .map((e) => ({ amountCents: e.amountCents, usage: JSON.parse(e.details as string) })),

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
       WHERE o.environment = ? AND o.currency = ? AND NOT EXISTS (SELECT 1 FROM statement_matches sm WHERE sm.environment=o.environment AND sm.entry_id=o.provider||':'||o.provider_order_id||':gross_revenue' AND sm.stage='paid') AND o.provider != 'admin' AND o.status IN (${statuses.map(() => '?').join(',')})`,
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
  if (!Array.isArray(sales) || new Set(sales.map((s) => s.orderId)).size !== sales.length)
    throw new ValidationError('Extrato inválido ou pedido repetido');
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
