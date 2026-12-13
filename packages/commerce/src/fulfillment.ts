import crypto from 'node:crypto';
import { type LicenseClaims, signLicense } from '../../factory/src/license.ts';
import type { CommerceEvent } from '../../integrations/src/contracts.ts';
import { ValidationError } from '../../shared/src/errors.ts';

/**
 * Entrega de produto com licença: transforma o evento de pagamento normalizado (já validado e
 * deduplicado por `processCommerceEvent`) em emissão ou cancelamento de licença.
 *
 * - Compra aprovada: emite um código assinado (Ed25519). O id da licença deriva do pedido
 *   (provedor + transação), então reenvio do webhook gera o mesmo id e reembolso acha a licença
 *   sem banco de dados.
 * - Reembolso, chargeback e cancelamento: o id entra na lista de revogação que o app baixa.
 * - Order bump não gera licença (é complemento da compra principal).
 *
 * Roda no servidor de licenças (Worker, Etapa 08). Hoje só em ambiente de teste, com chave de
 * teste: nenhuma conta, checkout ou envio real.
 */

export interface LicensedProduct {
  /** Id que o app confere na licença (APP_ID do produto). */
  appId: string;
  plan: string;
  /** Validade em dias; null = vitalícia. */
  days: number | null;
}

export type Fulfillment =
  | { action: 'issue'; lic: string; token: string; claims: LicenseClaims }
  | { action: 'revoke'; lic: string; reason: CommerceEvent['type'] }
  | { action: 'none'; reason: string };

/** Id estável da licença a partir do pedido: 22 caracteres base64url do sha256. */
export function licenseIdFor(provider: string, orderId: string): string {
  if (!provider || !orderId) throw new ValidationError('licença: provedor e pedido são obrigatórios');
  return crypto.createHash('sha256').update(`${provider}:${orderId}`).digest('base64url').slice(0, 22);
}

export async function fulfillLicense(
  event: CommerceEvent,
  opts: { privateKey: string; products: Record<string, LicensedProduct>; now?: Date },
): Promise<Fulfillment> {
  const product = opts.products[event.productId];
  if (!product) return { action: 'none', reason: `produto sem licença configurada: ${event.productId}` };
  if (event.isOrderBump) return { action: 'none', reason: 'order bump não gera licença' };
  const lic = licenseIdFor(event.provider, event.orderId);
  if (event.type === 'purchase.approved') {
    const iat = Math.floor((opts.now ?? new Date()).getTime() / 1000);
    const claims: LicenseClaims = {
      v: 1,
      lic,
      product: product.appId,
      plan: product.plan,
      buyerRef: event.buyerRef,
      iat,
      exp: product.days === null ? null : iat + product.days * 86_400,
    };
    return { action: 'issue', lic, token: await signLicense(claims, opts.privateKey), claims };
  }
  if (
    event.type === 'purchase.refunded' ||
    event.type === 'purchase.chargeback' ||
    event.type === 'purchase.canceled'
  )
    return { action: 'revoke', lic, reason: event.type };
  return { action: 'none', reason: `evento sem efeito na licença: ${event.type}` };
}

/** Acrescenta um id à lista de revogação (sem duplicar, ordenada, só ids válidos). */
export function addRevocation(list: unknown, lic: string): string[] {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(lic)) throw new ValidationError('licença: id inválido');
  const cur = Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  return [...new Set([...cur, lic])].sort();
}
