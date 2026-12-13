import crypto from 'node:crypto';
import type { CheckoutProvider, CommerceEvent, CommerceEventType } from '../../integrations/src/contracts.ts';
import { isRecord, ValidationError } from '../../shared/src/index.ts';
import { parseCommerceEvent, verifyWebhookToken } from './index.ts';

/**
 * Adaptador do webhook da Hotmart (versão 2.0.0, "Eventos de pedido").
 * Formato conferido em https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/purchase-webhook/
 * em 2026-12-13: cabeçalho X-HOTMART-HOTTOK; campos id, creation_date (ms), event, version, data.
 *
 * O e-mail do comprador vira sha256 aqui e não sai deste módulo. Nome, telefone, documento e
 * endereço do comprador são ignorados. Eventos que não mudam acesso nem dinheiro (boleto impresso,
 * atraso, expiração, garantia encerrada) são reconhecidos e ignorados, sem erro.
 */

export const HOTMART_PROVIDER = 'hotmart';
export const HOTMART_TOKEN_HEADER = 'x-hotmart-hottok';

const EVENT_MAP: Record<string, CommerceEventType | null> = {
  PURCHASE_APPROVED: 'purchase.approved',
  PURCHASE_REFUNDED: 'purchase.refunded',
  PURCHASE_CHARGEBACK: 'purchase.chargeback',
  PURCHASE_CANCELED: 'purchase.canceled',
  // Reconhecidos, sem efeito de acesso ou de dinheiro no MoneyEngine:
  PURCHASE_COMPLETE: null, // fim do prazo de garantia
  PURCHASE_BILLET_PRINTED: null,
  PURCHASE_PROTEST: null, // pedido de reembolso aberto; o efeito vem com REFUNDED
  PURCHASE_EXPIRED: null,
  PURCHASE_DELAYED: null,
};

const PAYMENT: Record<string, CommerceEvent['paymentMethod']> = {
  PIX: 'pix',
  CREDIT_CARD: 'card',
  BILLET: 'boleto',
};

export type HotmartParse = { event: CommerceEvent } | { ignored: string };

export interface HotmartOptions {
  /** product.ucode da Hotmart → id interno do produto (products/<slug>). */
  products: Record<string, string>;
}

const rec = (v: unknown, field: string) => {
  if (!isRecord(v)) throw new ValidationError(`hotmart: ${field} ausente`);
  return v;
};

/** Valor decimal da Hotmart (ex.: 150.6) em centavos, sem erro de ponto flutuante. */
export function toCents(v: unknown, field: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0)
    throw new ValidationError(`hotmart: ${field} numérico >= 0`);
  return Math.round(v * 100);
}

export function buyerRefFromEmail(email: string): string {
  const norm = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(norm)) throw new ValidationError('hotmart: e-mail do comprador inválido');
  return crypto.createHash('sha256').update(norm).digest('hex');
}

/** Converte o corpo do webhook no evento normalizado (ou diz por que ignorou). */
export function parseHotmartWebhook(rawBody: string, opts: HotmartOptions): HotmartParse {
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    throw new ValidationError('hotmart: corpo não é JSON');
  }
  const b = rec(body, 'corpo');
  if (b.version !== '2.0.0')
    throw new ValidationError(`hotmart: versão não suportada (${String(b.version)})`);
  const name = typeof b.event === 'string' ? b.event : '';
  if (!(name in EVENT_MAP)) return { ignored: `evento não tratado: ${name || '(vazio)'}` };
  const type = EVENT_MAP[name];
  if (!type) return { ignored: `evento sem efeito no MoneyEngine: ${name}` };

  const data = rec(b.data, 'data');
  const product = rec(data.product, 'data.product');
  const purchase = rec(data.purchase, 'data.purchase');
  const buyer = rec(data.buyer, 'data.buyer');
  const price = rec(purchase.price, 'data.purchase.price');

  const ucode = typeof product.ucode === 'string' ? product.ucode : '';
  const productId = opts.products[ucode];
  if (!productId) throw new ValidationError(`hotmart: produto não mapeado (ucode ${ucode || 'vazio'})`);
  if (typeof buyer.email !== 'string') throw new ValidationError('hotmart: data.buyer.email ausente');
  if (typeof b.creation_date !== 'number') throw new ValidationError('hotmart: creation_date (ms) ausente');
  const transaction = typeof purchase.transaction === 'string' ? purchase.transaction : '';

  const currency = price.currency_value;
  // Taxa da plataforma: comissão de origem MARKETPLACE na mesma moeda, quando vier no payload.
  const commissions = Array.isArray(data.commissions) ? data.commissions.filter(isRecord) : [];
  const fee = commissions.find((c) => c.source === 'MARKETPLACE' && c.currency_value === currency);
  const payment = isRecord(purchase.payment) ? purchase.payment : {};
  const offer = isRecord(purchase.offer) ? purchase.offer : {};
  const bump = isRecord(purchase.order_bump) ? purchase.order_bump : {};
  // Doc: com is_order_bump true e parent vazio, a própria compra é a principal.
  const parent = typeof bump.parent_purchase_transaction === 'string' ? bump.parent_purchase_transaction : '';
  const isOrderBump = bump.is_order_bump === true && parent !== '' && parent !== transaction;

  const event = parseCommerceEvent({
    provider: HOTMART_PROVIDER,
    providerEventId: b.id,
    type,
    occurredAt: new Date(b.creation_date).toISOString(),
    productId,
    offerCode: typeof offer.code === 'string' ? offer.code : null,
    orderId: transaction,
    buyerRef: buyerRefFromEmail(buyer.email),
    grossCents: toCents(price.value, 'data.purchase.price.value'),
    platformFeeCents: fee ? toCents(fee.value, 'commissions.value') : null,
    currency,
    paymentMethod: typeof payment.type === 'string' ? (PAYMENT[payment.type] ?? 'other') : null,
    isOrderBump,
    isUpsell: false, // o payload 2.0.0 não marca upsell; a oferta (offerCode) identifica
  });
  return { event };
}

/** CheckoutProvider da Hotmart para o contrato de integrações. */
export function hotmartProvider(opts: HotmartOptions & { token?: string }): CheckoutProvider {
  return {
    name: HOTMART_PROVIDER,
    verifyWebhook(headers) {
      const key = Object.keys(headers).find((k) => k.toLowerCase() === HOTMART_TOKEN_HEADER);
      return verifyWebhookToken(key ? headers[key] : undefined, opts.token);
    },
    parseWebhook(rawBody) {
      const r = parseHotmartWebhook(rawBody, opts);
      if ('ignored' in r) throw new ValidationError(`hotmart: ${r.ignored}`);
      return r.event;
    },
  };
}
