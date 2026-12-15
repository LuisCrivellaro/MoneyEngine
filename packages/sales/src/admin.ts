import { caldaScenarios } from '../../finance/src/planning.ts';
import { DEFAULT_SETTINGS, type IntegrationSettings } from '../../integrations/src/settings.ts';
import { type Catalog, offerEconomics } from './catalog.ts';
import { FUNNELS } from './funnels.ts';
import { fmtDate, html, money, type Raw, raw } from './html.ts';
import { checkHistory, integrationAlerts, integrationCenter, queueSummary } from './integrations.ts';
import { page } from './member.ts';
import { loadSalesPage, publishBlockers } from './pages.ts';
import { financialReport, funnelCounts } from './reports.ts';
import type { Env, SalesDb } from './store.ts';
import { ticketContext } from './support.ts';

/**
 * MoneyEngine Command Center (web, privado, só 127.0.0.1 nesta etapa). Lê o banco de vendas e o
 * estado da operação (fila de agentes, custos, integrações) fornecido pela CLI. Aprovações,
 * pausa e execução de agentes continuam no canal humano da CLI e no OpenBot: aqui aparecem só
 * para leitura, com o comando a usar. Sem número inventado: sem dado, estado vazio.
 */

export interface OpsSnapshot {
  paused: { paused: boolean; by?: string | null; reason?: string | null };
  queue: Record<string, number>;
  agents: { id: string; name: string; role: string }[];
  awaiting: { id: string; agent: string; title: string; reason: string | null }[];
  failed: { id: string; agent: string; title: string; error: string | null }[];
  blocked: { id: string; agent: string; title: string }[];
  costTodayUsd: number;
  dailyBudgetUsd: number;
  runsToday: { agent: string; runs: number; costUsd: number }[];
  integrations: { id: string; name: string; status: string }[];
  limits: Record<string, unknown>;
  financePolicyApproved: boolean;
}

export interface AdminView {
  db: SalesDb;
  catalog: Catalog;
  env: Env;
  rootDir: string;
  csrf: string;
  ops: OpsSnapshot | null;
  /** Custos lançados no ledger financeiro (anúncio, IA, infraestrutura) para o período. */
  extraLedger: () => import('../../finance/src/index.ts').LedgerEntry[];
  /** Ativação das integrações (configs/integrations.json). */
  integrationSettings?: IntegrationSettings;
  /** Variáveis de ambiente: só os NOMES presentes são usados, nunca os valores. */
  processEnv?: NodeJS.ProcessEnv;
  /** Banco de marketing (Etapa 10): criativos, campanhas em rascunho, execuções. */
  marketing?: import('../../marketing/src/store.ts').MarketingStore | null;
}

const NAV: [string, string][] = [
  ['', 'Dashboard'],
  ['produtos', 'Produtos'],
  ['vendas', 'Vendas'],
  ['clientes', 'Clientes'],
  ['marketing', 'Marketing'],
  ['anuncios', 'Central de anúncios'],
  ['emails', 'E-mails'],
  ['atendimento', 'Atendimento'],
  ['entregas', 'Entregas e falhas'],
  ['financeiro', 'Financeiro'],
  ['agentes', 'Agentes'],
  ['integracoes', 'Integrações'],
  ['configuracoes', 'Configurações'],
  ['auditoria', 'Auditoria'],
];

export function shell(
  v: AdminView,
  current: string,
  title: string,
  body: Raw,
  notice: string | null = null,
): string {
  return page(
    `${title} · Command Center`,
    v.env,
    html`<div class="admin-wrap">
      <nav class="side" aria-label="Módulos"><p class="side__brand">Command Center</p><ul>${NAV.map(
        ([href, label]) =>
          html`<li><a href="/admin/${href}"${href === current ? raw(' aria-current="page"') : ''}>${label}</a></li>`,
      )}</ul>
      <form method="post" action="/admin/sair"><input type="hidden" name="csrf" value="${v.csrf}"><button class="link" type="submit">Sair</button></form></nav>
      <main class="content"><h1>${title}</h1>${notice ? html`<p class="msg" role="status">${notice}</p>` : ''}${body}</main></div>`,
    { admin: true },
  );
}

export function table(headers: string[], rows: (string | Raw | null | undefined)[][], empty: string): Raw {
  if (!rows.length) return html`<p class="empty">${empty}</p>`;
  return html`<div class="table-wrap"><table><thead><tr>${headers.map((h) => html`<th scope="col">${h}</th>`)}</tr></thead><tbody>${rows.map(
    (r) => html`<tr>${r.map((c) => html`<td>${c ?? '-'}</td>`)}</tr>`,
  )}</tbody></table></div>`;
}

export const kpi = (label: string, value: string, note = '') =>
  html`<div class="kpi"><p class="kpi__label">${label}</p><p class="kpi__value">${value}</p>${note ? html`<p class="kpi__note">${note}</p>` : ''}</div>`;

function monthRange(now = new Date()) {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const from = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
  return { from, to };
}

/**
 * Fora do teste, o painel não mostra link de entrada nem código de ativação: quem vê o outbox
 * não pode entrar como o cliente (S02). No teste eles aparecem para a avaliação local.
 */
export const maskMailSecrets = (body: string) =>
  body.replace(/([?&]t=)[\w-]+/g, '$1[oculto]').replace(/(código de ativação[^\n]*\n)[^\n]+/gi, '$1[oculto]');

