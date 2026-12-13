import fs from 'node:fs';
import path from 'node:path';
import { ValidationError } from '../../shared/src/index.ts';
import type { Catalog } from './catalog.ts';
import { queueEmail } from './emails.ts';
import { type Env, newKey, type SalesDb } from './store.ts';

/**
 * Atendimento: tickets com histórico, categoria, sugestão da base de conhecimento e
 * escalonamento humano. A sugestão é ponto de partida para o Customer Success revisar; nunca
 * é enviada sozinha. Reembolso, cobrança e pedido jurídico sempre escalam para o Luis.
 */

export const CATEGORIES = ['presale', 'access', 'bug', 'refund', 'improvement', 'billing', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

const RULES: [Category, RegExp][] = [
  ['refund', /reembols|estorn|devolu|arrepend|cancelar (a )?compra|quero (meu )?dinheiro/i],
  ['billing', /cobran|cobrad|boleto|pix|cart[aã]o|fatura|nota fiscal/i],
  ['access', /acesso|c[oó]digo|licen[cç]a|login|entrar|link|ativa/i],
  ['bug', /erro|bug|n[aã]o funciona|travou|trava|n[aã]o abre|sumiu|apagou/i],
  ['improvement', /sugest|seria bom|poderia ter|melhoria|faltou|gostaria que/i],
];

export function classify(text: string, isCustomer: boolean): { category: Category; escalate: boolean } {
  const found = RULES.find(([, re]) => re.test(text));
  const category: Category = found ? found[0] : isCustomer ? 'other' : 'presale';
  const escalate =
    category === 'refund' ||
    category === 'billing' ||
    /procon|advogad|processo|justi[cç]a|lgpd|dados pessoais/i.test(text);
  return { category, escalate };
}

/**
 * Remove o que parece número de cartão, documento, telefone ou e-mail antes de guardar: o texto
 * do ticket vai para agentes de IA (S12). O contato do cliente já está no cadastro.
 */
export function scrub(text: string): string {
  return text
    .replace(/\b\d(?:[ .-]?\d){12,18}\b/g, '[número removido]')
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[documento removido]')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[e-mail removido]')
    .replace(/(?:\+?55\s?)?\(?\b\d{2}\)?[\s-]?9?\d{4}[\s-]?\d{4}\b/g, '[telefone removido]')
    .slice(0, 4000);
}

interface KbEntry {
  q: string;
  a: string;
}

/** Lê pares pergunta/resposta (`**Pergunta?** resposta`) da base de conhecimento do produto. */
export function readKb(rootDir: string, kbPath: string): KbEntry[] {
  const f = path.join(rootDir, kbPath);
  if (!fs.existsSync(f)) return [];
  const out: KbEntry[] = [];
  for (const block of fs.readFileSync(f, 'utf8').split(/\n\s*\n/)) {
    const m = block.replace(/\n/g, ' ').match(/^\*\*(.+?)\*\*\s*(.+)$/);
    if (m?.[1] && m[2]) out.push({ q: m[1].trim(), a: m[2].trim() });
  }
  return out;
}

const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3),
  );

export function suggestFromKb(kb: KbEntry[], text: string): KbEntry | null {
  const t = words(text);
  let best: { e: KbEntry; score: number } | null = null;
  for (const e of kb) {
    const score = [...words(e.q)].filter((w) => t.has(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { e, score };
  }
  return best?.e ?? null;
}

export function createTicket(
  db: SalesDb,
  catalog: Catalog,
  rootDir: string,
  i: {
    customerId: string | null;
    customerRef: string | null;
    productId: string | null;
    subject: string;
    body: string;
    environment: Env;
    now?: Date;
  },
): { id: string; category: Category; escalate: boolean } {
  const subject = scrub(i.subject.trim()).slice(0, 140);
  const body = scrub(i.body.trim());
  if (subject.length < 3 || body.length < 10)
    throw new ValidationError('Escreva um assunto e uma mensagem com pelo menos 10 caracteres.');
  if (i.productId && i.customerId) {
    const owns = db.get(
      'SELECT 1 FROM entitlements WHERE customer_id = ? AND product_id = ?',
      i.customerId,
      i.productId,
    );
    if (!owns) throw new ValidationError('produto não pertence a este cliente');
  }
  const { category, escalate } = classify(`${subject} ${body}`, !!i.customerId);
  const product = i.productId ? catalog.products.find((p) => p.productId === i.productId) : undefined;
  const hit = product ? suggestFromKb(readKb(rootDir, product.support.kbPath), `${subject} ${body}`) : null;
  const at = (i.now ?? new Date()).toISOString();
  const id = newKey('tkt');
  db.run(
    'INSERT INTO tickets (id, customer_id, product_id, category, subject, body, status, escalate, suggestion, created_at, updated_at, environment) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    id,
    i.customerId,
    i.productId,
    category,
    subject,
    body,
    'open',
    escalate ? 1 : 0,
    hit ? `${hit.q} ${hit.a}`.slice(0, 1000) : null,
    at,
    at,
    i.environment,
  );
  if (product && i.customerId) {
    const brand = catalog.brands.find((b) => b.id === product.brandId);
    if (brand)
      queueEmail(db, {
        template: 'support_received',
        customerId: i.customerId,
        customerRef: i.customerRef,
        product,
        brand,
        vars: { ticketId: id },
        dedupeKey: `${id}:support_received`,
        environment: i.environment,
      });
  }
  return { id, category, escalate };
}

export function addTicketNote(
  db: SalesDb,
  ticketId: string,
  author: string,
  body: string,
  status?: 'open' | 'waiting' | 'resolved',
) {
  if (!db.get('SELECT 1 FROM tickets WHERE id = ?', ticketId))
    throw new ValidationError('ticket inexistente');
  const at = new Date().toISOString();
  db.run(
    'INSERT INTO ticket_notes (id, ticket_id, author, body, at) VALUES (?,?,?,?,?)',
    newKey('note'),
    ticketId,
    author.slice(0, 40),
    scrub(body),
    at,
  );
  if (status) db.run('UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?', status, at, ticketId);
}

/**
 * Contexto para o Customer Success: o que o cliente do ticket comprou e o estado de cada acesso.
 * Não devolve e-mail nem dado de pagamento: só produto, status e datas.
 */
export function ticketContext(db: SalesDb, ticketId: string) {
  const t = db.get<{
    id: string;
    customer_id: string | null;
    product_id: string | null;
    category: string;
    subject: string;
    body: string;
    status: string;
    escalate: number;
    suggestion: string | null;
  }>(
    'SELECT id, customer_id, product_id, category, subject, body, status, escalate, suggestion FROM tickets WHERE id = ?',
    ticketId,
  );
  if (!t) throw new ValidationError('ticket inexistente');
  const purchases = t.customer_id
    ? db.all<{ product_id: string; status: string; created_at: string; access: string | null }>(
        `SELECT o.product_id, o.status, o.created_at, e.status AS access FROM orders o
         LEFT JOIN entitlements e ON e.order_id = o.id WHERE o.customer_id = ? ORDER BY o.created_at`,
        t.customer_id,
      )
    : [];
  const notes = db.all<{ author: string; body: string; at: string }>(
    'SELECT author, body, at FROM ticket_notes WHERE ticket_id = ? ORDER BY at',
    ticketId,
  );
  return {
    ticket: { ...t, escalate: t.escalate === 1 },
    purchases: purchases.map((p) => ({ ...p })),
    notes: notes.map((n) => ({ ...n })),
  };
}
