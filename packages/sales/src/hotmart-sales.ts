import { HOTMART_PROVIDER, parseHotmartWebhook, toCents } from '../../commerce/src/hotmart.ts';
import type { Currency } from '../../finance/src/index.ts';
import { isRecord, ValidationError } from '../../shared/src/index.ts';

/**
 * Webhook da Hotmart (2.0.0) para a infraestrutura de vendas. Reaproveita `parseHotmartWebhook`
 * (aprovação, reembolso, chargeback, cancelamento: valores, taxa, order bump) e acrescenta o que a
 * venda precisa e o módulo antigo descartava de propósito:
 * - o e-mail do comprador, necessário para entregar o acesso e para o login da área de membros
 *   (fica só no banco transacional, nunca no cofre, em log ou em tarefa: D-041);
 * - os estados sem efeito de dinheiro (boleto impresso, atraso, expiração, contestação aberta,
 *   fim da garantia), que mudam o status do pedido;
 * - a origem da venda (`purchase.origin.src/sck/xcod`);
 * - o abandono de carrinho (`PURCHASE_OUT_OF_SHOPPING_CART`), que identifica o produto pelo
 *   `product.id` numérico (não pelo ucode).
 *
 * Formato conferido nas páginas oficiais em 2026-12-13 (lidas com navegador):
 * developers.hotmart.com/docs/pt-BR/2.0.0/webhook/purchase-webhook/ e .../cart-abandonment-webhook/.
 */

export type SaleStatus =
  'pending' | 'approved' | 'canceled' | 'expired' | 'protest' | 'refunded' | 'chargeback' | 'complete';

export interface SaleEvent {
  provider: string;
  eventId: string;
  kind: 'order' | 'cart_abandoned';
  status: SaleStatus | null;
  occurredAt: string;
  productId: string;
  offerCode: string | null;
  /** Transação do provedor; no abandono, `cart:<id do evento>`. */
  orderId: string;
  email: string;
  grossCents: number;
  feeCents: number | null;
  currency: Currency;
  paymentMethod: string | null;
  isOrderBump: boolean;
  origin: { src: string | null; sck: string | null; xcod: string | null };
}

export interface HotmartSalesOptions {
  /** ucode do produto na Hotmart → produto interno. */
  products: Record<string, string>;
  /** product.id numérico na Hotmart → produto interno (usado no abandono de carrinho). */
  productIds?: Record<string, string>;
}

const STATUS: Record<string, SaleStatus> = {
  PURCHASE_APPROVED: 'approved',
  PURCHASE_REFUNDED: 'refunded',
  PURCHASE_CHARGEBACK: 'chargeback',
  PURCHASE_CANCELED: 'canceled',
  PURCHASE_BILLET_PRINTED: 'pending',
  PURCHASE_DELAYED: 'pending',
  PURCHASE_EXPIRED: 'expired',
  PURCHASE_PROTEST: 'protest',
  PURCHASE_COMPLETE: 'complete',
};

const EMAIL = /^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$/;

export function normalizeEmail(v: unknown): string {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (!EMAIL.test(e) || e.length > 254) throw new ValidationError('e-mail do comprador inválido');
  return e;
}

const text = (v: unknown, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

export function parseHotmartSale(
  rawBody: string,
  opts: HotmartSalesOptions,
): SaleEvent | { ignored: string } {
  if (rawBody.length > 256 * 1024) throw new ValidationError('hotmart: corpo grande demais');
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    throw new ValidationError('hotmart: corpo não é JSON');
  }
  if (!isRecord(body)) throw new ValidationError('hotmart: corpo inválido');
  if (body.version !== '2.0.0')
    throw new ValidationError(`hotmart: versão não suportada (${String(body.version)})`);
  const name = typeof body.event === 'string' ? body.event : '';
  const id = text(body.id);
  if (!id) throw new ValidationError('hotmart: id do evento ausente');
  if (typeof body.creation_date !== 'number')
    throw new ValidationError('hotmart: creation_date (ms) ausente');
  const occurredAt = new Date(body.creation_date).toISOString();
  const data = isRecord(body.data) ? body.data : null;
  if (!data) throw new ValidationError('hotmart: data ausente');
  const buyer = isRecord(data.buyer) ? data.buyer : {};
  const product = isRecord(data.product) ? data.product : {};

  if (name === 'PURCHASE_OUT_OF_SHOPPING_CART') {
    const pid = product.id === undefined ? '' : String(product.id);
    const productId = opts.productIds?.[pid];
    if (!productId)
      throw new ValidationError(`hotmart: produto não mapeado no abandono (id ${pid || 'vazio'})`);
    // Sem e-mail não há com quem falar: o evento é registrado só como contagem.
    let email = '';
    try {
      email = normalizeEmail(buyer.email);
    } catch {
      email = '';
    }
    const offer = isRecord(data.offer) ? data.offer : {};
    return {
      provider: HOTMART_PROVIDER,
      eventId: id,
      kind: 'cart_abandoned',
      status: null,
      occurredAt,
      productId,
      offerCode: text(offer.code, 40),
      orderId: `cart:${id}`,
      email,
      grossCents: 0,
      feeCents: null,
      currency: 'BRL',
      paymentMethod: null,
      isOrderBump: false,
      origin: { src: null, sck: null, xcod: null },
    };
  }

  const status = STATUS[name];
  if (!status) return { ignored: `evento não tratado: ${name || '(vazio)'}` };
  const purchase = isRecord(data.purchase) ? data.purchase : {};
  const origin = isRecord(purchase.origin) ? purchase.origin : {};
  const email = normalizeEmail(buyer.email);
  const base = {
    provider: HOTMART_PROVIDER,
    eventId: id,
    kind: 'order' as const,
    status,
    occurredAt,
    email,
    origin: { src: text(origin.src, 100), sck: text(origin.sck, 100), xcod: text(origin.xcod, 100) },
  };

  // Eventos com dinheiro: o parser antigo valida valores, taxa, moeda e order bump.
  const core = parseHotmartWebhook(rawBody, { products: opts.products });
  if ('event' in core) {
    const e = core.event;
    return {
      ...base,
      productId: e.productId,
      offerCode: e.offerCode,
      orderId: e.orderId,
      grossCents: e.grossCents,
      feeCents: e.platformFeeCents,
      currency: e.currency,
      paymentMethod: e.paymentMethod,
      isOrderBump: e.isOrderBump,
    };
  }

  // Estados sem efeito de dinheiro: validação mínima do que é usado.
  const ucode = typeof product.ucode === 'string' ? product.ucode : '';
  const productId = opts.products[ucode];
  if (!productId) throw new ValidationError(`hotmart: produto não mapeado (ucode ${ucode || 'vazio'})`);
  const transaction = text(purchase.transaction);
  if (!transaction) throw new ValidationError('hotmart: transação ausente');
  const price = isRecord(purchase.price) ? purchase.price : {};
  const offer = isRecord(purchase.offer) ? purchase.offer : {};
  const currency = price.currency_value;
  if (currency !== 'BRL' && currency !== 'USD' && currency !== 'EUR')
    throw new ValidationError(`hotmart: moeda não suportada (${String(currency)})`);
  return {
    ...base,
    productId,
    offerCode: text(offer.code, 40),
    orderId: transaction,
    grossCents: price.value === undefined ? 0 : toCents(price.value, 'price.value'),
    feeCents: null,
    currency,
    paymentMethod: null,
    isOrderBump: false,
  };
}
