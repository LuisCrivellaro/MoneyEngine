/**
 * Recuperação de carrinho: sequência curta, só com consentimento de marketing, que para sozinha.
 *
 * Regras (seção 11 do prompt da Etapa 08):
 * - no máximo CART_SEQUENCE.length mensagens por carrinho, espaçadas;
 * - para na compra (o motor marca `converted`), no descadastro, sem consentimento ou no prazo;
 * - quem já é cliente do produto ou abandonou de novo não recebe mensagens novas (motor);
 * - as mensagens só ficam PREPARADAS no outbox: o envio é da Etapa 09, com aprovação.
 */
import { queueEmail } from './emails.ts';
import type { EngineContext } from './engine.ts';
import { loadSalesPage } from './pages.ts';

export const CART_SEQUENCE = [
  { afterHours: 1, focus: 'lembrete com benefícios' },
  { afterHours: 24, focus: 'dúvida comum e garantia' },
] as const;
export const CART_WINDOW_DAYS = 7;
const OBJECTION = /pre[çc]o|garantia|reembolso|funciona|internet|celular|computador|dif[ií]cil|tempo/i;

export interface CartRunResult {
  prepared: number;
  blocked: number;
  closed: number;
  waiting: number;
}

export function cartRecovery(ctx: EngineContext, opts: { rootDir: string }): CartRunResult {
  const now = ctx.now ? ctx.now() : new Date();
  const res: CartRunResult = { prepared: 0, blocked: 0, closed: 0, waiting: 0 };
  const carts = ctx.db.all<{
    id: string;
    product_id: string;
    customer_ref: string | null;
    messages: number;
    created_at: string;
  }>(
    "SELECT id, product_id, customer_ref, messages, created_at FROM carts WHERE environment = ? AND status IN ('open','contacted') ORDER BY created_at",
    ctx.environment,
  );
  const close = (id: string, status: string, reason: string) => {
    ctx.db.run(
      'UPDATE carts SET status = ?, reason = ?, updated_at = ? WHERE id = ?',
      status,
      reason,
      now.toISOString(),
      id,
    );
    res.closed++;
  };
  for (const c of carts) {
    const product = ctx.catalog.products.find((p) => p.productId === c.product_id);
    const brand = product && ctx.catalog.brands.find((b) => b.id === product.brandId);
    if (!product || !brand || !c.customer_ref) {
      close(c.id, 'no_contact', 'produto ou contato ausente');
      continue;
    }
    const ageH = (now.getTime() - Date.parse(c.created_at)) / 3_600_000;
    const consent = ctx.db.get<{ granted: number }>(
      'SELECT granted FROM consents WHERE customer_ref = ? AND kind = ?',
      c.customer_ref,
      'marketing',
    );
    if (consent?.granted === 0) {
      close(c.id, 'opted_out', 'descadastro');
      continue;
    }
    const bought = ctx.db.get(
      "SELECT 1 FROM orders o JOIN customers k ON k.id = o.customer_id WHERE k.ref = ? AND o.product_id = ? AND o.status IN ('approved','protest','complete')",
      c.customer_ref,
      c.product_id,
    );
    if (bought) {
      close(c.id, 'converted', 'compra registrada');
      continue;
    }
    const step = CART_SEQUENCE[c.messages];
    if (!step) {
      close(c.id, 'exhausted', `sequência de ${CART_SEQUENCE.length} mensagens concluída`);
      continue;
    }
    if (ageH > CART_WINDOW_DAYS * 24) {
      close(c.id, 'expired', `mais de ${CART_WINDOW_DAYS} dias`);
      continue;
    }
    if (ageH < step.afterHours) {
      res.waiting++;
      continue;
    }
    const customer = ctx.db.get<{ id: string }>('SELECT id FROM customers WHERE ref = ?', c.customer_ref);
    if (!customer) {
      close(c.id, 'no_contact', 'contato não registrado');
      continue;
    }
    const content = loadSalesPage(opts.rootDir, product.productId);
    const checkoutUrl =
      ctx.environment === 'producao' && product.checkout.liveUrl
        ? product.checkout.liveUrl
        : new URL(`/checkout/${product.productId}`, ctx.memberUrl).href;
    const r = queueEmail(ctx.db, {
      template: 'cart_recovery',
      customerId: customer.id,
      customerRef: c.customer_ref,
      product,
      brand,
      vars: {
        cartStep: c.messages + 1,
        benefits: (content?.benefits ?? []).map((b) => b.title),
        question: content?.faq.find((f) => OBJECTION.test(f.q)) ?? content?.faq[0] ?? null,
        guaranteeDays: product.guarantee.days,
        checkoutUrl,
      },
      dedupeKey: `cart:${c.id}:${c.messages + 1}`,
      environment: ctx.environment,
      now,
      siteUrl: new URL(ctx.memberUrl).origin,
    });
    if ('duplicate' in r) continue;
    if (r.status !== 'prepared') {
      // Sem consentimento (ou sem link de descadastro) a sequência acaba aqui: nada de tentar de novo.
      close(
        c.id,
        'no_consent',
        r.status === 'blocked_no_consent' ? 'sem consentimento de marketing' : r.status,
      );
      res.blocked++;
      continue;
    }
    ctx.db.run(
      "UPDATE carts SET status = 'contacted', messages = ?, updated_at = ? WHERE id = ?",
      c.messages + 1,
      now.toISOString(),
      c.id,
    );
    res.prepared++;
  }
  return res;
}
