import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeIntel,
  type CreativeRow,
  type CreativeScore,
  loadIntel,
  loadMarketingConfig,
  loadProductBrief,
  type MarketingStore,
  opportunities,
  researchLinks,
  STEPS,
  scoreCreative,
  scoreInput,
} from '../../marketing/src/index.ts';
import { ValidationError } from '../../shared/src/index.ts';
import type { AdminView } from './admin.ts';
import { kpi, shell, table } from './admin.ts';
import { fmtDate, html, money, type Raw, raw } from './html.ts';

/**
 * Central de anúncios (Etapa 10) no Command Center: visão geral, biblioteca de criativos,
 * inteligência competitiva, campanhas em rascunho e monitoramento dos agentes. Lê só o banco
 * de marketing (data/marketing.sqlite) e os arquivos do produto; todo dado mostra a origem.
 * Nada aqui publica anúncio nem gasta: "aprovar" libera o criativo para a campanha em rascunho.
 */

const TABS: [string, string][] = [
  ['visao', 'Visão geral'],
  ['biblioteca', 'Biblioteca de criativos'],
  ['inteligencia', 'Inteligência competitiva'],
  ['campanhas', 'Campanhas'],
  ['agentes', 'Agentes e execuções'],
];

const STATUS_LABEL: Record<string, string> = {
  rascunho: 'rascunho',
  em_avaliacao: 'acima da nota mínima (aguarda o Luis)',
  corrigir: 'corrigir',
  reprovado: 'reprovado',
  aprovado: 'aprovado para rascunho',
  arquivado: 'arquivado',
};

const badge = (status: string) => {
  const cls =
    status === 'aprovado' || status === 'em_avaliacao'
      ? 'badge--ok'
      : status === 'reprovado'
        ? 'badge--off'
        : status === 'corrigir'
          ? 'badge--warn'
          : 'badge--neutral';
  return html`<span class="badge ${cls}">${STATUS_LABEL[status] ?? status}</span>`;
};

/** Arquivos de um criativo, na ordem: principal, lâminas, legendas, quadros, roteiro. */
export function creativeFiles(c: CreativeRow): string[] {
  const m = JSON.parse(c.meta) as { files?: string[]; srt?: string; frames?: string[]; script?: string };
  const all = [c.file, ...(m.files ?? []), m.srt, ...(m.frames ?? []), m.script].filter(
    (x): x is string => typeof x === 'string' && x.length > 0,
  );
  return [...new Set(all)];
}

/**
 * Caminho de um arquivo do criativo, só se ficar dentro de products/<produto>/marketing.
 * O cliente nunca informa caminho: só o id do criativo e o índice do arquivo.
 */
export function creativeFilePath(rootDir: string, c: CreativeRow, index: number): string | null {
  const rel = creativeFiles(c)[index];
  if (!rel) return null;
  const base = path.resolve(rootDir, 'products', c.product, 'marketing');
  const abs = path.resolve(rootDir, rel);
  if (!abs.startsWith(base + path.sep)) return null;
  return fs.existsSync(abs) ? abs : null;
}

export const ASSET_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.md': 'text/plain; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
};

const fileUrl = (id: string, i: number, download = false) =>
  `/admin/anuncios/arquivo?id=${encodeURIComponent(id)}&i=${i}${download ? '&download=1' : ''}`;

function products(store: MarketingStore, v: AdminView): string[] {
  const fromStore = store
    .all<{ product: string }>('SELECT DISTINCT product FROM creatives ORDER BY product')
    .map((r) => r.product);
  const fromCatalog = v.catalog.products.map((p) => p.productId);
  return [...new Set([...fromStore, ...fromCatalog])].filter((p) =>
    fs.existsSync(path.join(v.rootDir, 'products', p, 'marketing')),
  );
}

