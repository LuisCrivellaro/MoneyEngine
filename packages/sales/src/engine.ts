import crypto from 'node:crypto';
import { ValidationError } from '../../shared/src/index.ts';
import { type Catalog, findOffer, findProduct, HOTMART_FEE, type ProductCommerce } from './catalog.ts';
import { type ConversionTarget, queueConversions } from './conversions.ts';
import { queueEmail } from './emails.ts';
import type { SaleEvent, SaleStatus } from './hotmart-sales.ts';
import { type Env, newKey, type SalesDb } from './store.ts';

/**
 * Motor de pedidos: recebe um evento de venda já autenticado e validado e aplica, numa só
 * transação, cliente, pedido, acesso, entrega (fila), lançamentos financeiros, e-mails
 * preparados e evento de tracking do servidor.
 *
 * Garantias:
 * - Idempotência: o mesmo evento (provedor + id) nunca é aplicado duas vezes.
 * - Fora de ordem: reembolso e chargeback são finais; aprovação atrasada não devolve acesso a
 *   um pedido reembolsado; pedido nunca volta para "pendente"; entre os demais vale o mais novo.
 * - Acesso só com confirmação verificável do pagamento (status vindo do webhook autenticado) ou
 *   com autorização administrativa registrada (`adminGrant`). Página de sucesso não libera nada.
 */

export interface EngineContext {
  db: SalesDb;
  catalog: Catalog;
  environment: Env;
  /** Endereço público da área do cliente (para os e-mails). */
  memberUrl: string;
  now?: () => Date;
  /** Plataformas de conversão ativadas (configs/integrations.json). Vazio: nada é enfileirado. */
  conversions?: readonly ConversionTarget[];
}

export type IngestOutcome =
  | { outcome: 'duplicate' }
  | { outcome: 'applied'; orderId: string; status: SaleStatus; access: 'granted' | 'revoked' | 'unchanged' }
  | { outcome: 'stale'; orderId: string; kept: SaleStatus }
  | { outcome: 'cart'; cartId: string; status: string };

const ACCESS: readonly SaleStatus[] = ['approved', 'protest', 'complete'];

/** Decide se o novo status substitui o atual (regras de eventos fora de ordem). */
export function shouldApply(
  cur: SaleStatus | null,
  curAt: string | null,
  next: SaleStatus,
  nextAt: string,
): boolean {
  if (!cur || !curAt) return true;
  if (cur === next) return false;
  if (cur === 'chargeback') return false;
  if (cur === 'refunded') return next === 'chargeback';
  if (next === 'refunded' || next === 'chargeback') return true;
  if (next === 'pending') return false;
  if (cur === 'pending') return true; // qualquer desfecho supera "pendente", mesmo com relógio atrasado
  if (cur === 'complete' && next === 'approved') return false;
  return nextAt >= curAt;
}

const day = (iso: string) => iso.slice(0, 10);

function ledger(
  ctx: EngineContext,
  e: {
    key: string;
    occurredAt: string;
    category: string;
    cents: number;
    currency: string;
    productId: string;
    offerId: string | null;
    campaign: string | null;
    source: string;
  },
) {
  if (e.cents <= 0) return;
  ctx.db.run(
    'INSERT OR IGNORE INTO sales_ledger (id, occurred_on, settled_on, category, amount_cents, currency, product_id, offer_id, campaign, source, environment, recorded_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    e.key,
    day(e.occurredAt),
    null,
    e.category,
    e.cents,
    e.currency,
    e.productId,
    e.offerId,
    e.campaign,
    e.source,
    ctx.environment,
    (ctx.now?.() ?? new Date()).toISOString(),
  );
}

function upsertCustomer(
  ctx: EngineContext,
  email: string,
  locale: string,
  at: string,
): { id: string; ref: string } {
  const ref = ctx.db.customerRef(email);
  const found = ctx.db.get<{ id: string }>('SELECT id FROM customers WHERE ref = ?', ref);
  if (found) return { id: found.id, ref };
  const id = newKey('cus');
  ctx.db.run(
    'INSERT INTO customers (id, ref, email, locale, created_at, environment) VALUES (?,?,?,?,?,?)',
    id,
    ref,
    email,
    locale,
    at,
    ctx.environment,
  );
  return { id, ref };
}