const maskEmail = (e: string) => e.replace(/^(.{2})[^@]*(@.*)$/, '$1***$2');
const n = (db: SalesDb, sql: string, ...a: (string | number)[]) => db.get<{ n: number }>(sql, ...a)?.n ?? 0;

export function dashboard(v: AdminView, notice: string | null): string {
  const { from, to } = monthRange();
  const r = financialReport(v.db, v.env, { from, to, currency: 'BRL', extra: v.extraLedger() });
  const t = r.total;
  const alerts: string[] = [];
  const fails = n(v.db, "SELECT COUNT(*) n FROM failures WHERE status = 'open'");
  if (fails) alerts.push(`${fails} falha(s) de processamento abertas (Entregas e falhas).`);
  const esc1 = n(
    v.db,
    "SELECT COUNT(*) n FROM tickets WHERE escalate = 1 AND status != 'resolved' AND environment = ?",
    v.env,
  );
  if (esc1) alerts.push(`${esc1} atendimento(s) escalado(s) para o Luis.`);
  const cb = n(v.db, "SELECT COUNT(*) n FROM orders WHERE status = 'chargeback' AND environment = ?", v.env);
  if (cb) alerts.push(`${cb} chargeback(s) registrado(s).`);
  const waiting = n(v.db, "SELECT COUNT(*) n FROM deliveries WHERE status = 'waiting_human'");
  if (waiting) alerts.push(`${waiting} entrega(s) esperando uma pessoa.`);
  const prepared = n(
    v.db,
    "SELECT COUNT(*) n FROM email_outbox WHERE status = 'prepared' AND environment = ?",
    v.env,
  );
  const settingsNow = v.integrationSettings ?? DEFAULT_SETTINGS;
  if (prepared)
    alerts.push(
      settingsNow.email.enabled
        ? `${prepared} e-mail(s) preparados aguardando envio (me integrations send-emails).`
        : `${prepared} e-mail(s) preparados e não enviados (envio desligado em configs/integrations.json).`,
    );
  for (const a of integrationAlerts(
    v.db,
    v.env,
    integrationCenter(v.db, v.env, settingsNow, v.processEnv ?? {}),
  ))
    if (a.level === 'erro') alerts.push(`Integração: ${a.message}`);
  if (v.ops?.paused.paused) alerts.push(`Operação pausada por ${v.ops.paused.by}: ${v.ops.paused.reason}.`);
  if (v.ops?.awaiting.length)
    alerts.push(`${v.ops.awaiting.length} decisão(ões) esperando o Luis (Agentes).`);
  const active = v.catalog.products.filter((p) => p.status === 'published').length;
  const approved = n(
    v.db,
    "SELECT COUNT(*) n FROM orders WHERE status IN ('approved','protest','complete') AND provider != 'admin' AND environment = ?",
    v.env,
  );
  const hasData = t.entries > 0;
  return shell(
    v,
    '',
    'Dashboard',
    html`<p class="small">Mês ${from} a ${to}, BRL, ${v.env === 'teste' ? 'ambiente de TESTE (vendas simuladas)' : 'produção'}.</p>
    <div class="kpis">
      ${kpi('Produtos publicados', String(active), `${v.catalog.products.length} no catálogo`)}
      ${kpi('Vendas com acesso ativo', String(approved))}
      ${kpi('Receita bruta', hasData ? money(t.grossRevenue) : 'sem dados')}
      ${kpi('Taxas e reembolsos', hasData ? money(t.platformFees + t.refunds + t.chargebacks + t.taxes) : 'sem dados')}
      ${kpi('Custos variáveis e fixos', hasData || t.variableCosts || t.fixedCosts ? money(t.variableCosts + t.fixedCosts) : 'sem dados')}
      ${kpi('Lucro operacional', hasData ? money(t.operatingProfit) : 'sem dados', 'Antes de imposto se não houver imposto lançado.')}
    </div>
    <h2>Alertas</h2>
    ${alerts.length ? html`<ul class="alerts">${alerts.map((a) => html`<li>${a}</li>`)}</ul>` : html`<p class="empty">Nenhum alerta.</p>`}`,
    notice,
  );
}

export function products(v: AdminView): string {
  const { from, to } = monthRange();
  const r = financialReport(v.db, v.env, { from, to, currency: 'BRL' });
  const blocks = v.catalog.products.map((p) => {
    const brand = v.catalog.brands.find((b) => b.id === p.brandId);
    const content = loadSalesPage(v.rootDir, p.productId);
    const blockers = brand ? publishBlockers(p, brand, content) : ['marca ausente'];
    const prod = r.byProduct.find((b) => b.key === p.productId)?.summary;
    return html`<section class="card"><h2>${p.name} <span class="small">(${p.productId})</span></h2>
      <p>Marca: ${brand?.name ?? '-'} · Status: ${p.status} · Ambiente: ${p.environment} · Modelo: ${p.monetization} · Funil: ${p.funnel}</p>
      <p>Página de vendas: ${content ? html`<a href="/p/${p.productId}/">abrir</a>` : 'não criada'} · Checkout: ${p.checkout.liveUrl ? 'link real configurado' : 'teste (simulado localmente)'} · Entrega: ${p.delivery.kind}</p>
      ${table(
        ['Oferta', 'Tipo', 'Preço', 'Taxa estimada', 'Contribuição', 'Margem', 'Status', 'Resultados'],
        p.offers.map((o) => {
          const e = offerEconomics(o);
          return [
            o.name,
            o.kind,
            money(o.prices.BRL),
            e ? money(e.feeCents) : '-',
            e ? money(e.contributionCents) : '-',
            e ? `${(e.marginBps / 100).toFixed(1)}%` : '-',
            o.status,
            o.results ?? 'sem dados',
          ];
        }),
        'Sem ofertas.',
      )}
      <p class="small">Taxa estimada: 9,9% + R$ 2,49 (Hotmart, premissa de 2026-12-13); contribuição antes de imposto e anúncio.</p>
      <p>Rentabilidade no mês: ${prod ? `receita líquida ${money(prod.netRevenue)}, margem de contribuição ${money(prod.contributionMargin)}` : 'sem dados'}</p>
      <h3>Para publicar</h3>${blockers.length ? html`<ul class="blockers">${blockers.map((b) => html`<li>${b}</li>`)}</ul>` : html`<p>Sem bloqueios técnicos. A publicação ainda exige aprovação do Luis.</p>`}
    </section>`;
  });
  return shell(
    v,
    'produtos',
    'Produtos',
    html`${blocks}<p class="small">Cadastro: <code>products/&lt;slug&gt;/commerce.json</code> e <code>sales/page.json</code>; validação com <code>npm run me -- sales check</code>.</p>`,
  );
}

