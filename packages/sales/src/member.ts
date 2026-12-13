import fs from 'node:fs';
import path from 'node:path';
import type { Catalog } from './catalog.ts';
import { envBanner, esc, fmtDate, html, money, type Raw, raw } from './html.ts';
import type { Env, SalesDb } from './store.ts';

/**
 * Área do cliente centralizada (todas as marcas). Mostra só o que o cliente comprou: toda
 * consulta filtra por `customer_id` da sessão. Não cita o nome interno da operação.
 */

export function page(title: string, env: Env, body: Raw | string, opts: { admin?: boolean } = {}): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/p/_/app.css">
</head>
<body class="${opts.admin ? 'admin' : 'member'}">
${envBanner(env)}
${typeof body === 'string' ? body : body.html}
</body>
</html>`;
}

/** Markdown mínimo (títulos, listas, negrito, parágrafos), sempre escapado. */
export function miniMarkdown(md: string): string {
  const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  const close = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (const line of md.split(/\r?\n/)) {
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    const li = line.match(/^\s*[-*]\s+(.*)$/);
    const ol = line.match(/^\s*\d+\.\s+(.*)$/);
    if (h?.[1] && h[2] !== undefined) {
      close();
      const lvl = Math.min(h[1].length + 1, 4);
      out.push(`<h${lvl}>${inline(h[2])}</h${lvl}>`);
    } else if (li?.[1] !== undefined || ol?.[1] !== undefined) {
      const kind = li ? 'ul' : 'ol';
      if (list !== kind) {
        close();
        out.push(`<${kind}>`);
        list = kind;
      }
      out.push(`<li>${inline((li?.[1] ?? ol?.[1]) as string)}</li>`);
    } else if (line.trim()) {
      close();
      out.push(`<p>${inline(line.trim())}</p>`);
    } else close();
  }
  close();
  return out.join('\n');
}

export function loginPage(env: Env, msg: string | null, error = false): string {
  return page(
    'Área do cliente',
    env,
    html`<main class="narrow">
      <h1>Área do cliente</h1>
      <p>Digite o e-mail usado na compra. Enviamos um link de acesso que vale por 15 minutos e funciona uma vez. Não há senha.</p>
      ${msg ? html`<p class="${error ? 'msg msg--err' : 'msg'}" role="status">${msg}</p>` : ''}
      <form method="post" action="/conta/entrar">
        <label for="email">E-mail da compra</label>
        <input id="email" name="email" type="email" autocomplete="email" required maxlength="254">
        <button type="submit">Receber link de acesso</button>
      </form>
      ${env === 'teste' ? html`<p class="small">Ambiente de teste: o link não é enviado; ele fica no outbox de e-mail do Command Center.</p>` : ''}
    </main>`,
  );
}

interface ProductRow {
  order_id: string;
  product_id: string;
  status: string;
  created_at: string;
  gross_cents: number;
  currency: string;
  access: string;
  delivery_kind: string | null;
  delivery_status: string | null;
  payload: string | null;
}

export function memberProducts(db: SalesDb, customerId: string): ProductRow[] {
  return db.all<ProductRow>(
    `SELECT o.id AS order_id, o.product_id, o.status, o.created_at, o.gross_cents, o.currency, e.status AS access,
            d.kind AS delivery_kind, d.status AS delivery_status, d.payload
     FROM entitlements e JOIN orders o ON o.id = e.order_id
     LEFT JOIN deliveries d ON d.order_id = o.id
     WHERE e.customer_id = ? ORDER BY o.created_at DESC`,
    customerId,
  );
}

const STATUS_PT: Record<string, string> = {
  active: 'Acesso liberado',
  revoked: 'Acesso encerrado',
  queued: 'Preparando a entrega',
  failed: 'Entrega com problema: já estamos tentando de novo',
  delivered: 'Entregue',
  delegated: 'Entregue pela plataforma de pagamento',
  waiting_human: 'Aguardando a equipe',
  canceled: 'Entrega cancelada',
};

export function homePage(
  db: SalesDb,
  catalog: Catalog,
  env: Env,
  customerId: string,
  csrf: string,
  notice: string | null,
): string {
  const rows = memberProducts(db, customerId);
  const email =
    db.get<{ email: string }>('SELECT email FROM customers WHERE id = ?', customerId)?.email ?? '';
  const owned = new Set(rows.filter((r) => r.access === 'active').map((r) => r.product_id));
  const cards = rows.map((r) => {
    const p = catalog.products.find((x) => x.productId === r.product_id);
    const brand = p ? catalog.brands.find((b) => b.id === p.brandId) : undefined;
    const pay = r.payload
      ? (JSON.parse(r.payload) as { token?: string; files?: string[]; accessUrl?: string | null })
      : {};
    const active = r.access === 'active';
    return html`<article class="card" aria-labelledby="p-${r.order_id}">
      <h2 id="p-${r.order_id}">${p?.name ?? r.product_id}</h2>
      <p class="small">${brand?.name ?? ''} · comprado em ${fmtDate(r.created_at)} · ${money(r.gross_cents, r.currency)}</p>
      <p class="badge ${active ? 'badge--ok' : 'badge--off'}">${STATUS_PT[r.access] ?? r.access}${active && r.delivery_status ? ` · ${STATUS_PT[r.delivery_status] ?? r.delivery_status}` : ''}</p>
      ${
        active && pay.token
          ? html`<label for="lic-${r.order_id}">Código de ativação (não compartilhe)</label><textarea id="lic-${r.order_id}" readonly rows="3">${pay.token}</textarea>`
          : ''
      }
      ${active && pay.accessUrl ? html`<p><a class="button" href="${pay.accessUrl}">Abrir o produto</a></p>` : ''}
      ${active && !pay.accessUrl && r.delivery_kind === 'license' ? html`<p class="small">O endereço do app aparece aqui quando o produto for publicado.</p>` : ''}
      ${
        active && pay.files?.length
          ? html`<ul class="files">${pay.files.map((f) => html`<li><a href="/conta/download/${r.product_id}/${encodeURIComponent(f)}">Baixar ${f}</a></li>`)}</ul>`
          : ''
      }
      ${active && p?.delivery.docsPath ? html`<p><a href="/conta/produto/${r.product_id}">Guia de uso e perguntas frequentes</a></p>` : ''}
      ${!active ? html`<p class="small">Se acha que é um engano, fale com o suporte abaixo.</p>` : ''}
    </article>`;
  });
  const others = catalog.products.filter((p) => !owned.has(p.productId) && p.status === 'published');
  return page(
    'Seus produtos',
    env,
    html`<header class="top"><p>${email}</p><form method="post" action="/conta/sair"><input type="hidden" name="csrf" value="${csrf}"><button class="link" type="submit">Sair</button></form></header>
    <main class="narrow">
      <h1>Seus produtos</h1>
      ${notice ? html`<p class="msg" role="status">${notice}</p>` : ''}
      ${rows.length ? cards : html`<p>Nenhuma compra encontrada para este e-mail.</p>`}
      <section aria-labelledby="sup"><h2 id="sup">Suporte</h2>
        <p>Conte o que aconteceu. Não envie senhas, dados de cartão nem documentos.</p>
        <form method="post" action="/conta/suporte">
          <input type="hidden" name="csrf" value="${csrf}">
          <label for="sp">Produto</label>
          <select id="sp" name="product">${rows.map((r) => html`<option value="${r.product_id}">${catalog.products.find((x) => x.productId === r.product_id)?.name ?? r.product_id}</option>`)}</select>
          <label for="ss">Assunto</label><input id="ss" name="subject" required maxlength="140">
          <label for="sb">Mensagem</label><textarea id="sb" name="body" required rows="5" maxlength="4000"></textarea>
          <button type="submit">Enviar ao suporte</button>
        </form>
      </section>
      ${
        others.length
          ? html`<section aria-labelledby="out"><h2 id="out">Outros produtos</h2><ul>${others.map((p) => html`<li><a href="/p/${p.productId}/">${p.name}</a></li>`)}</ul></section>`
          : ''
      }
    </main>`,
  );
}

export function productDocsPage(
  rootDir: string,
  catalog: Catalog,
  env: Env,
  productId: string,
): string | null {
  const p = catalog.products.find((x) => x.productId === productId);
  if (!p?.delivery.docsPath) return null;
  const f = path.join(rootDir, p.delivery.docsPath);
  if (!fs.existsSync(f)) return null;
  return page(
    `${p.name}: guia`,
    env,
    html`<main class="narrow doc"><p><a href="/conta">← Seus produtos</a></p>${raw(miniMarkdown(fs.readFileSync(f, 'utf8')))}</main>`,
  );
}
