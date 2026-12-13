import crypto from 'node:crypto';
import { isRecord, ValidationError } from '../../shared/src/index.ts';
import type { Catalog, Offer, ProductCommerce } from './catalog.ts';

/**
 * Tracking. Fonte primária: eventos próprios, sem cookie e sem dado pessoal (`tracking_events`):
 * page_view e cta_click (página), checkout_start (servidor), purchase, refund, chargeback e
 * checkout_abandoned (webhook). Deduplicação pelo id do evento.
 *
 * Plataformas de anúncio (Meta Pixel + Conversions API, Google Analytics) ficam PREPARADAS e
 * desligadas: só ligam na Etapa 09, com conta do Luis, e o pixel no navegador só depois do
 * consentimento. O mesmo `event_id` vai no pixel e na CAPI para a Meta deduplicar.
 * Atribuição por UTM mostra a origem declarada do clique; não prova que o anúncio causou a venda.
 */

export const CLIENT_EVENTS = ['page_view', 'cta_click'] as const;
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
/** Valor de UTM aceito: letras, números, ponto, hífen e sublinhado, até 100 caracteres. */
export const SAFE_UTM = /^[\w.-]{1,100}$/;
const SAFE = SAFE_UTM;

export interface TrackingInput {
  id: string;
  name: (typeof CLIENT_EVENTS)[number];
  productId: string;
  offerId: string | null;
  utm: Partial<Record<(typeof UTM_KEYS)[number], string>>;
}

export function parseTrackingBody(body: string, catalog: Catalog): TrackingInput {
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    throw new ValidationError('tracking: JSON inválido');
  }
  if (!isRecord(raw)) throw new ValidationError('tracking: objeto');
  const name = raw.name;
  if (typeof name !== 'string' || !(CLIENT_EVENTS as readonly string[]).includes(name))
    throw new ValidationError('tracking: evento não permitido');
  const productId = typeof raw.product === 'string' ? raw.product : '';
  const product = catalog.products.find((p) => p.productId === productId);
  if (!product) throw new ValidationError('tracking: produto desconhecido');
  const offerId =
    typeof raw.offer === 'string' && product.offers.some((o) => o.id === raw.offer) ? raw.offer : null;
  const id = typeof raw.id === 'string' && raw.id.length <= 200 ? raw.id : '';
  if (!id) throw new ValidationError('tracking: id');
  const utm: TrackingInput['utm'] = {};
  const u = isRecord(raw.utm) ? raw.utm : {};
  for (const k of UTM_KEYS) {
    const v = u[k];
    if (typeof v === 'string' && SAFE.test(v)) utm[k] = v.toLowerCase();
  }
  // O id do cliente vira hash: não guardamos o identificador da visita em claro.
  return {
    id: `cli:${crypto.createHash('sha256').update(id).digest('hex').slice(0, 32)}`,
    name: name as TrackingInput['name'],
    productId,
    offerId,
    utm,
  };
}

/**
 * Link do checkout real (produção): oferta da Hotmart (`off`) e origem em `src` (utm_source) e
 * `sck` (utm_campaign), que a Hotmart devolve no webhook em `purchase.origin`.
 * O formato do parâmetro de oferta deve ser conferido no painel da Hotmart (Etapa 09).
 */
export function checkoutRedirect(p: ProductCommerce, offer: Offer, params: URLSearchParams): string | null {
  if (!p.checkout.liveUrl) return null;
  const u = new URL(p.checkout.liveUrl);
  if (offer.providerOfferCode && !u.searchParams.has('off'))
    u.searchParams.set('off', offer.providerOfferCode);
  const src = params.get('utm_source');
  const sck = params.get('utm_campaign');
  if (src && SAFE.test(src)) u.searchParams.set('src', src.toLowerCase());
  if (sck && SAFE.test(sck)) u.searchParams.set('sck', sck.toLowerCase());
  return u.toString();
}

/**
 * Corpo de evento de compra para a Conversions API da Meta (PREPARADO, não enviado).
 * Campos a conferir na documentação oficial quando a conta existir (Etapa 09). O e-mail só vai
 * em hash SHA-256 e só se a pessoa consentiu com marketing; sem consentimento, sem user_data.
 */
export function metaPurchaseEvent(i: {
  orderKey: string;
  occurredAt: string;
  valueCents: number;
  currency: string;
  productId: string;
  pageUrl: string;
  emailIfConsented: string | null;
}) {
  return {
    event_name: 'Purchase',
    event_time: Math.floor(Date.parse(i.occurredAt) / 1000),
    event_id: crypto.createHash('sha256').update(i.orderKey).digest('hex').slice(0, 32),
    action_source: 'website',
    event_source_url: i.pageUrl,
    user_data: i.emailIfConsented
      ? { em: [crypto.createHash('sha256').update(i.emailIfConsented.trim().toLowerCase()).digest('hex')] }
      : {},
    custom_data: {
      currency: i.currency,
      value: i.valueCents / 100,
      content_ids: [i.productId],
      content_type: 'product',
    },
  };
}