export function sales(v: AdminView): string {
  const orders = v.db.all<Record<string, string | number | null>>(
    'SELECT o.*, c.email FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.environment = ? ORDER BY o.created_at DESC LIMIT 200',
    v.env,
  );
  const events = v.db.all<Record<string, string>>(
    'SELECT * FROM sales_events WHERE environment = ? ORDER BY received_at DESC LIMIT 100',
    v.env,
  );
  return shell(
    v,
    'vendas',
    'Vendas',
    html`<h2>Pedidos</h2>${table(
      ['Data', 'Produto', 'Oferta', 'Status', 'Valor', 'Taxa', 'Pagamento', 'Origem (src/sck)', 'Liberação'],
      orders.map((o) => [
        fmtDate(o.created_at as string),
        String(o.product_id),
        String(o.offer_id),
        html`<span class="st st--${String(o.status)}">${String(o.status)}</span>`,
        money(o.gross_cents as number, String(o.currency)),
        money(o.fee_cents as number | null, String(o.currency)),
        String(o.payment_method ?? '-'),
        `${o.origin_src ?? '-'} / ${o.origin_sck ?? '-'}`,
        String(o.approval_source),
      ]),
      'Nenhum pedido registrado neste ambiente.',
    )}
    <h2>Eventos de pagamento recebidos</h2>${table(
      ['Recebido', 'Evento', 'Status', 'Pedido', 'Resultado'],
      events.map((e) => [fmtDate(e.received_at), e.kind, e.status ?? '-', e.order_id, e.outcome]),
      'Nenhum evento recebido.',
    )}
    <p class="small">Origem por UTM indica de onde a pessoa veio; não prova que o anúncio causou a venda.</p>`,
  );
}

export function customers(v: AdminView, selected: string | null, notice: string | null): string {
  if (selected) {
    const c = v.db.get<{ id: string; email: string; created_at: string }>(
      'SELECT id, email, created_at FROM customers WHERE id = ?',
      selected,
    );
    if (!c) return shell(v, 'clientes', 'Cliente', html`<p class="empty">Cliente não encontrado.</p>`);
    const orders = v.db.all<Record<string, string | number | null>>(
      'SELECT o.created_at, o.product_id, o.status, o.gross_cents, o.currency, e.status AS access FROM orders o LEFT JOIN entitlements e ON e.order_id = o.id WHERE o.customer_id = ? ORDER BY o.created_at',
      c.id,
    );
    const tickets = v.db.all<Record<string, string>>(
      'SELECT id, subject, category, status, created_at FROM tickets WHERE customer_id = ? ORDER BY created_at DESC',
      c.id,
    );
    return shell(
      v,
      'clientes',
      'Cliente',
      html`<p><a href="/admin/clientes">← Clientes</a></p><p>${c.email} · desde ${fmtDate(c.created_at)}</p>
      <h2>Compras e acesso</h2>${table(
        ['Data', 'Produto', 'Pagamento', 'Valor', 'Acesso'],
        orders.map((o) => [
          fmtDate(String(o.created_at)),
          String(o.product_id),
          String(o.status),
          money(o.gross_cents as number, String(o.currency)),
          String(o.access ?? '-'),
        ]),
        'Sem compras.',
      )}
      <h2>Atendimento</h2>${table(
        ['Data', 'Assunto', 'Categoria', 'Status'],
        tickets.map((t) => [
          fmtDate(t.created_at),
          html`<a href="/admin/atendimento?t=${t.id}">${t.subject}</a>`,
          t.category,
          t.status,
        ]),
        'Sem solicitações.',
      )}`,
      notice,
    );
  }
  const list = v.db.all<{ id: string; email: string; created_at: string; orders: number; active: number }>(
    `SELECT c.id, c.email, c.created_at, COUNT(DISTINCT o.id) AS orders, COUNT(DISTINCT CASE WHEN e.status = 'active' THEN e.id END) AS active
     FROM customers c LEFT JOIN orders o ON o.customer_id = c.id LEFT JOIN entitlements e ON e.customer_id = c.id
     WHERE c.environment = ? GROUP BY c.id ORDER BY c.created_at DESC LIMIT 300`,
    v.env,
  );
  return shell(
    v,
    'clientes',
    'Clientes',
    html`${table(
      ['Cliente', 'Desde', 'Pedidos', 'Acessos ativos'],
      list.map((c) => [
        html`<a href="/admin/clientes?c=${c.id}">${maskEmail(c.email)}</a>`,
        fmtDate(c.created_at),
        String(c.orders),
        String(c.active),
      ]),
      'Nenhum cliente neste ambiente.',
    )}
    <h2>Liberar acesso por autorização administrativa</h2>
    <p class="small">Para cortesia ou compra fora da plataforma. Fica registrado na auditoria com o motivo. Não gera receita.</p>
    <form method="post" action="/admin/clientes/liberar" class="inline-form">
      <input type="hidden" name="csrf" value="${v.csrf}">
      <label for="ge">E-mail</label><input id="ge" name="email" type="email" required>
      <label for="gp">Produto</label><select id="gp" name="product">${v.catalog.products.map((p) => html`<option value="${p.productId}">${p.name}</option>`)}</select>
      <label for="gr">Motivo (10+ caracteres)</label><input id="gr" name="reason" required minlength="10" maxlength="200">
      <button type="submit">Liberar acesso</button>
    </form>`,
    notice,
  );
}