/** Campanha da venda: utm_campaign gravada no `sck`/`src` do checkout (ver tracking.ts). */
export const campaignOf = (o: SaleEvent['origin']) => o.sck ?? o.src ?? null;

export function ingestSaleEvent(ctx: EngineContext, ev: SaleEvent, rawBody: string): IngestOutcome {
  const now = (ctx.now?.() ?? new Date()).toISOString();
  const eventKey = `${ev.provider}:${ev.eventId}`;
  return ctx.db.tx(() => {
    if (ctx.db.get('SELECT 1 FROM sales_events WHERE event_key = ?', eventKey))
      return { outcome: 'duplicate' } as const;
    const product = findProduct(ctx.catalog, ev.productId);
    const brand = ctx.catalog.brands.find((b) => b.id === product.brandId);
    if (!brand) throw new ValidationError(`marca ausente: ${product.brandId}`);
    const hash = crypto.createHash('sha256').update(rawBody).digest('hex');
    const record = (outcome: string, status: string | null) =>
      ctx.db.run(
        'INSERT INTO sales_events (event_key, provider, event_id, kind, status, order_id, product_id, occurred_at, received_at, payload_hash, outcome, environment) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        eventKey,
        ev.provider,
        ev.eventId,
        ev.kind,
        status,
        ev.orderId,
        ev.productId,
        ev.occurredAt,
        now,
        hash,
        outcome,
        ctx.environment,
      );

    if (ev.kind === 'cart_abandoned') return ingestCart(ctx, ev, product, record, now);

    const status = ev.status as SaleStatus;
    const customer = upsertCustomer(ctx, ev.email, product.locale, now);
    const offer = findOffer(product, ev.offerCode);
    const orderKey = `${ev.provider}:${ev.orderId}`;
    const cur = ctx.db.get<{
      id: string;
      status: SaleStatus;
      status_at: string;
      customer_id: string;
      product_id: string;
      currency: string;
      gross_cents: number;
    }>(
      'SELECT id, status, status_at, customer_id, product_id, currency, gross_cents FROM orders WHERE provider = ? AND provider_order_id = ? AND environment = ?',
      ev.provider,
      ev.orderId,
      ctx.environment,
    );
    if (cur && cur.customer_id !== customer.id)
      throw new ValidationError('pedido já pertence a outro cliente');
    if (cur && (cur.product_id !== ev.productId || cur.currency !== ev.currency))
      throw new ValidationError('produto ou moeda divergente');
    if (status === 'approved' && ev.grossCents <= 0)
      throw new ValidationError('aprovação sem valor positivo');
    if ((status === 'complete' || status === 'protest') && (!cur || !ACCESS.includes(cur.status))) {
      throw new ValidationError('aguardando aprovação anterior para conciliação');
    }
    if (cur && (status === 'refunded' || status === 'chargeback') && ev.grossCents === 0)
      ev = { ...ev, grossCents: cur.gross_cents };
    if (cur && !shouldApply(cur.status, cur.status_at, status, ev.occurredAt)) {
      record('stale', status);
      return { outcome: 'stale', orderId: cur.id, kept: cur.status } as const;
    }
    const orderId = cur?.id ?? newKey('ord');
    const campaign = campaignOf(ev.origin);
    if (!cur) {
      ctx.db.run(
        'INSERT INTO orders (id, provider, provider_order_id, customer_id, product_id, offer_id, status, status_at, gross_cents, fee_cents, currency, payment_method, is_order_bump, origin_src, origin_sck, origin_xcod, approval_source, created_at, updated_at, environment) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        orderId,
        ev.provider,
        ev.orderId,
        customer.id,
        product.productId,
        offer.id,
        status,
        ev.occurredAt,
        ev.grossCents,
        ev.feeCents,
        ev.currency,
        ev.paymentMethod,
        ev.isOrderBump ? 1 : 0,
        ev.origin.src,
        ev.origin.sck,
        ev.origin.xcod,
        `webhook:${ev.provider}`,
        now,
        now,
        ctx.environment,
      );
    } else {
      ctx.db.run(
        'UPDATE orders SET status = ?, status_at = ?, gross_cents = CASE WHEN ? > 0 THEN ? ELSE gross_cents END, fee_cents = COALESCE(?, fee_cents), payment_method = COALESCE(?, payment_method), updated_at = ? WHERE id = ?',
        status,
        ev.occurredAt,
        ev.grossCents,
        ev.grossCents,
        ev.feeCents,
        ev.paymentMethod,
        now,
        orderId,
      );
    }
    record('applied', status);

    // Dinheiro: receita e taxa na primeira vez que o pedido mostra que foi pago (mesmo se o
    // reembolso chegar antes da aprovação); depois reembolso ou chargeback.
    const paidStatuses: SaleStatus[] = ['approved', 'protest', 'complete', 'refunded', 'chargeback'];
    if (paidStatuses.includes(status) && ev.grossCents > 0) {
      const base = {
        occurredAt: ev.occurredAt,
        currency: ev.currency,
        productId: product.productId,
        offerId: offer.id,
        campaign,
      };
      const hasRevenue = ctx.db.get('SELECT 1 FROM sales_ledger WHERE id = ?', `${orderKey}:gross_revenue`);
      if (!hasRevenue) {
        ledger(ctx, {
          ...base,
          key: `${orderKey}:gross_revenue`,
          category: 'gross_revenue',
          cents: ev.grossCents,
          source: `webhook ${ev.provider} ${ev.eventId}`,
        });
        const fee =
          ev.feeCents ?? Math.round((ev.grossCents * HOTMART_FEE.bps) / 10_000) + HOTMART_FEE.fixedCents;
        ledger(ctx, {
          ...base,
          key: `${orderKey}:platform_fee`,
          category: 'platform_fee',
          cents: fee,
          source:
            ev.feeCents === null
              ? `estimativa ${HOTMART_FEE.bps / 100}% + taxa fixa (sem comissão no evento)`
              : `webhook ${ev.provider} ${ev.eventId}`,
        });
      }
      const refunded = ctx.db.get('SELECT 1 FROM sales_ledger WHERE id = ?', `${orderKey}:refund`);
      if (status === 'refunded')
        ledger(ctx, {
          ...base,
          key: `${orderKey}:refund`,
          category: 'refund',
          cents: ev.grossCents,
          source: `webhook ${ev.provider} ${ev.eventId}`,
        });
      // Chargeback depois de reembolso não devolve o dinheiro duas vezes.
      if (status === 'chargeback' && !refunded)
        ledger(ctx, {
          ...base,
          key: `${orderKey}:chargeback`,
          category: 'chargeback',
          cents: ev.grossCents,
          source: `webhook ${ev.provider} ${ev.eventId}`,
        });
    }

    // Acesso.
    const active = ctx.db.get<{ id: string }>(
      'SELECT id FROM entitlements WHERE order_id = ? AND status = ?',
      orderId,
      'active',
    );
    let access: 'granted' | 'revoked' | 'unchanged' = 'unchanged';
    const conversion = (kind: 'purchase' | 'refund') => {
      if (!ctx.conversions?.length) return;
      const consent = ctx.db.get<{ granted: number }>(
        'SELECT granted FROM consents WHERE customer_ref = ? AND kind = ?',
        customer.ref,
        'marketing',
      );
      queueConversions(
        ctx.db,
        ctx.environment,
        ctx.conversions,
        {
          kind,
          orderKey,
          occurredAt: ev.occurredAt,
          valueCents: ev.grossCents,
          currency: ev.currency,
          productId: product.productId,
          productName: product.name,
          pageUrl: `${new URL(ctx.memberUrl).origin}/p/${product.productId}/`,
          campaign,
          emailIfConsented: consent?.granted === 1 ? ev.email : null,
        },
        now,
      );
    };
    const mail = (template: Parameters<typeof queueEmail>[1]['template'], vars = {}) =>
      queueEmail(ctx.db, {
        template,
        customerId: customer.id,
        customerRef: customer.ref,
        product,
        brand,
        vars: { memberUrl: ctx.memberUrl, ...vars },
        dedupeKey: `${orderKey}:${template}`,
        environment: ctx.environment,
      });
    if (status === 'approved' && !active) {
      grantAccess(ctx, {
        orderId,
        customerId: customer.id,
        product,
        reason: `pagamento confirmado (${ev.provider} ${ev.eventId})`,
        at: now,
      });
      access = 'granted';
      mail('purchase_confirmed', { amount: formatCents(ev.grossCents, ev.currency) });
      ctx.db.run(
        "UPDATE carts SET status = 'converted', updated_at = ? WHERE customer_ref = ? AND product_id = ? AND status IN ('open','contacted')",
        now,
        customer.ref,
        product.productId,
      );
      track(ctx, {
        name: 'purchase',
        productId: product.productId,
        offerId: offer.id,
        valueCents: ev.grossCents,
        currency: ev.currency,
        campaign,
        dedupe: `${orderKey}:purchase`,
        at: now,
      });
      conversion('purchase');
    } else if (!ACCESS.includes(status) && active) {
      revokeAccess(ctx, orderId, product, status, now);
      access = 'revoked';
      if (status === 'refunded') mail('refund_confirmed');
      else if (status === 'canceled' || status === 'expired') mail('access_canceled');
      if (status === 'refunded' || status === 'chargeback')
        track(ctx, {
          name: status === 'refunded' ? 'refund' : 'chargeback',
          productId: product.productId,
          offerId: offer.id,
          valueCents: ev.grossCents,
          currency: ev.currency,
          campaign,
          dedupe: `${orderKey}:${status}`,
          at: now,
        });
      if (status === 'refunded' || status === 'chargeback') conversion('refund');
    } else if (!active) {
      if (status === 'pending') mail('payment_pending');
      if (status === 'canceled' || status === 'expired')
        mail('payment_refused', { checkoutUrl: product.checkout.liveUrl ?? undefined });
      if (status === 'refunded') mail('refund_confirmed');
    }
    if (status === 'chargeback')
      ctx.db.audit('sistema', 'chargeback', orderId, `produto ${product.productId}: avisar o Luis`);
    return { outcome: 'applied', orderId, status, access } as const;
  });
}