function preview(c: CreativeRow): Raw {
  const files = creativeFiles(c);
  const first = files[0];
  if (!first) return html`<p class="small">Sem arquivo.</p>`;
  if (first.endsWith('.png'))
    return html`<a href="${fileUrl(c.id, 0)}"><img class="ad-thumb" src="${fileUrl(c.id, 0)}" alt="${c.title}" loading="lazy"></a>`;
  if (first.endsWith('.mp4')) {
    const poster = files.findIndex((x) => x.endsWith('.png'));
    return poster >= 0
      ? html`<video class="ad-thumb" controls preload="metadata" poster="${fileUrl(c.id, poster)}" src="${fileUrl(c.id, 0)}"></video>`
      : html`<video class="ad-thumb" controls preload="metadata" src="${fileUrl(c.id, 0)}"></video>`;
  }
  return html`<p class="small">Roteiro (texto abaixo)</p>`;
}

function scoreBlock(c: CreativeRow): Raw {
  if (c.score === null) return html`<p class="small">Sem avaliação.</p>`;
  const s = JSON.parse(c.score_json ?? '{}') as CreativeScore;
  return html`<details><summary>Nota ${c.score}/100: ${s.verdict}</summary>
    ${table(
      ['Critério', 'Peso', 'Nota', 'Por quê'],
      s.criteria.map((k) => [k.label, String(k.weight), String(k.score), k.reason]),
      '',
    )}
    ${s.violations.length ? html`<p><strong>Violações:</strong></p><ul>${s.violations.map((x) => html`<li>${x}</li>`)}</ul>` : ''}
    <p class="small">${s.note}</p></details>`;
}

function actions(v: AdminView, c: CreativeRow, back: string): Raw {
  const form = (acao: string, label: string) =>
    html`<form method="post" action="/admin/anuncios/acao" class="inline-form"><input type="hidden" name="csrf" value="${v.csrf}"><input type="hidden" name="id" value="${c.id}"><input type="hidden" name="acao" value="${acao}"><input type="hidden" name="voltar" value="${back}"><label class="sr-only" for="n-${acao}-${c.id}">Motivo</label><input id="n-${acao}-${c.id}" name="nota" required maxlength="300" placeholder="motivo"><button type="submit">${label}</button></form>`;
  const editable = c.kind === 'copy' || c.kind === 'ugc_script';
  return html`<div class="ad-actions">
    ${c.status !== 'aprovado' && c.status !== 'reprovado' && c.score !== null ? form('aprovar', 'Aprovar para rascunho') : ''}
    ${c.status !== 'arquivado' ? form('arquivar', 'Arquivar') : ''}
    ${form('regenerar', 'Pedir nova versão')}
    ${
      editable
        ? html`<details><summary>Editar texto</summary><form method="post" action="/admin/anuncios/editar"><input type="hidden" name="csrf" value="${v.csrf}"><input type="hidden" name="id" value="${c.id}"><input type="hidden" name="voltar" value="${back}"><label for="t-${c.id}">Texto (vira versão nova e é reavaliado)</label><textarea id="t-${c.id}" name="texto" rows="8" maxlength="5000" required>${c.text}</textarea><button type="submit">Salvar versão</button></form></details>`
        : ''
    }
  </div>`;
}