export function marketing(v: AdminView): string {
  const { from, to } = monthRange();
  const r = financialReport(v.db, v.env, { from, to, currency: 'BRL' });
  const carts = v.db.all<{ product_id: string; status: string; n: number }>(
    'SELECT product_id, status, COUNT(*) n FROM carts WHERE environment = ? GROUP BY product_id, status',
    v.env,
  );
  return shell(
    v,
    'marketing',
    'Marketing',
    html`<h2>Funil por produto</h2>${table(
      [
        'Produto',
        'Visitas',
        'Cliques',
        'Inícios de checkout',
        'Compras',
        'Reembolsos',
        'Abandonos',
        'Clique/visita',
        'Compra/checkout',
      ],
      v.catalog.products.map((p) => {
        const f = funnelCounts(v.db, v.env, p.productId);
        return [
          p.name,
          String(f.views),
          String(f.clicks),
          String(f.checkouts),
          String(f.purchases),
          String(f.refunds),
          String(f.abandoned),
          f.clickRate === null ? '-' : `${f.clickRate}%`,
          f.purchaseRate === null ? '-' : `${f.purchaseRate}%`,
        ];
      }),
      'Sem produtos.',
    )}
    <p class="small">Contagem primária, sem cookie e sem dado pessoal. Taxas com pouco volume são indício, não prova.</p>
    <h2>Campanhas (por UTM)</h2>${table(
      ['Campanha', 'Receita bruta', 'Reembolsos', 'Receita líquida'],
      r.byCampaign.map((b) => [
        b.key,
        money(b.summary.grossRevenue),
        money(b.summary.refunds),
        money(b.summary.netRevenue),
      ]),
      'Sem vendas com campanha no mês.',
    )}
    <h2>Recuperação de carrinho</h2>${table(
      ['Produto', 'Situação', 'Quantidade'],
      carts.map((c) => [c.product_id, c.status, String(c.n)]),
      'Nenhum abandono registrado.',
    )}
    <h2>Biblioteca de funis</h2>${table(
      ['Funil', 'Quando usar', 'Quando não usar'],
      FUNNELS.map((f) => [f.name, f.whenToUse, f.whenNotToUse]),
      '',
    )}
    <p class="small">Criativos, experimentos e campanhas pagas ficam no cofre e no estúdio de criativos; anúncios só com orçamento aprovado (Etapa 09+).</p>`,
  );
}

export function emails(v: AdminView, selected: string | null): string {
  if (selected) {
    const m = v.db.get<{
      subject: string;
      body: string;
      status: string;
      template: string;
      created_at: string;
    }>('SELECT subject, body, status, template, created_at FROM email_outbox WHERE id = ?', selected);
    if (!m) return shell(v, 'emails', 'E-mail', html`<p class="empty">Não encontrado.</p>`);
    return shell(
      v,
      'emails',
      'E-mail preparado',
      html`<p><a href="/admin/emails">← Outbox</a></p><p>${m.template} · ${m.status} · ${fmtDate(m.created_at)}</p><h2>${m.subject}</h2><pre class="mail">${v.env === 'teste' ? m.body : maskMailSecrets(m.body)}</pre>`,
    );
  }
  const list = v.db.all<{
    id: string;
    template: string;
    subject: string;
    status: string;
    created_at: string;
  }>(
    'SELECT id, template, subject, status, created_at FROM email_outbox WHERE environment = ? ORDER BY created_at DESC LIMIT 300',
    v.env,
  );
  return shell(
    v,
    'emails',
    'E-mails',
    html`<p>Envio <strong>desligado</strong> nesta etapa: as mensagens ficam preparadas aqui. Marketing sem consentimento fica bloqueado.</p>${table(
      ['Data', 'Modelo', 'Assunto', 'Status'],
      list.map((m) => [
        fmtDate(m.created_at),
        m.template,
        html`<a href="/admin/emails?m=${m.id}">${m.subject}</a>`,
        m.status,
      ]),
      'Nenhuma mensagem preparada.',
    )}`,
  );
}

