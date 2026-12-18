import { licenseIdFor } from '../../commerce/src/fulfillment.ts';
import { signLicense } from '../../factory/src/license.ts';
import { findProduct } from './catalog.ts';
import { queueEmail } from './emails.ts';
import { type EngineContext, recordFailure, track } from './engine.ts';

/**
 * Entrega automática. Roda depois do pagamento confirmado (fila `deliveries`), separada da
 * transação do webhook: se a entrega falhar (chave ausente, arquivo faltando), o pagamento já
 * está registrado e a entrega é tentada de novo, sem duplicar nada.
 *
 * Formatos: licença de software (código assinado), download (arquivos autorizados na área do
 * cliente), app web (endereço de acesso), Hotmart Club (a plataforma entrega) e manual (serviço,
 * espera uma pessoa). Agentes de IA, automações, extensões e pacotes de workflows entram como
 * download ou app web conforme o produto.
 */

export const MAX_DELIVERY_ATTEMPTS = 5;

export interface DeliveryOptions {
  /** Chave privada de licença do app (teste: data/keys/<appId>-teste.json). null = ausente. */
  licenseKey(appId: string): string | null;
  /** Confere se um arquivo de entrega existe (products/<slug>/delivery/<arquivo>). */
  fileExists(productId: string, file: string): boolean;
}

interface Row {
  id: string;
  order_id: string;
  customer_id: string;
  product_id: string;
  kind: string;
  attempts: number;
  provider: string;
  provider_order_id: string;
  ref: string;
}

/** Link de acesso absoluto (vai no e-mail): caminhos como /apps/<id>/ ganham o endereço do servidor. */
export function absoluteAccessUrl(accessUrl: string | undefined, memberUrl: string): string | null {
  if (!accessUrl) return null;
  try {
    return new URL(accessUrl, memberUrl).toString();
  } catch {
    return null;
  }
}