function library(v: AdminView, store: MarketingStore, product: string, q: URLSearchParams): Raw {
  const st = q.get('status') ?? '';
  const kind = q.get('tipo') ?? '';
  const plat = q.get('plataforma') ?? '';
  const where = ['product = ?'];
  const args: string[] = [product];
  if (st) {
    where.push('status = ?');
    args.push(st);
  }
  if (kind) {
    where.push('kind = ?');
    args.push(kind);
  }
  if (plat) {
    where.push('platform = ?');
    args.push(plat);
  }
  const rows = store.all<CreativeRow>(
    `SELECT * FROM creatives WHERE ${where.join(' AND ')} ORDER BY kind, id`,
    ...args,
  );
  const opts = (col: string) =>
    store
      .all<{ v: string }>(`SELECT DISTINCT ${col} v FROM creatives WHERE product = ? ORDER BY v`, product)
      .map((r) => r.v);
  const select = (name: string, label: string, values: string[], cur: string) =>
    html`<label>${label} <select name="${name}"><option value="">todos</option>${values.map(
      (x) => html`<option value="${x}"${x === cur ? raw(' selected') : ''}>${x}</option>`,
    )}</select></label>`;
  const back = `/admin/anuncios?aba=biblioteca&produto=${encodeURIComponent(product)}`;
  return html`<form method="get" action="/admin/anuncios" class="ad-filters"><input type="hidden" name="aba" value="biblioteca"><input type="hidden" name="produto" value="${product}">
    ${select('status', 'Situação', opts('status'), st)} ${select('tipo', 'Tipo', opts('kind'), kind)} ${select('plataforma', 'Plataforma', opts('platform'), plat)}
    <button type="submit">Filtrar</button></form>
    <p class="small">${rows.length} criativo(s). Nota é heurística de qualidade e conformidade, não previsão de vendas. Aprovar libera para a campanha em rascunho; nada é publicado.</p>
    ${
      rows.length
        ? html`<div class="ad-grid">${rows.map((c) => {
            const files = creativeFiles(c);
            const versions = store.all<{
              version: number;
              status: string;
              score: number | null;
              actor: string;
              note: string;
              at: string;
            }>(
              'SELECT version, status, score, actor, note, at FROM creative_versions WHERE creative_id = ? ORDER BY version DESC',
              c.id,
            );
            const m = JSON.parse(c.meta) as {
              rendered?: boolean;
              notRenderedWhy?: string;
              disclosure?: string;
            };
            return html`<article class="card ad-card" aria-labelledby="h-${c.id}">
              ${preview(c)}
              <h3 id="h-${c.id}">${c.title}</h3>
              <p>${badge(c.status)} <span class="small">${c.kind} · ${c.platform}${c.format ? ` · ${c.format}` : ''} · v${c.version}</span></p>
              ${m.rendered === false ? html`<p class="small">Não renderizado: ${m.notRenderedWhy ?? ''}</p>` : ''}
              ${scoreBlock(c)}
              <details><summary>Texto e roteiro</summary><pre class="ad-text">${c.text}</pre></details>
              <details><summary>Arquivos (${files.length})</summary><ul>${files.map(
                (f, i) =>
                  html`<li><a href="${fileUrl(c.id, i)}">${path.basename(f)}</a> · <a href="${fileUrl(c.id, i, true)}">baixar</a></li>`,
              )}</ul></details>
              <details><summary>Histórico de versões (${versions.length})</summary>${table(
                ['Versão', 'Situação', 'Nota', 'Quem', 'Nota do registro', 'Quando'],
                versions.map((x) => [
                  String(x.version),
                  x.status,
                  x.score === null ? '-' : String(x.score),
                  x.actor,
                  x.note,
                  fmtDate(x.at),
                ]),
                '',
              )}</details>
              <p class="small">Origem: ${c.origin}. Custo de geração: ${money(c.cost_cents)}.</p>
              ${actions(v, c, back)}
            </article>`;
          })}</div>`
        : html`<p class="empty">Nenhum criativo com esse filtro. Gere com <code>npm run me -- marketing run ${product}</code>.</p>`
    }`;
}