export function support(v: AdminView, selected: string | null, notice: string | null): string {
  if (selected) {
    const ctx = ticketContext(v.db, selected);
    const t = ctx.ticket;
    return shell(
      v,
      'atendimento',
      'Atendimento',
      html`<p><a href="/admin/atendimento">← Tickets</a></p>
      <h2>${t.subject}</h2><p>${t.category} · ${t.status}${t.escalate ? ' · ESCALADO para o Luis' : ''}</p><pre class="mail">${t.body}</pre>
      <h3>Compras deste cliente</h3>${table(
        ['Produto', 'Pagamento', 'Acesso', 'Data'],
        ctx.purchases.map((p) => [p.product_id, p.status, p.access ?? '-', fmtDate(p.created_at)]),
        'Sem compras (pré-venda).',
      )}
      <h3>Sugestão da base de conhecimento</h3>${t.suggestion ? html`<p class="suggest">${t.suggestion}</p><p class="small">Revise antes de responder: a sugestão pode não se aplicar.</p>` : html`<p class="empty">Sem sugestão.</p>`}
      <h3>Histórico</h3>${table(
        ['Data', 'Autor', 'Nota'],
        ctx.notes.map((x) => [fmtDate(x.at), x.author, x.body]),
        'Sem notas.',
      )}
      <form method="post" action="/admin/atendimento/nota" class="inline-form">
        <input type="hidden" name="csrf" value="${v.csrf}"><input type="hidden" name="ticket" value="${t.id}">
        <label for="nb">Nota interna</label><textarea id="nb" name="body" required rows="3"></textarea>
        <label for="ns">Status</label><select id="ns" name="status"><option value="open">aberto</option><option value="waiting">aguardando cliente</option><option value="resolved">resolvido</option></select>
        <button type="submit">Registrar</button>
      </form>`,
      notice,
    );
  }
  const list = v.db.all<{
    id: string;
    subject: string;
    category: string;
    status: string;
    escalate: number;
    created_at: string;
    product_id: string | null;
  }>(
    'SELECT id, subject, category, status, escalate, created_at, product_id FROM tickets WHERE environment = ? ORDER BY escalate DESC, created_at DESC LIMIT 300',
    v.env,
  );
  return shell(
    v,
    'atendimento',
    'Atendimento',
    html`${table(
      ['Data', 'Assunto', 'Produto', 'Categoria', 'Status', 'Escalado'],
      list.map((t) => [
        fmtDate(t.created_at),
        html`<a href="/admin/atendimento?t=${t.id}">${t.subject}</a>`,
        t.product_id ?? '-',
        t.category,
        t.status,
        t.escalate ? 'sim' : 'não',
      ]),
      'Nenhum ticket.',
    )}
    <p class="small">O Customer Success consulta o contexto com <code>npm run me -- sales support context &lt;ticket&gt;</code>: compras e acesso do cliente, sem dados de pagamento.</p>`,
    notice,
  );
}

export function deliveriesPage(v: AdminView, notice: string | null): string {
  const d = v.db.all<Record<string, string | number | null>>(
    'SELECT d.created_at, d.product_id, d.kind, d.status, d.attempts, d.last_error FROM deliveries d JOIN orders o ON o.id = d.order_id WHERE o.environment = ? ORDER BY d.created_at DESC LIMIT 200',
    v.env,
  );
  const f = v.db.all<Record<string, string | number>>(
    "SELECT id, kind, ref, error, attempts, status, updated_at FROM failures ORDER BY status = 'open' DESC, updated_at DESC LIMIT 200",
  );
  return shell(
    v,
    'entregas',
    'Entregas e falhas',
    html`<form method="post" action="/admin/falhas/reprocessar"><input type="hidden" name="csrf" value="${v.csrf}"><button type="submit">Reprocessar falhas e entregas pendentes</button></form>
    <h2>Falhas</h2>${table(
      ['Atualizada', 'Tipo', 'Erro', 'Tentativas', 'Status'],
      f.map((x) => [
        fmtDate(String(x.updated_at)),
        String(x.kind),
        String(x.error),
        String(x.attempts),
        String(x.status),
      ]),
      'Nenhuma falha registrada.',
    )}
    <h2>Entregas</h2>${table(
      ['Data', 'Produto', 'Formato', 'Status', 'Tentativas', 'Último erro'],
      d.map((x) => [
        fmtDate(String(x.created_at)),
        String(x.product_id),
        String(x.kind),
        String(x.status),
        String(x.attempts),
        String(x.last_error ?? '-'),
      ]),
      'Nenhuma entrega.',
    )}`,
    notice,
  );
}