function ingestCart(
  ctx: EngineContext,
  ev: SaleEvent,
  product: ProductCommerce,
  record: (outcome: string, status: string | null) => void,
  now: string,
): IngestOutcome {
  const ref = ev.email ? ctx.db.customerRef(ev.email) : null;
  let status = 'open';
  if (!ref) status = 'no_contact';
  else {
    const bought = ctx.db.get(
      "SELECT 1 FROM orders o JOIN customers c ON c.id = o.customer_id WHERE c.ref = ? AND o.product_id = ? AND o.status IN ('approved','protest','complete')",
      ref,
      product.productId,
    );
    if (bought) status = 'already_customer';
    const optedOut = ctx.db.get<{ granted: number }>(
      'SELECT granted FROM consents WHERE customer_ref = ? AND kind = ?',
      ref,
      'marketing',
    );
    if (optedOut && optedOut.granted === 0) status = 'opted_out';
    // Sem consentimento de marketing não há por que falar com a pessoa: o e-mail não é guardado (S04).
    else if (status === 'open' && optedOut?.granted !== 1) status = 'no_consent';
  }
  // Um carrinho aberto por pessoa e produto: abandonos repetidos não geram novas mensagens.
  const open = ref
    ? ctx.db.get<{ id: string }>(
        "SELECT id FROM carts WHERE customer_ref = ? AND product_id = ? AND status IN ('open','contacted')",
        ref,
        product.productId,
      )
    : undefined;
  record('applied', null);
  // Contato só fica no banco quando há como (e por que) falar com a pessoa.
  if (status === 'open' && ev.email) upsertCustomer(ctx, ev.email, product.locale, now);
  if (open) {
    ctx.db.run('UPDATE carts SET updated_at = ? WHERE id = ?', now, open.id);
    return { outcome: 'cart', cartId: open.id, status: 'repeat' };
  }
  const id = newKey('cart');
  ctx.db.run(
    'INSERT INTO carts (id, product_id, offer_code, customer_ref, status, messages, reason, created_at, updated_at, environment) VALUES (?,?,?,?,?,?,?,?,?,?)',
    id,
    product.productId,
    ev.offerCode,
    ref,
    status,
    0,
    null,
    ev.occurredAt,
    now,
    ctx.environment,
  );
  track(ctx, {
    name: 'checkout_abandoned',
    productId: product.productId,
    offerId: null,
    valueCents: null,
    currency: null,
    campaign: null,
    dedupe: `cart:${ev.eventId}`,
    at: now,
  });
  return { outcome: 'cart', cartId: id, status };
}

