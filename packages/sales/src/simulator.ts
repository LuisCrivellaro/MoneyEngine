import crypto from 'node:crypto';
import type { ProductCommerce } from './catalog.ts';

/**
 * Simulador de eventos no formato do webhook 2.0.0 da Hotmart, SÓ para o ambiente de teste.
 * Gera o corpo que a Hotmart mandaria (campos conferidos na documentação oficial em 2026-12-13)
 * para exercitar o caminho real: autenticação → validação → pedido → acesso → entrega.
 * Os valores são de teste, marcados `teste-`; nada aqui é credencial ou venda real.
 */

export const TEST_UCODE = (productId: string) => `teste-${productId}`;
export const TEST_NUMERIC_ID = (productId: string) =>
  String(
    900_000 +
      (parseInt(crypto.createHash('sha256').update(productId).digest('hex').slice(0, 6), 16) % 99_999),
  );

export type SimEvent =
  | 'PURCHASE_APPROVED'
  | 'PURCHASE_BILLET_PRINTED'
  | 'PURCHASE_CANCELED'
  | 'PURCHASE_EXPIRED'
  | 'PURCHASE_REFUNDED'
  | 'PURCHASE_CHARGEBACK'
  | 'PURCHASE_PROTEST'
  | 'PURCHASE_COMPLETE'
  | 'PURCHASE_OUT_OF_SHOPPING_CART';

export interface SimInput {
  event: SimEvent;
  product: ProductCommerce;
  email: string;
  transaction?: string;
  offerCode?: string;
  valueCents?: number;
  feeCents?: number | null;
  at?: Date;
  eventId?: string;
  src?: string;
  sck?: string;
  orderBumpParent?: string;
}

/** Mapa ucode/id numérico → produto para o parser, incluindo os códigos de teste. */
export function productMaps(products: ProductCommerce[]) {
  const ucodes: Record<string, string> = {};
  const ids: Record<string, string> = {};
  for (const p of products) {
    if (p.checkout.productUcode) ucodes[p.checkout.productUcode] = p.productId;
    if (p.checkout.productNumericId) ids[p.checkout.productNumericId] = p.productId;
    if (p.environment === 'teste') {
      ucodes[TEST_UCODE(p.productId)] = p.productId;
      ids[TEST_NUMERIC_ID(p.productId)] = p.productId;
    }
  }
  return { products: ucodes, productIds: ids };
}

export function simulateHotmart(i: SimInput): string {
  const at = i.at ?? new Date();
  const id = i.eventId ?? `teste-${crypto.randomUUID()}`;
  const offer =
    i.offerCode ?? i.product.offers.find((o) => o.kind === 'main')?.providerOfferCode ?? 'principal';
  if (i.event === 'PURCHASE_OUT_OF_SHOPPING_CART') {
    return JSON.stringify({
      id,
      creation_date: at.getTime(),
      event: i.event,
      version: '2.0.0',
      data: {
        affiliate: false,
        product: { id: Number(TEST_NUMERIC_ID(i.product.productId)), name: i.product.name },
        buyer: { name: 'Pessoa de Teste', email: i.email, phone: '' },
        offer: { code: offer },
        checkout_country: { name: 'Brasil', iso: 'BR' },
      },
    });
  }
  const value = i.valueCents ?? i.product.offers.find((o) => o.kind === 'main')?.prices.BRL ?? 0;
  const fee = i.feeCents === undefined ? Math.round(value * 0.099) + 249 : i.feeCents;
  const transaction = i.transaction ?? `HP-TESTE-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  return JSON.stringify({
    id,
    creation_date: at.getTime(),
    event: i.event,
    version: '2.0.0',
    data: {
      product: {
        id: Number(TEST_NUMERIC_ID(i.product.productId)),
        ucode: TEST_UCODE(i.product.productId),
        name: i.product.name,
      },
      buyer: { email: i.email, name: 'Pessoa de Teste' },
      purchase: {
        transaction,
        status: i.event.replace('PURCHASE_', ''),
        approved_date: at.getTime(),
        price: { value: value / 100, currency_value: 'BRL' },
        offer: { code: offer },
        payment: { type: 'PIX', installments_number: 1 },
        origin: { src: i.src ?? null, sck: i.sck ?? null, xcod: null },
        order_bump: i.orderBumpParent
          ? { is_order_bump: true, parent_purchase_transaction: i.orderBumpParent }
          : { is_order_bump: false },
      },
      commissions: fee === null ? [] : [{ source: 'MARKETPLACE', value: fee / 100, currency_value: 'BRL' }],
    },
  });
}