export function finance(v: AdminView, q: URLSearchParams): string {
  const def = monthRange();
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const from = DATE.test(q.get('de') ?? '') ? (q.get('de') as string) : def.from;
  const to = DATE.test(q.get('ate') ?? '') ? (q.get('ate') as string) : def.to;
  const [start, end] = [from, to].sort() as [string, string];
  const cur = q.get('moeda');
  const currency = cur === 'USD' || cur === 'EUR' ? cur : 'BRL';
  const fmt = (value: number) => money(value, currency);
  const r = financialReport(v.db, v.env, {
    from: start,
    to: end,
    currency,
    brands: new Map(v.catalog.products.map((p) => [p.productId, p.brandId])),
    extra: v.extraLedger(),
  });
  const t = r.total;
  const rows: [string, number][] = [
    ['Receita bruta', t.grossRevenue],
    ['(-) Taxas de pagamento', t.platformFees],
    ['(-) Impostos e provisões', t.taxes],
    ['(-) Reembolsos', t.refunds],
    ['(-) Chargebacks', t.chargebacks],
    ['= Receita líquida', t.netRevenue],
    ['(-) Publicidade', t.adSpend],
    ['(-) IA', t.aiCosts],
    ['(-) Suporte', t.supportCosts],
    ['(-) Custos variáveis (total)', t.variableCosts],
    ['= Margem de contribuição', t.contributionMargin],
    ['(-) Custos fixos (infraestrutura e outros)', t.fixedCosts],
    ['= Lucro operacional', t.operatingProfit],
    ['Entradas de caixa liquidadas', t.cashIn],
    ['Saídas de caixa liquidadas', t.cashOut],
    ['Fluxo líquido de caixa', t.netCashFlow],
  ];
  return shell(
    v,
    'financeiro',
    'Financeiro',
    html`<form method="get" action="/admin/financeiro" class="inline-form"><label for="de">De</label><input id="de" name="de" type="date" value="${from}"><label for="ate">Até</label><input id="ate" name="ate" type="date" value="${to}"><label for="moeda">Moeda</label><select id="moeda" name="moeda"><option>${currency}</option>${['BRL', 'USD', 'EUR'].filter((x) => x !== currency).map((x) => html`<option>${x}</option>`)}</select><button type="submit">Ver período</button></form>
    ${
      t.entries || t.cashIn || t.cashOut
        ? table(
            ['Linha', currency],
            rows.map(([a, b]) => [a, fmt(b)]),
            '',
          )
        : html`<p class="empty">Sem lançamentos no período${v.env === 'teste' ? ' (ambiente de teste)' : ''}.</p>`
    }
    <p class="small">Faturamento não é lucro. Imposto só aparece quando lançado (regime tributário: decisão pendente do Luis com contador).</p>
    <p>Ticket médio ${r.ticketCents === null ? 'indisponível' : fmt(r.ticketCents)} · Custo variável por venda ${r.variablePerOrderCents === null ? 'indisponível' : fmt(r.variablePerOrderCents)} · Margem de contribuição ${t.contributionMarginBps === null ? 'indisponível' : `${(t.contributionMarginBps / 100).toFixed(2)}%`}</p>
    ${r.alerts.map((alert) => html`<p>${alert}</p>`)}
    <h2>Saldo a receber</h2><p>Posição atual em ${currency}, independente do período selecionado.</p>${table(
      ['Situação', 'Pedidos', 'Líquido estimado', 'Observação'],
      [
        [
          'Em garantia',
          String(r.receivables.inWarranty.orders),
          fmt(r.receivables.inWarranty.netCents),
          r.receivables.inWarranty.note,
        ],
        [
          'Garantia encerrada',
          String(r.receivables.warrantyEnded.orders),
          fmt(r.receivables.warrantyEnded.netCents),
          r.receivables.warrantyEnded.note,
        ],
      ],
      '',
    )}
    <p class="small">Saldo disponível para saque: só com o extrato da plataforma (conciliação, Etapa 09). Saldo a receber não é dinheiro disponível.</p>
    <p>Os grupos mostram apenas valores com atribuição registrada. Custos gerais entram no consolidado.</p>
    ${Object.entries({
      'Por produto': r.byProduct.sort((a, b) => b.summary.operatingProfit - a.summary.operatingProfit),
      'Por marca': r.byBrand,
      'Por oferta': r.byOffer,
      'Por campanha': r.byCampaign,
      'Por canal': r.byChannel,
      'Por criativo': r.byCreative,
      'Por país': r.byCountry,
      'Evolução por competência': r.byDay,
    }).map(
      ([name, items]) =>
        html`<h2>${name}</h2>${table(
          ['Grupo', 'Bruta', 'Anúncios', 'Contribuição', 'Resultado atribuído'],
          items.map(({ key, summary: x }) => [
            key,
            fmt(x.grossRevenue),
            fmt(x.adSpend),
            fmt(x.contributionMargin),
            fmt(x.operatingProfit),
          ]),
          'Sem dados atribuídos neste período.',
        )}`,
    )}
    <details><summary>Projeções hipotéticas da Calda em BRL</summary><p>Preço de R$ 49 em simulação. Meta de contribuição de 20% antes dos fixos. Nenhum gasto autorizado.</p>
    ${table(
      [
        'Cenário',
        'Vendas',
        'Lucro operacional',
        'Giro estimado',
        'CAC alvo máximo',
        'ROAS de equilíbrio unitário',
      ],
      caldaScenarios().map((x) => [
        x.name,
        String(x.sales),
        money(x.operatingProfitCents),
        money(x.workingCapitalCents),
        money(x.maxCacCents),
        String(x.breakEvenRoas),
      ]),
      '',
    )}</details>`,
  );
}