function overview(v: AdminView, store: MarketingStore, product: string): Raw {
  const by = store.all<{ status: string; n: number }>(
    'SELECT status, COUNT(*) n FROM creatives WHERE product = ? GROUP BY status',
    product,
  );
  const count = (s: string) => by.find((x) => x.status === s)?.n ?? 0;
  const total = by.reduce((a, x) => a + x.n, 0);
  const avg = store.get<{ a: number | null }>(
    'SELECT AVG(score) a FROM creatives WHERE product = ? AND score IS NOT NULL',
    product,
  )?.a;
  const cost =
    store.get<{ c: number }>(
      'SELECT COALESCE(SUM(cost_cents), 0) c FROM creatives WHERE product = ?',
      product,
    )?.c ?? 0;
  const camps = store.all<{ status: string; n: number }>(
    'SELECT status, COUNT(*) n FROM campaigns WHERE product = ? GROUP BY status',
    product,
  );
  const tests =
    store.get<{ n: number }>('SELECT COUNT(*) n FROM ab_tests WHERE product = ?', product)?.n ?? 0;
  const run = store.get<{ id: string; status: string; current_step: string | null; updated_at: string }>(
    'SELECT id, status, current_step, updated_at FROM runs WHERE product = ? ORDER BY started_at DESC LIMIT 1',
    product,
  );
  let blockers: string[] = [];
  try {
    blockers = loadProductBrief(v.rootDir, product).publishBlockers;
  } catch {
    blockers = ['Ficha do produto não carregou.'];
  }
  return html`<div class="kpis">
    ${kpi('Criativos', String(total), `${count('em_avaliacao')} acima da nota mínima, ${count('aprovado')} aprovados`)}
    ${kpi('A corrigir ou reprovados', String(count('corrigir') + count('reprovado')))}
    ${kpi('Nota média', avg === null || avg === undefined ? '-' : `${Math.round(avg)}/100`, 'heurística, não previsão de vendas')}
    ${kpi('Campanhas', String(camps.reduce((a, x) => a + x.n, 0)), camps.map((x) => `${x.n} ${x.status}`).join(', ') || 'nenhuma')}
    ${kpi('Testes A/B planejados', String(tests))}
    ${kpi('Custo de geração', money(cost), 'ferramentas locais custam 0')}
  </div>
  <h2>Última execução do fluxo</h2>
  ${run ? html`<p>${run.id}: <strong>${run.status}</strong>${run.current_step ? ` (passo ${run.current_step})` : ''}, ${fmtDate(run.updated_at)}.</p>` : html`<p class="empty">Nenhuma execução. Rode <code>npm run me -- marketing run ${product}</code>.</p>`}
  <h2>Bloqueios de publicação</h2>
  ${blockers.length ? html`<ul>${blockers.map((b) => html`<li>${b}</li>`)}</ul>` : html`<p>Nenhum bloqueio de ficha.</p>`}
  <p class="small">Anúncio real continua bloqueado em código (BlockedAdsWriter) até a Etapa 11 e a política financeira aprovada pelo Luis.</p>`;
}

function intelligence(v: AdminView, product: string): Raw {
  const i = loadIntel(v.rootDir, product);
  if (!i)
    return html`<p class="empty">Sem inteligência registrada em products/${product}/marketing/intel.json.</p>`;
  const a = analyzeIntel(i);
  let opps: ReturnType<typeof opportunities> = [];
  try {
    opps = opportunities(loadProductBrief(v.rootDir, product), i, a);
  } catch {
    opps = [];
  }
  const link = (u: string, label: string) =>
    html`<a href="${u}" rel="noopener noreferrer" target="_blank">${label}</a>`;
  return html`<p class="small">Método: ${i.method}</p>
  <h2>Concorrentes</h2>${table(
    ['Nome', 'Tipo', 'Preço', 'Cobrança', 'Posicionamento', 'Fraquezas observadas', 'Fonte'],
    i.competitors.map((c) => [
      c.name,
      c.kind,
      c.priceCents === null ? 'não visto' : money(c.priceCents),
      c.period,
      c.positioning,
      c.weaknesses,
      link(c.url, `fonte (${c.capturedAt})`),
    ]),
    'Nenhum concorrente registrado.',
  )}
  <h2>Anúncios observados (paráfrase)</h2>${table(
    ['Anunciante', 'Tipo', 'Formato', 'Gancho (paráfrase)', 'Ângulo', 'Ativo desde', 'Fonte'],
    i.observations.map((o) => [
      o.advertiser,
      o.advertiserKind,
      o.format,
      o.hookSummary || '-',
      o.angle || '-',
      o.activeSince ?? '-',
      link(o.source.ref.startsWith('http') ? o.source.ref : '#', `${o.source.capturedAt}`),
    ]),
    'Nenhum anúncio registrado.',
  )}
  <h2>Leitura</h2>
  <p>Formatos: ${JSON.stringify(a.formats)} · ganchos: ${JSON.stringify(a.hookTypes)} · anunciantes: ${JSON.stringify(a.advertiserKinds)}</p>
  ${table(
    ['Anunciante', 'Ativo desde', 'Dias'],
    a.longevity.map((l) => [l.advertiser, l.activeSince, String(l.days)]),
    '',
  )}
  <h2>Oportunidades</h2>${opps.length ? html`<ul>${opps.map((o) => html`<li><strong>${o.title}</strong> (${o.kind}): ${o.why}</li>`)}</ul>` : html`<p class="empty">Nenhuma oportunidade derivada dos dados.</p>`}
  <h2>Sinais de demanda</h2>${table(
    ['Sinal', 'Tipo', 'Fonte'],
    i.demandSignals.map((d) => [d.signal, d.kind, link(d.source.ref, d.source.capturedAt)]),
    'Nenhum sinal registrado.',
  )}
  <h2>Ressalvas</h2><ul>${a.caveats.map((c) => html`<li>${c}</li>`)}</ul>
  <h2>Pesquisa assistida</h2><ul>${researchLinks([
    product === 'b01-confeitaria' ? 'precificação confeitaria' : product,
  ]).map(
    (l) => html`<li>${link(l.url, l.platform)}</li>`,
  )}</ul><p class="small">Abrir, observar e registrar paráfrase, data e fonte. Sem raspagem e sem contornar bloqueio.</p>`;
}

