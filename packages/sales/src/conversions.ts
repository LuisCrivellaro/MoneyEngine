import crypto from 'node:crypto';
import { ga4CommerceEvent } from '../../integrations/src/adapters/ga4.ts';
import type { Env, SalesDb } from './store.ts';
import { newKey } from './store.ts';
import { metaPurchaseEvent } from './tracking.ts';

/**
 * Registro de conversões para plataformas externas (GA4, Meta). A venda nunca espera a plataforma:
 * o motor só grava um item na fila `conversion_jobs` (dentro da mesma transação do pedido) e o
 * trabalhador `runConversionJobs` envia depois, com novas tentativas. `dedupe_key` impede item
 * duplicado para o mesmo pedido e plataforma.
 *
 * Privacidade: GA4 recebe um client_id derivado do pedido (não da pessoa) e nenhum dado pessoal.
 * Meta só recebe a compra quando a pessoa consentiu com marketing, e o e-mail vai em hash SHA-256.
 */
export type ConversionTarget = 'ga4' | 'meta-pixel';

export interface ConversionInput {
  kind: 'purchase' | 'refund';
  orderKey: string;
  occurredAt: string;
  valueCents: number;
  currency: string;
  productId: string;
  productName: string;
  pageUrl: string;
  campaign: string | null;
  /** E-mail só quando há consentimento de marketing; senão null (e Meta não recebe nada). */
  emailIfConsented: string | null;
}

export function queueConversions(
  db: SalesDb,
  env: Env,
  targets: readonly ConversionTarget[],
  i: ConversionInput,
  now: string,
): string[] {
  const queued: string[] = [];
  const orderHash = crypto.createHash('sha256').update(i.orderKey).digest('hex');
  for (const t of targets) {
    let payload: unknown;
    if (t === 'ga4')
      payload = ga4CommerceEvent({
        kind: i.kind,
        clientId: `srv.${orderHash.slice(0, 16)}`,
        transactionId: orderHash.slice(0, 24),
        valueCents: i.valueCents,
        currency: i.currency,
        productId: i.productId,
        productName: i.productName,
        campaign: i.campaign,
      });
    else {
      // A API de Conversões não tem evento de reembolso padrão; e sem consentimento, nada vai.
      if (i.kind !== 'purchase' || !i.emailIfConsented) continue;
      payload = metaPurchaseEvent({
        orderKey: i.orderKey,
        occurredAt: i.occurredAt,
        valueCents: i.valueCents,
        currency: i.currency,
        productId: i.productId,
        pageUrl: i.pageUrl,
        emailIfConsented: i.emailIfConsented,
      });
    }
    const r = db.run(
      'INSERT OR IGNORE INTO conversion_jobs (id, integration, kind, dedupe_key, payload, status, attempts, next_attempt_at, last_error, created_at, updated_at, environment) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      newKey('cv'),
      t,
      i.kind,
      `${t}:${i.kind}:${i.orderKey}`,
      JSON.stringify(payload),
      'queued',
      0,
      now,
      null,
      now,
      now,
      env,
    );
    if (r.changes) queued.push(t);
  }
  return queued;
}