export function grantAccess(
  ctx: EngineContext,
  i: { orderId: string; customerId: string; product: ProductCommerce; reason: string; at: string },
) {
  ctx.db.run(
    "INSERT INTO entitlements (id, customer_id, product_id, order_id, status, granted_at, revoked_at, reason) VALUES (?,?,?,?, 'active', ?, NULL, ?) ON CONFLICT(order_id) DO UPDATE SET status = 'active', revoked_at = NULL, reason = excluded.reason",
    newKey('ent'),
    i.customerId,
    i.product.productId,
    i.orderId,
    i.at,
    i.reason,
  );
  ctx.db.run(
    "INSERT INTO deliveries (id, order_id, customer_id, product_id, kind, status, attempts, last_error, payload, created_at, updated_at) VALUES (?,?,?,?,?, 'queued', 0, NULL, '{}', ?, ?) ON CONFLICT(order_id, kind) DO NOTHING",
    newKey('dlv'),
    i.orderId,
    i.customerId,
    i.product.productId,
    i.product.delivery.kind,
    i.at,
    i.at,
  );
}

function revokeAccess(
  ctx: EngineContext,
  orderId: string,
  product: ProductCommerce,
  status: SaleStatus,
  at: string,
) {
  ctx.db.run(
    "UPDATE entitlements SET status = 'revoked', revoked_at = ?, reason = ? WHERE order_id = ?",
    at,
    status,
    orderId,
  );
  const d = ctx.db.get<{ payload: string }>(
    "SELECT payload FROM deliveries WHERE order_id = ? AND kind = 'license'",
    orderId,
  );
  if (d) {
    const lic = (JSON.parse(d.payload) as { lic?: string }).lic;
    if (lic)
      ctx.db.run(
        'INSERT OR IGNORE INTO revocations (lic, product_id, order_id, reason, created_at, environment) VALUES (?,?,?,?,?,?)',
        lic,
        product.delivery.appId ?? product.productId,
        orderId,
        status,
        at,
        ctx.environment,
      );
  }
  // Entrega ainda não feita não acontece depois do cancelamento.
  ctx.db.run(
    "UPDATE deliveries SET status = 'canceled', updated_at = ? WHERE order_id = ? AND status IN ('queued','failed')",
    at,
    orderId,
  );
}