interface DraftJson {
  name: string;
  platform: string;
  status: string;
  objective: { platformLabel: string };
  budget: { plannedDailyCents: number; plannedTotalCents: number; days: number; basis: string };
  adsets: {
    name: string;
    targeting: { name: string; audience: string; hypothesis: string };
    placements: string[];
    optimizationEvent: string;
    ads: { name: string; creativeId: string; url: string }[];
  }[];
  tracking: { events: { name: string; via: string; status: string }[]; notes: string };
  hypotheses: string[];
  remarketing: string[];
  blockers: string[];
  tests: string[];
}

interface TestJson {
  id: string;
  variable: string;
  hypothesis: string;
  primaryMetric: string;
  decisionRule: string;
  arms: { arm: string; baseCreative: string }[];
}

function campaigns(store: MarketingStore, product: string): Raw {
  const rows = store.all<{ json: string; status: string; updated_at: string }>(
    'SELECT json, status, updated_at FROM campaigns WHERE product = ? ORDER BY updated_at DESC',
    product,
  );
  const tests = store
    .all<{ json: string }>('SELECT json FROM ab_tests WHERE product = ?', product)
    .map((r) => JSON.parse(r.json) as TestJson);
  if (!rows.length) return html`<p class="empty">Nenhuma campanha em rascunho.</p>`;
  return html`${rows.map((r) => {
    const d = JSON.parse(r.json) as DraftJson;
    return html`<section class="card"><h2>${d.name}</h2>
      <p>${badge(r.status === 'aguardando_aprovacao' ? 'em_avaliacao' : 'rascunho')} <span class="small">${d.platform} · ${d.objective.platformLabel} · atualizada ${fmtDate(r.updated_at)}</span></p>
      <p><strong>Orçamento PROPOSTO (não aprovado):</strong> ${money(d.budget.plannedDailyCents)}/dia por ${d.budget.days} dias = ${money(d.budget.plannedTotalCents)}. <span class="small">${d.budget.basis}</span></p>
      <h3>Hipóteses</h3><ul>${d.hypotheses.map((h) => html`<li>${h}</li>`)}</ul>
      ${d.adsets.map(
        (s) =>
          html`<h3>${s.name}</h3><p class="small">${s.targeting.audience}. Hipótese: ${s.targeting.hypothesis} Posicionamentos: ${s.placements.join(', ')}. Otimização: ${s.optimizationEvent}.</p>${table(
            ['Anúncio', 'Criativo', 'URL com UTM'],
            s.ads.map((a) => [a.name, a.creativeId, html`<code>${a.url}</code>`]),
            'Sem anúncios.',
          )}`,
      )}
      <h3>Rastreamento</h3>${table(
        ['Evento', 'Via', 'Situação'],
        d.tracking.events.map((e) => [e.name, e.via, e.status]),
        '',
      )}<p class="small">${d.tracking.notes}</p>
      <h3>Remarketing</h3><ul>${d.remarketing.map((x) => html`<li>${x}</li>`)}</ul>
      <h3>Bloqueios antes de publicar</h3><ul>${d.blockers.map((x) => html`<li>${x}</li>`)}</ul>
    </section>`;
  })}
  <h2>Testes A/B</h2>${table(
    ['Teste', 'Variável', 'Hipótese', 'Métrica', 'Braços', 'Regra de decisão'],
    tests.map((t) => [
      t.id,
      t.variable,
      t.hypothesis,
      t.primaryMetric,
      t.arms.map((a) => `${a.arm}: ${a.baseCreative}`).join('; '),
      t.decisionRule,
    ]),
    'Nenhum teste planejado.',
  )}`;
}