export function agents(v: AdminView): string {
  const o = v.ops;
  if (!o)
    return shell(
      v,
      'agentes',
      'Agentes',
      html`<p class="empty">Estado da operação indisponível (servidor iniciado sem a fila).</p>`,
    );
  return shell(
    v,
    'agentes',
    'Agentes',
    html`<p>Operação: ${o.paused.paused ? `PAUSADA por ${o.paused.by} (${o.paused.reason})` : 'ativa'} · Custo de IA hoje: US$ ${o.costTodayUsd.toFixed(2)} de US$ ${o.dailyBudgetUsd}</p>
    <p>Fila: ${
      Object.entries(o.queue)
        .filter(([, x]) => x > 0)
        .map(([k, x]) => `${k} ${x}`)
        .join(' · ') || 'vazia'
    }</p>
    <h2>Decisões do Luis</h2>${table(
      ['Tarefa', 'Agente', 'Título', 'Motivo'],
      o.awaiting.map((t) => [t.id, t.agent, t.title, t.reason ?? '-']),
      'Nenhuma decisão pendente.',
    )}
    <p class="small">Aprovar ou recusar: <code>npm run me -- approvals approve|reject &lt;id&gt; --by luis</code> (canal humano). Executar agentes: OpenBot ou <code>npm run me -- run</code>.</p>
    <h2>Falhas</h2>${table(
      ['Tarefa', 'Agente', 'Título', 'Erro'],
      o.failed.map((t) => [t.id, t.agent, t.title, (t.error ?? '').slice(0, 160)]),
      'Nenhuma falha.',
    )}
    <h2>Bloqueadas</h2>${table(
      ['Tarefa', 'Agente', 'Título'],
      o.blocked.map((t) => [t.id, t.agent, t.title]),
      'Nenhuma.',
    )}
    <h2>Execuções hoje</h2>${table(
      ['Agente', 'Execuções', 'Custo (US$)'],
      o.runsToday.map((u) => [u.agent, String(u.runs), u.costUsd.toFixed(4)]),
      'Nenhuma execução hoje.',
    )}
    <h2>Equipe</h2>${table(
      ['Agente', 'Nome', 'Função'],
      o.agents.map((a) => [a.id, a.name, a.role]),
      '',
    )}`,
  );
}

export function settings(v: AdminView): string {
  const o = v.ops;
  return shell(
    v,
    'configuracoes',
    'Configurações',
    html`<h2>Integrações</h2>${
      o
        ? table(
            ['Integração', 'Status'],
            o.integrations.map((i) => [i.name, i.status]),
            '',
          )
        : html`<p class="empty">Indisponível.</p>`
    }
    <p class="small">Situação ao vivo, testes e reconexão em <a href="/admin/integracoes">Integrações</a>. Esta tabela é o registro com evidência (status histórico).</p>
    <h2>Limites de execução</h2>${o ? html`<pre class="mail">${JSON.stringify(o.limits, null, 2)}</pre>` : ''}
    <h2>Orçamentos</h2><p>Política financeira: ${o?.financePolicyApproved ? 'aprovada pelo Luis' : 'não aprovada: nenhum gasto de negócio autorizado'}.</p>
    <h2>Segurança</h2><ul>
      <li>Servidor só em 127.0.0.1 nesta etapa; sessão de administrador de 8 horas; cookies HttpOnly e SameSite=Strict.</li>
      <li>Webhook autenticado por token (X-HOTMART-HOTTOK), idempotente; corpo inválido vira falha para reprocessar.</li>
      <li>Limite de requisições em login, webhook, tracking e suporte.</li>
      <li>Permissões e aprovações: canal humano da CLI (<code>approvals</code>, <code>ops pause</code>); nada é aprovado por esta tela.</li>
    </ul>`,
  );
}

const CATEGORY_LABEL: Record<string, string> = {
  vendas: 'Vendas e pagamentos',
  infraestrutura: 'Infraestrutura',
  comunicacao: 'Comunicação e relacionamento',
  rastreamento: 'Rastreamento e análise',
  anuncios: 'Anúncios (somente leitura)',
  ia_automacao: 'IA e automação',
};
const NEED_LABEL: Record<string, string> = {
  obrigatoria: 'obrigatória',
  opcional: 'opcional',
  futura: 'etapa futura',
};
const badgeClass = (st: string) =>
  ['connected', 'validated_test', 'validated_production'].includes(st)
    ? 'badge badge--ok'
    : ['auth_expired', 'connection_error'].includes(st)
      ? 'badge badge--off'
      : st === 'available_for_test'
        ? 'badge badge--warn'
        : 'badge badge--neutral';