/**
 * Autorização administrativa registrada: libera acesso sem pagamento confirmado (cortesia,
 * suporte, compra fora da plataforma). Exige motivo e autor; fica no log de auditoria.
 */
export function adminGrant(
  ctx: EngineContext,
  i: { email: string; productId: string; reason: string; actor: string; grossCents?: number },
): { orderId: string } {
  if (i.reason.trim().length < 10)
    throw new ValidationError('autorização administrativa: motivo com 10+ caracteres');
  if (!/^[\w.-]{2,40}$/.test(i.actor))
    throw new ValidationError('autorização administrativa: autor inválido');
  const product = findProduct(ctx.catalog, i.productId);
  const now = (ctx.now?.() ?? new Date()).toISOString();
  return ctx.db.tx(() => {
    const customer = upsertCustomer(ctx, i.email.trim().toLowerCase(), product.locale, now);
    const orderId = newKey('ord');
    const main = findOffer(product, null);
    ctx.db.run(
      "INSERT INTO orders (id, provider, provider_order_id, customer_id, product_id, offer_id, status, status_at, gross_cents, fee_cents, currency, payment_method, is_order_bump, origin_src, origin_sck, origin_xcod, approval_source, created_at, updated_at, environment) VALUES (?, 'admin', ?, ?, ?, ?, 'approved', ?, ?, 0, 'BRL', 'other', 0, NULL, NULL, NULL, ?, ?, ?, ?)",
      orderId,
      orderId,
      customer.id,
      product.productId,
      main.id,
      now,
      i.grossCents ?? 0,
      `admin:${i.actor}`,
      now,
      now,
      ctx.environment,
    );
    grantAccess(ctx, {
      orderId,
      customerId: customer.id,
      product,
      reason: `autorização administrativa: ${i.reason.trim()}`,
      at: now,
    });
    ctx.db.audit(i.actor, 'admin_grant', orderId, `${product.productId}: ${i.reason.trim()}`);
    return { orderId };
  });
}

