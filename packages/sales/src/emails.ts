import type { Brand, ProductCommerce } from './catalog.ts';
import type { Env, SalesDb } from './store.ts';
import { newKey } from './store.ts';

/**
 * E-mails transacionais e de relacionamento. NESTA ETAPA NADA É ENVIADO: cada mensagem vai para
 * a tabela `email_outbox` com status `prepared`. O envio real (Resend ou alternativa) entra na
 * Etapa 09 por um `EmailSender` que lê o outbox; até lá, `sendPrepared` recusa.
 *
 * Regras: texto simples e verdadeiro; nenhuma promessa que o produto não cumpra; rodapé com o
 * fornecedor da marca (PENDENTE quando o Luis ainda não definiu); mensagens de marketing só com
 * consentimento registrado e com link de descadastro.
 */

export const TEMPLATES = [
  'purchase_confirmed',
  'access_granted',
  'usage_instructions',
  'welcome',
  'login_link',
  'payment_pending',
  'payment_refused',
  'cart_recovery',
  'product_update',
  'support_received',
  'refund_confirmed',
  'access_canceled',
  'complementary_offer',
  'feedback_request',
] as const;
export type TemplateId = (typeof TEMPLATES)[number];

/** Mensagens que dependem de consentimento de marketing (as outras são transacionais). */
export const MARKETING: readonly TemplateId[] = ['cart_recovery', 'complementary_offer', 'product_update'];

export interface EmailVars {
  customerName?: string | null;
  productName: string;
  brand: Brand;
  memberUrl?: string;
  loginUrl?: string;
  checkoutUrl?: string;
  accessUrl?: string;
  licenseCode?: string;
  docsUrl?: string;
  amount?: string;
  ticketId?: string;
  offerName?: string;
  offerBenefit?: string;
  updateNote?: string;
  unsubscribeUrl?: string;
  benefits?: string[];
  /** Recuperação de carrinho: 1 = lembrete com benefícios; 2 = resposta a uma dúvida comum e garantia. */
  cartStep?: number;
  question?: { q: string; a: string } | null;
  guaranteeDays?: number;
}

const pend = (v: string | null, what: string) => v ?? `[PENDENTE: ${what}]`;

function footer(v: EmailVars, marketing: boolean): string {
  const s = v.brand.supplier;
  const lines = [
    '--',
    `${v.brand.name}. Fornecedor: ${pend(s.legalName, 'razão social')}, ${pend(s.document, 'CNPJ/CPF')}.`,
    `Suporte: ${pend(s.supportEmail, 'e-mail de suporte')}.`,
  ];
  if (marketing)
    lines.push(`Para não receber mais mensagens como esta: ${v.unsubscribeUrl ?? '[link de descadastro]'}`);
  return lines.join('\n');
}