function agentsTab(store: MarketingStore, product: string): Raw {
  const run = store.get<{ id: string }>(
    'SELECT id FROM runs WHERE product = ? ORDER BY started_at DESC LIMIT 1',
    product,
  );
  const steps = run
    ? store.all<{
        step: string;
        status: string;
        attempts: number;
        detail: string | null;
        error: string | null;
        finished_at: string | null;
      }>(
        'SELECT step, status, attempts, detail, error, finished_at FROM run_steps WHERE run_id = ? ORDER BY position',
        run.id,
      )
    : [];
  const events = store.all<{ at: string; level: string; actor: string; action: string; detail: string }>(
    'SELECT at, level, actor, action, detail FROM events ORDER BY id DESC LIMIT 30',
  );
  const runs = store.all<{
    id: string;
    status: string;
    current_step: string | null;
    cost_cents: number;
    author: string;
    updated_at: string;
  }>(
    'SELECT id, status, current_step, cost_cents, author, updated_at FROM runs WHERE product = ? ORDER BY started_at DESC LIMIT 10',
    product,
  );
  return html`<h2>Passos da última execução${run ? ` (${run.id})` : ''}</h2>${table(
    ['#', 'Passo', 'Papel (agente)', 'Situação', 'Tentativas', 'Resultado', 'Quando'],
    steps.map((s, i) => {
      const def = STEPS.find((x) => x.key === s.step);
      return [
        String(i + 1),
        def?.title ?? s.step,
        def?.agent ?? '-',
        s.status,
        String(s.attempts),
        s.error ?? s.detail ?? '',
        s.finished_at ? fmtDate(s.finished_at) : '-',
      ];
    }),
    'Nenhuma execução.',
  )}
  <p class="small">Execução real registrada pelo fluxo (me marketing run). Papel = agente responsável quando o passo for delegado pela fila; nesta etapa o conteúdo foi produzido pela sessão principal e está marcado na origem de cada criativo.</p>
  <h2>Execuções</h2>${table(
    ['Execução', 'Situação', 'Passo atual', 'Custo', 'Quem', 'Atualizada'],
    runs.map((r) => [
      r.id,
      r.status,
      r.current_step ?? '-',
      money(r.cost_cents),
      r.author,
      fmtDate(r.updated_at),
    ]),
    'Nenhuma.',
  )}
  <h2>Registro de eventos</h2>${table(
    ['Quando', 'Nível', 'Quem', 'Ação', 'Detalhe'],
    events.map((e) => [fmtDate(e.at), e.level, e.actor, e.action, e.detail]),
    'Sem eventos.',
  )}`;
}

export function adsCenter(v: AdminView, q: URLSearchParams, notice: string | null): string {
  const store = v.marketing;
  if (!store)
    return shell(
      v,
      'anuncios',
      'Central de anúncios',
      html`<p class="empty">Banco de marketing não carregado neste servidor.</p>`,
      notice,
    );
  const list = products(store, v);
  const product = list.includes(q.get('produto') ?? '') ? (q.get('produto') as string) : (list[0] ?? '');
  const tab = TABS.some(([k]) => k === q.get('aba')) ? (q.get('aba') as string) : 'visao';
  if (!product)
    return shell(
      v,
      'anuncios',
      'Central de anúncios',
      html`<p class="empty">Nenhum produto com pasta marketing/. Crie products/&lt;produto&gt;/marketing e rode <code>npm run me -- marketing run &lt;produto&gt;</code>.</p>`,
      notice,
    );
  const body =
    tab === 'biblioteca'
      ? library(v, store, product, q)
      : tab === 'inteligencia'
        ? intelligence(v, product)
        : tab === 'campanhas'
          ? campaigns(store, product)
          : tab === 'agentes'
            ? agentsTab(store, product)
            : overview(v, store, product);
  return shell(
    v,
    'anuncios',
    'Central de anúncios',
    html`<form method="get" action="/admin/anuncios" class="ad-filters"><input type="hidden" name="aba" value="${tab}"><label>Produto <select name="produto">${list.map(
      (p) => html`<option value="${p}"${p === product ? raw(' selected') : ''}>${p}</option>`,
    )}</select></label> <button type="submit">Trocar</button></form>
    <nav class="ad-tabs" aria-label="Seções da central de anúncios"><ul>${TABS.map(
      ([k, label]) =>
        html`<li><a href="/admin/anuncios?aba=${k}&produto=${encodeURIComponent(product)}"${k === tab ? raw(' aria-current="page"') : ''}>${label}</a></li>`,
    )}</ul></nav>
    ${body}`,
    notice,
  );
}