export function integrations(v: AdminView, notice: string | null): string {
  const settings = v.integrationSettings ?? DEFAULT_SETTINGS;
  const rows = integrationCenter(v.db, v.env, settings, v.processEnv ?? {});
  const alerts = integrationAlerts(v.db, v.env, rows);
  const q = queueSummary(v.db, v.env);
  const count = (pred: (s: string) => boolean) => rows.filter((r) => pred(r.view.status)).length;
  const ok = count((s) => ['connected', 'validated_test', 'validated_production'].includes(s));
  const cats = [...new Set(rows.map((r) => r.info.category))];
  const card = (r: (typeof rows)[number]) => {
    const i = r.info;
    const last = r.view.lastCheck;
    const testable = i.probe === 'api' || i.probe === 'local';
    const reconnect = r.view.status === 'auth_expired' || r.view.status === 'connection_error';
    const envList = [...i.envVars, ...(i.optionalEnv ?? [])];
    return html`<section class="card integ" aria-labelledby="int-${i.id}">
      <h3 id="int-${i.id}">${i.name}</h3>
      <p><span class="${badgeClass(r.view.status)}">${r.view.label}</span>${r.view.stale ? html` <span class="badge badge--warn">teste com mais de 7 dias</span>` : ''}</p>
      <dl>
        <dt>Finalidade</dt><dd>${i.purpose}</dd>
        <dt>Necessidade</dt><dd>${NEED_LABEL[i.need]}</dd>
        <dt>Autenticação</dt><dd>${r.view.auth}</dd>
        <dt>Última sincronização</dt><dd>${r.lastSync ? fmtDate(r.lastSync) : 'nunca'}</dd>
        <dt>Último teste</dt><dd>${last ? html`${fmtDate(last.at)}: ${last.ok ? 'passou' : 'falhou'} (${last.detail})` : 'nenhum'}</dd>
        <dt>Uso em fluxo real</dt><dd>${r.enabled === null ? 'não se aplica' : r.enabled ? 'ativado pelo Luis' : 'desligado (configs/integrations.json)'}</dd>
        <dt>Configuração necessária</dt><dd>${
          envList.length
            ? html`<ul>${envList.map(
                (e) =>
                  html`<li><code>${e}</code>: ${r.present.includes(e) ? 'definida' : i.envVars.includes(e) ? 'ausente' : 'ausente (opcional)'}</li>`,
              )}</ul>`
            : 'nenhuma variável'
        }</dd>
        <dt>Permissões necessárias</dt><dd>${i.permissions.length ? i.permissions.join('; ') : '-'}</dd>
        <dt>Dependências</dt><dd>${i.dependencies.length ? i.dependencies.join('; ') : '-'}</dd>
        <dt>Erros identificados</dt><dd>${last && !last.ok ? last.detail : r.view.missing.length ? `faltam ${r.view.missing.join(', ')}` : 'nenhum'}</dd>
        <dt>Como testar</dt><dd>${i.test}</dd>
        <dt>Reconexão</dt><dd>${i.reconnect}</dd>
      </dl>
      ${
        testable && !r.view.missing.length
          ? html`<form method="post" action="/admin/integracoes/testar" class="inline-form"><input type="hidden" name="csrf" value="${v.csrf}"><input type="hidden" name="id" value="${i.id}"><button type="submit">${reconnect ? 'Reconectar e testar' : 'Testar conexão'}</button></form>`
          : html`<p class="small">${i.probe === 'webhook' ? 'Teste pelo painel da Hotmart (evento de teste).' : i.probe === 'none' ? 'Sem adaptador nesta etapa.' : 'Defina as variáveis no .env e reinicie o servidor para testar.'}</p>`
      }
    </section>`;
  };
  return shell(
    v,
    'integracoes',
    'Integrações',
    html`<p>Nada aparece como conectado sem teste real registrado. Credenciais ficam só no <code>.env</code> do servidor; esta tela mostra apenas os nomes das variáveis. Ativar uma integração em fluxo real é decisão do Luis (<code>configs/integrations.json</code>).</p>
    <div class="kpis">
      ${kpi('Com teste positivo', String(ok), `de ${rows.length} integrações`)}
      ${kpi('Disponíveis para teste', String(count((s) => s === 'available_for_test')))}
      ${kpi('Com erro', String(count((s) => s === 'auth_expired' || s === 'connection_error')))}
      ${kpi('Sem configuração', String(count((s) => s === 'not_connected' || s === 'config_pending')))}
    </div>
    <h2>Alertas</h2>
    ${alerts.length ? html`<ul class="alerts">${alerts.map((a) => html`<li>[${a.level}] ${a.message}</li>`)}</ul>` : html`<p class="empty">Nenhum alerta.</p>`}
    <h2>Filas</h2>
    ${table(
      ['Fila', 'Situação', 'Quantidade'],
      [
        ['E-mails', 'preparados (outbox)', String(q.prepared)],
        ...q.emails.map((e) => ['E-mails', e.status, String(e.n)]),
        ...q.conversions.map((c) => [`Conversões (${c.integration})`, c.status, String(c.n)]),
      ],
      '',
    )}
    ${cats.map((c) => html`<h2>${CATEGORY_LABEL[c] ?? c}</h2>${rows.filter((r) => r.info.category === c).map(card)}`)}
    <h2>Histórico de testes</h2>
    ${table(
      ['Data', 'Integração', 'Resultado', 'Detalhe', 'Quem'],
      checkHistory(v.db, v.env).map((h) => [
        fmtDate(h.at),
        h.integration,
        h.ok ? 'passou' : 'falhou',
        h.detail,
        h.actor,
      ]),
      'Nenhum teste registrado ainda.',
    )}`,
    notice,
  );
}

export function audit(v: AdminView): string {
  const list = v.db.all<{
    at: string;
    actor: string;
    action: string;
    ref: string | null;
    detail: string | null;
  }>('SELECT at, actor, action, ref, detail FROM audit_log ORDER BY id DESC LIMIT 300');
  return shell(
    v,
    'auditoria',
    'Auditoria',
    table(
      ['Data', 'Quem', 'Ação', 'Referência', 'Detalhe'],
      list.map((a) => [fmtDate(a.at), a.actor, a.action, a.ref ?? '-', a.detail ?? '']),
      'Nenhum registro.',
    ),
  );
}

export function adminLogin(env: Env, msg: string | null): string {
  return page(
    'Command Center',
    env,
    html`<main class="narrow"><h1>Command Center</h1>${msg ? html`<p class="msg msg--err" role="alert">${msg}</p>` : ''}
    <form method="post" action="/admin/entrar"><label for="tk">Token de administrador</label><input id="tk" name="token" type="password" autocomplete="current-password" required><button type="submit">Entrar</button></form>
    <p class="small">Gere ou troque o token com <code>npm run me -- sales admin-token</code>.</p></main>`,
    { admin: true },
  );
}