export function track(
  ctx: EngineContext,
  e: {
    name: string;
    productId: string | null;
    offerId: string | null;
    valueCents: number | null;
    currency: string | null;
    campaign: string | null;
    dedupe: string;
    at: string;
  },
) {
  ctx.db.run(
    'INSERT OR IGNORE INTO tracking_events (id, name, product_id, offer_id, session_id, utm_source, utm_medium, utm_campaign, utm_content, utm_term, value_cents, currency, created_at, environment) VALUES (?,?,?,?,NULL,NULL,NULL,?,NULL,NULL,?,?,?,?)',
    `srv:${e.dedupe}`,
    e.name,
    e.productId,
    e.offerId,
    e.campaign,
    e.valueCents,
    e.currency,
    e.at,
    ctx.environment,
  );
}

export function formatCents(cents: number, currency: string): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency })
    .format(cents / 100)
    .replace(/ /g, ' ');
}

/** Prazo para guardar o corpo de um webhook que falhou (contém dados do comprador). */
export const FAILURE_BODY_RETENTION_DAYS = 30;

/**
 * Retenção (S03): falha aberta há mais de FAILURE_BODY_RETENTION_DAYS perde o corpo e vira
 * 'discarded'. O erro e a referência ficam para auditoria; o dado pessoal sai.
 */
export function purgeOldFailures(db: SalesDb, now = new Date()): number {
  const limit = new Date(now.getTime() - FAILURE_BODY_RETENTION_DAYS * 86_400_000).toISOString();
  const r = db.run(
    "UPDATE failures SET body = NULL, status = 'discarded', updated_at = ? WHERE status = 'open' AND created_at < ?",
    now.toISOString(),
    limit,
  );
  return Number(r.changes);
}

/** Registra uma falha de processamento para reprocessar depois (corpo guardado só no banco). */
export function recordFailure(
  db: SalesDb,
  kind: string,
  ref: string,
  error: string,
  body: string | null,
  now = new Date(),
) {
  const at = now.toISOString();
  const found = db.get<{ id: string }>(
    "SELECT id FROM failures WHERE kind = ? AND ref = ? AND status = 'open'",
    kind,
    ref,
  );
  if (found) {
    db.run(
      'UPDATE failures SET attempts = attempts + 1, error = ?, updated_at = ? WHERE id = ?',
      error.slice(0, 300),
      at,
      found.id,
    );
    return found.id;
  }
  const id = newKey('fail');
  db.run(
    "INSERT INTO failures (id, kind, ref, error, body, attempts, status, created_at, updated_at) VALUES (?,?,?,?,?,1,'open',?,?)",
    id,
    kind,
    ref,
    error.slice(0, 300),
    body,
    at,
    at,
  );
  return id;
}