const safeBack = (b: string | null) =>
  b && /^\/admin\/anuncios(\?[\w=&%.-]*)?$/.test(b) ? b : '/admin/anuncios?aba=biblioteca';
const withOk = (back: string, msg: string) =>
  `${back}${back.includes('?') ? '&' : '?'}ok=${encodeURIComponent(msg)}`;

/**
 * Ações da biblioteca (POST com CSRF já conferido pelo servidor). Devolve o endereço para onde
 * voltar. "Pedir nova versão" registra o pedido: a renderização acontece no fluxo
 * (me marketing run), que tem as ferramentas locais e o teto de custo.
 */
export function adsPost(v: AdminView, p: string, f: URLSearchParams, now = new Date()): string {
  const store = v.marketing;
  if (!store) throw new ValidationError('banco de marketing não carregado');
  const id = f.get('id') ?? '';
  const c = store.creative(id);
  if (!c) throw new ValidationError('criativo não encontrado');
  const back = safeBack(f.get('voltar'));
  if (p === '/admin/anuncios/acao') {
    const nota = (f.get('nota') ?? '').trim().slice(0, 300);
    if (!nota) throw new ValidationError('informe o motivo');
    const acao = f.get('acao');
    if (acao === 'aprovar') {
      store.setStatus(id, 'aprovado', 'luis(painel)', nota, now);
      return withOk(back, `${c.title}: aprovado para a campanha em rascunho. Nada foi publicado.`);
    }
    if (acao === 'arquivar') {
      store.setStatus(id, 'arquivado', 'luis(painel)', nota, now);
      return withOk(back, `${c.title}: arquivado.`);
    }
    if (acao === 'regenerar') {
      store.setStatus(id, 'rascunho', 'luis(painel)', `nova versão pedida: ${nota}`, now);
      store.log(null, 'info', 'luis(painel)', 'regeneracao_pedida', `${id}: ${nota}`, now);
      return withOk(
        back,
        `Pedido registrado. Rode "npm run me -- marketing run ${c.product}" para gerar e avaliar de novo.`,
      );
    }
    throw new ValidationError('ação inválida');
  }
  if (p === '/admin/anuncios/editar') {
    if (c.kind !== 'copy' && c.kind !== 'ugc_script')
      throw new ValidationError('só texto e roteiro são editáveis aqui');
    const texto = (f.get('texto') ?? '').replace(/\r\n/g, '\n').trim();
    if (!texto || texto.length > 5000) throw new ValidationError('texto vazio ou longo demais');
    const meta = JSON.parse(c.meta) as Record<string, unknown>;
    const line = (k: string) => texto.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1]?.trim();
    const next = {
      ...meta,
      body: texto,
      headline: line('Título') ?? meta.headline,
      cta: line('CTA') ?? meta.cta,
      hook: texto.split(/(?<=[.?!])\s/)[0],
    };
    store.upsertCreative(
      { ...c, text: texto, meta: JSON.stringify(next), origin: `${c.origin}; editado pelo Luis` },
      'luis(painel)',
      'editado no painel',
      now,
    );
    const brief = loadProductBrief(v.rootDir, c.product);
    const comp = (loadIntel(v.rootDir, c.product)?.observations ?? []).map((o) => o.hookSummary);
    const s = scoreCreative(scoreInput(store.creative(id) as CreativeRow, comp), brief, {
      minScore: loadMarketingConfig(v.rootDir).quality.minScore,
    });
    store.saveScore(id, s, now);
    return withOk(back, `Nova versão salva e reavaliada: ${s.total}/100 (${s.verdict}).`);
  }
  throw new ValidationError('não encontrado');
}