export function renderEmail(t: TemplateId, v: EmailVars): { subject: string; body: string } {
  const hi = v.customerName ? `Olá, ${v.customerName.split(' ')[0]}.` : 'Olá.';
  const p = v.productName;
  const bodies: Record<TemplateId, [string, string[]]> = {
    purchase_confirmed: [
      `Compra confirmada: ${p}`,
      [
        hi,
        `O pagamento de ${p}${v.amount ? ` (${v.amount})` : ''} foi confirmado.`,
        'Em seguida você recebe as instruções de acesso.',
      ],
    ],
    access_granted: [
      `Seu acesso a ${p}`,
      [
        hi,
        `Seu acesso a ${p} está liberado.`,
        v.accessUrl ? `Abra o produto: ${v.accessUrl}` : '',
        v.licenseCode ? `Seu código de ativação (guarde e não compartilhe):\n${v.licenseCode}` : '',
        v.memberUrl ? `Seus produtos, arquivos e ajuda ficam na área do cliente: ${v.memberUrl}` : '',
      ],
    ],
    usage_instructions: [
      `Como usar ${p}`,
      [
        hi,
        `O guia de uso de ${p} está aqui: ${v.docsUrl ?? v.memberUrl ?? '[link do guia]'}.`,
        'Se algo não funcionar, responda este e-mail.',
      ],
    ],
    welcome: [
      `Bem-vindo(a) a ${p}`,
      [
        hi,
        `Obrigado pela compra de ${p}.`,
        'Comece pelo guia rápido e, se tiver dúvida, fale com o suporte pelo endereço no fim desta mensagem.',
      ],
    ],
    login_link: [
      `Seu link de acesso à área do cliente`,
      [
        hi,
        `Use este link para entrar (vale por 15 minutos e funciona uma vez): ${v.loginUrl ?? '[link]'}`,
        'Se não foi você que pediu, ignore esta mensagem.',
      ],
    ],
    payment_pending: [
      `Pagamento pendente: ${p}`,
      [
        hi,
        `Recebemos o seu pedido de ${p}, e o pagamento ainda não foi confirmado.`,
        'O acesso é liberado quando a plataforma de pagamento confirmar. Nada mais é cobrado.',
      ],
    ],
    payment_refused: [
      `Pagamento não aprovado: ${p}`,
      [
        hi,
        `O pagamento de ${p} não foi aprovado e nada foi cobrado.`,
        v.checkoutUrl ? `Se quiser tentar de novo: ${v.checkoutUrl}` : '',
      ],
    ],
    cart_recovery:
      (v.cartStep ?? 1) === 1
        ? [
            `Você deixou ${p} no checkout`,
            [
              hi,
              `Você começou a compra de ${p} e não terminou.`,
              ...(v.benefits ?? []).slice(0, 3).map((b) => `- ${b}`),
              v.checkoutUrl ? `Para continuar: ${v.checkoutUrl}` : '',
              'Se decidiu não comprar, tudo bem: esta é uma sequência curta e acaba sozinha.',
            ],
          ]
        : [
            `Uma dúvida comum sobre ${p}`,
            [
              hi,
              v.question
                ? `${v.question.q}\n${v.question.a}`
                : `Ficou alguma dúvida sobre ${p}? Responda este e-mail.`,
              v.guaranteeDays
                ? `Você tem ${v.guaranteeDays} dias de garantia: se não servir, pede o reembolso pela plataforma de pagamento.`
                : '',
              v.checkoutUrl ? `Se quiser concluir: ${v.checkoutUrl}` : '',
              'Esta é a última mensagem sobre este pedido.',
            ],
          ],
    product_update: [
      `Novidade em ${p}`,
      [
        hi,
        v.updateNote ?? '[descrição da atualização]',
        v.memberUrl ? `Detalhes na área do cliente: ${v.memberUrl}` : '',
      ],
    ],
    support_received: [
      `Recebemos sua mensagem${v.ticketId ? ` (${v.ticketId})` : ''}`,
      [
        hi,
        'Sua mensagem chegou ao suporte e será respondida por este e-mail.',
        'Não peça nem envie senhas ou dados de cartão.',
      ],
    ],
    refund_confirmed: [
      `Reembolso registrado: ${p}`,
      [
        hi,
        `O reembolso de ${p} foi registrado pela plataforma de pagamento.`,
        'O acesso ao produto foi encerrado. O prazo de estorno segue as regras do meio de pagamento.',
      ],
    ],
    access_canceled: [
      `Acesso encerrado: ${p}`,
      [
        hi,
        `O acesso a ${p} foi encerrado porque o pedido foi cancelado.`,
        'Se acha que é um engano, responda este e-mail.',
      ],
    ],
    complementary_offer: [
      `${v.offerName ?? 'Oferta'} para quem usa ${p}`,
      [
        hi,
        v.offerBenefit ?? '[benefício declarado na oferta]',
        v.checkoutUrl ? `Detalhes e condições: ${v.checkoutUrl}` : '',
        'É opcional e só é cobrado se você comprar.',
      ],
    ],
    feedback_request: [
      `Como está sendo usar ${p}?`,
      [
        hi,
        'Se puder, conte em uma resposta o que funcionou e o que faltou.',
        'A resposta vai para quem cuida do produto e não é publicada.',
      ],
    ],
  };
  const [subject, lines] = bodies[t];
  return { subject, body: [...lines.filter(Boolean), '', footer(v, MARKETING.includes(t))].join('\n') };
}

/**
 * Prepara (não envia) uma mensagem. `dedupeKey` evita duplicar: a mesma chave nunca gera duas
 * mensagens. Marketing sem consentimento é recusado e registrado como `blocked_no_consent`.
 */