export async function runDeliveries(ctx: EngineContext, opts: DeliveryOptions) {
  const rows = ctx.db.all<Row>(
    `SELECT d.id, d.order_id, d.customer_id, d.product_id, d.kind, d.attempts, o.provider, o.provider_order_id, c.ref
     FROM deliveries d JOIN orders o ON o.id = d.order_id JOIN customers c ON c.id = d.customer_id
     WHERE d.status IN ('queued','failed') AND d.attempts < ? AND o.environment = ? ORDER BY d.created_at`,
    MAX_DELIVERY_ATTEMPTS,
    ctx.environment,
  );
  const result = { delivered: 0, failed: 0, waiting: 0 };
  for (const r of rows) {
    const now = (ctx.now?.() ?? new Date()).toISOString();
    try {
      // Acesso pode ter sido revogado entre a fila e a execução.
      const ent = ctx.db.get(
        'SELECT 1 FROM entitlements WHERE order_id = ? AND status = ?',
        r.order_id,
        'active',
      );
      if (!ent) {
        ctx.db.run("UPDATE deliveries SET status = 'canceled', updated_at = ? WHERE id = ?", now, r.id);
        continue;
      }
      const product = findProduct(ctx.catalog, r.product_id);
      const brand = ctx.catalog.brands.find((b) => b.id === product.brandId);
      if (!brand) throw new Error(`marca ausente: ${product.brandId}`);
      let payload: Record<string, unknown> = {};
      let status = 'delivered';
      const d = product.delivery;
      if (r.kind === 'license') {
        const key = opts.licenseKey(d.appId as string);
        if (!key) throw new Error(`chave de licença ausente para ${d.appId}`);
        const lic = licenseIdFor(r.provider, r.provider_order_id);
        const iat = Math.floor(Date.parse(now) / 1000);
        const token = await signLicense(
          {
            v: 1,
            lic,
            product: d.appId as string,
            plan: d.plan as string,
            buyerRef: r.ref,
            iat,
            exp: d.days ? iat + d.days * 86_400 : null,
          },
          key,
        );
        payload = { lic, token, accessUrl: absoluteAccessUrl(d.accessUrl, ctx.memberUrl) };
      } else if (r.kind === 'download') {
        const missing = (d.files ?? []).filter((f) => !opts.fileExists(product.productId, f));
        if (missing.length) throw new Error(`arquivo de entrega ausente: ${missing.join(', ')}`);
        payload = { files: d.files };
      } else if (r.kind === 'web_app') {
        payload = { accessUrl: absoluteAccessUrl(d.accessUrl, ctx.memberUrl) };
      } else if (r.kind === 'hotmart_club') {
        payload = { delegated: 'hotmart_club' };
        status = 'delegated';
      } else {
        status = 'waiting_human';
      }
      const saved = ctx.db.tx(() => {
        const change = ctx.db.run(
          "UPDATE deliveries SET status = ?, attempts = attempts + 1, last_error = NULL, payload = ?, updated_at = ? WHERE id = ? AND status IN ('queued','failed') AND EXISTS (SELECT 1 FROM entitlements e WHERE e.order_id=deliveries.order_id AND e.status='active')",
          status,
          JSON.stringify(payload),
          now,
          r.id,
        );
        if (!change.changes) return false;
        ctx.db.run(
          "UPDATE failures SET status = 'resolved', updated_at = ? WHERE kind = 'delivery' AND ref = ? AND status = 'open'",
          now,
          r.id,
        );
        if (status === 'waiting_human') return true;
        const base = {
          customerId: r.customer_id,
          customerRef: r.ref,
          product,
          brand,
          environment: ctx.environment,
        };
        queueEmail(ctx.db, {
          ...base,
          template: 'access_granted',
          vars: {
            memberUrl: ctx.memberUrl,
            accessUrl: (payload.accessUrl as string | undefined) ?? undefined,
            licenseCode: (payload.token as string | undefined) ?? undefined,
          },
          dedupeKey: `${r.order_id}:access_granted`,
        });
        queueEmail(ctx.db, {
          ...base,
          template: 'usage_instructions',
          vars: { memberUrl: ctx.memberUrl, docsUrl: `${ctx.memberUrl}/produto/${product.productId}` },
          dedupeKey: `${r.order_id}:usage_instructions`,
        });
        track(ctx, {
          name: 'delivery',
          productId: product.productId,
          offerId: null,
          valueCents: null,
          currency: null,
          campaign: null,
          dedupe: `${r.order_id}:delivery`,
          at: now,
        });
        return true;
      });
      if (!saved) continue;
      if (status === 'waiting_human') result.waiting++;
      else result.delivered++;
    } catch (e) {
      const msg = (e as Error).message;
      const failed = ctx.db.run(
        "UPDATE deliveries SET status = 'failed', attempts = attempts + 1, last_error = ?, updated_at = ? WHERE id = ? AND status IN ('queued','failed') AND EXISTS (SELECT 1 FROM entitlements e WHERE e.order_id=deliveries.order_id AND e.status='active')",
        msg.slice(0, 300),
        now,
        r.id,
      );
      if (!failed.changes) continue;
      recordFailure(ctx.db, 'delivery', r.id, msg, null);
      result.failed++;
    }
  }
  return result;
}

/** Lista de licenças canceladas de um app (o que o app baixa em revoked.json). */
export function revokedList(ctx: EngineContext, appId: string): string[] {
  return ctx.db
    .all<{ lic: string }>(
      'SELECT lic FROM revocations WHERE product_id = ? AND environment = ? ORDER BY created_at',
      appId,
      ctx.environment,
    )
    .map((r) => r.lic);
}

/** Feedback pós-compra: 7 dias depois da entrega, uma vez, se o acesso continua ativo. */
export function scheduleFeedback(ctx: EngineContext, now = new Date()) {
  const limit = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const rows = ctx.db.all<{ order_id: string; customer_id: string; product_id: string; ref: string }>(
    `SELECT d.order_id, d.customer_id, d.product_id, c.ref FROM deliveries d
     JOIN entitlements e ON e.order_id = d.order_id AND e.status = 'active'
     JOIN customers c ON c.id = d.customer_id JOIN orders o ON o.id = d.order_id
     WHERE d.status = 'delivered' AND d.updated_at <= ? AND o.environment = ?`,
    limit,
    ctx.environment,
  );
  let queued = 0;
  for (const r of rows) {
    const product = findProduct(ctx.catalog, r.product_id);
    const brand = ctx.catalog.brands.find((b) => b.id === product.brandId);
    if (!brand) continue;
    const q = queueEmail(ctx.db, {
      template: 'feedback_request',
      customerId: r.customer_id,
      customerRef: r.ref,
      product,
      brand,
      vars: {},
      dedupeKey: `${r.order_id}:feedback_request`,
      environment: ctx.environment,
      now,
    });
    if (!('duplicate' in q)) queued++;
  }
  return queued;
}