export function queueEmail(
  db: SalesDb,
  input: {
    template: TemplateId;
    customerId: string | null;
    customerRef: string | null;
    product: ProductCommerce;
    brand: Brand;
    vars: Omit<EmailVars, 'productName' | 'brand'>;
    dedupeKey: string;
    environment: Env;
    now?: Date;
    /** Origem pública do site (ex.: https://loja.exemplo): monta o link de descadastro do marketing. */
    siteUrl?: string;
  },
): { id: string; status: string } | { duplicate: true } {
  if (db.get('SELECT id FROM email_outbox WHERE dedupe_key = ?', input.dedupeKey)) return { duplicate: true };
  const marketing = MARKETING.includes(input.template);
  let status = 'prepared';
  let unsubscribe: string | undefined;
  if (marketing) {
    unsubscribe =
      input.customerRef && input.siteUrl ? unsubscribeUrl(db, input.siteUrl, input.customerRef) : undefined;
    const c = input.customerRef
      ? db.get<{ granted: number }>(
          'SELECT granted FROM consents WHERE customer_ref = ? AND kind = ?',
          input.customerRef,
          'marketing',
        )
      : undefined;
    if (c?.granted !== 1) status = 'blocked_no_consent';
    // Marketing sem link de descadastro funcionando não sai (LGPD e regras dos provedores de e-mail).
    else if (!unsubscribe) status = 'blocked_no_unsubscribe';
  }
  const msg = renderEmail(input.template, {
    ...input.vars,
    ...(unsubscribe ? { unsubscribeUrl: unsubscribe } : {}),
    productName: input.product.name,
    brand: input.brand,
  });
  const id = newKey('mail');
  db.run(
    'INSERT INTO email_outbox (id, customer_id, template, subject, body, marketing, status, dedupe_key, created_at, environment) VALUES (?,?,?,?,?,?,?,?,?,?)',
    id,
    input.customerId,
    input.template,
    msg.subject,
    msg.body,
    marketing ? 1 : 0,
    status,
    input.dedupeKey,
    (input.now ?? new Date()).toISOString(),
    input.environment,
  );
  return { id, status };
}

/** Envio real: desligado nesta etapa (Etapa 09, com provedor aprovado pelo Luis). */
export function sendPrepared(): never {
  throw new Error(
    'Envio de e-mail desligado: integração de e-mail pendente (Etapa 09). As mensagens ficam no outbox.',
  );
}

export function unsubscribeUrl(db: SalesDb, siteUrl: string, customerRef: string): string {
  const u = new URL('/descadastro', siteUrl);
  u.searchParams.set('r', customerRef);
  u.searchParams.set('t', db.unsubscribeToken(customerRef));
  return u.href;
}

/**
 * Descadastro: nega o consentimento de marketing e encerra os carrinhos abertos da pessoa.
 * Mensagens transacionais (compra, acesso, suporte, reembolso) continuam.
 */
export function unsubscribe(db: SalesDb, customerRef: string, now = new Date()): { carts: number } {
  return db.tx(() => {
    setConsent(db, customerRef, 'marketing', false, 'descadastro', now);
    const r = db.run(
      "UPDATE carts SET status = 'opted_out', reason = 'descadastro', updated_at = ? WHERE customer_ref = ? AND status IN ('open','contacted')",
      now.toISOString(),
      customerRef,
    );
    db.run(
      "UPDATE email_outbox SET status = 'canceled_opt_out' WHERE marketing = 1 AND status = 'prepared' AND customer_id IN (SELECT id FROM customers WHERE ref = ?)",
      customerRef,
    );
    return { carts: Number(r.changes) };
  });
}

export function setConsent(
  db: SalesDb,
  customerRef: string,
  kind: 'marketing',
  granted: boolean,
  source: string,
  now = new Date(),
) {
  db.run(
    'INSERT INTO consents (customer_ref, kind, granted, source, at) VALUES (?,?,?,?,?) ON CONFLICT(customer_ref, kind) DO UPDATE SET granted = excluded.granted, source = excluded.source, at = excluded.at',
    customerRef,
    kind,
    granted ? 1 : 0,
    source.slice(0, 80),
    now.toISOString(),
  );
}
