/**
 * Comandos de ferramentas da Etapa 04: pesquisa, navegador, criativos, auditoria, catálogo e
 * fórmulas financeiras/de mídia. Tudo local e gratuito; nada publica, gasta ou cria conta.
 */
import fs from 'node:fs';
import path from 'node:path';
import { adMetrics, readAdSet, unitEconomics, withUtm } from '../../finance/src/index.ts';
import { ValidationError } from '../../shared/src/index.ts';
import {
  AD_FORMATS,
  accessibilityAudit,
  accessibilityAuditHtml,
  appStoreReviews,
  appStoreSearch,
  buildSrt,
  capabilityMatrix,
  catalogMarkdown,
  complaintSummary,
  dependencyAudit,
  formatById,
  hackerNewsSearch,
  loadCatalog,
  mediaDuration,
  narrate,
  RESEARCH_SOURCES,
  ResearchCache,
  readPage,
  renderFormats,
  researchCacheKey,
  slideshowVideo,
  staticAnalysis,
  statusLabel,
  toolsForAgent,
} from '../../toolkit/src/index.ts';
import type { CliArgs, TeamContext } from './team.ts';

const flag = (a: CliArgs, k: string): string | undefined =>
  typeof a.flags[k] === 'string' ? (a.flags[k] as string) : undefined;
const need = (a: CliArgs, k: string): string => {
  const v = flag(a, k);
  if (!v) throw new ValidationError(`Parâmetro obrigatório: --${k}`);
  return v;
};
const int = (a: CliArgs, k: string, def?: number): number => {
  const v = flag(a, k);
  if (v === undefined) {
    if (def === undefined) throw new ValidationError(`Parâmetro obrigatório: --${k}`);
    return def;
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new ValidationError(`--${k}: inteiro >= 0`);
  return n;
};

/** Caminhos de saída só dentro do repositório (nada de escrever em outros projetos). */
export function insideRoot(rootDir: string, p: string): string {
  if (!p.trim()) throw new ValidationError('Caminho vazio');
  const abs = path.resolve(rootDir, p);
  const outside = (base: string, target: string) => {
    const rel = path.relative(base, target);
    return rel.startsWith('..') || path.isAbsolute(rel);
  };
  if (outside(rootDir, abs)) throw new ValidationError(`Caminho fora do MoneyEngine: ${p}`);
  // Junção ou link simbólico dentro do repositório que aponte para fora também é recusado:
  // compara o caminho real do ancestral mais próximo que já existe.
  let existing = abs;
  while (!fs.existsSync(existing) && path.dirname(existing) !== existing) existing = path.dirname(existing);
  if (outside(fs.realpathSync.native(rootDir), fs.realpathSync.native(existing)))
    throw new ValidationError(`Caminho sai do MoneyEngine por link: ${p}`);
  return abs;
}

const printJson = (ctx: TeamContext, v: unknown) => ctx.out(JSON.stringify(v, null, 2));

/** Linha que diz de onde veio o dado (fonte nova ou cache) e quando foi coletado. */
const cacheNote = (r: { fromCache: boolean; capturedAt: string }) =>
  r.fromCache
    ? `(cache: coletado em ${r.capturedAt}; use --fresh para consultar a fonte de novo)`
    : `(coletado agora: ${r.capturedAt})`;

export async function research(ctx: TeamContext, sub: string | undefined, a: CliArgs, rest: string[]) {
  const asJson = Boolean(a.flags.json);
  const cache = new ResearchCache(path.join(ctx.config.dataDir, 'research-cache'));
  const cacheOpts = {
    fresh: Boolean(a.flags.fresh),
    maxAgeHours: flag(a, 'max-age-hours') === undefined ? undefined : int(a, 'max-age-hours'),
  };
  switch (sub) {
    case 'sources': {
      if (asJson) return printJson(ctx, RESEARCH_SOURCES);
      for (const s of RESEARCH_SOURCES) ctx.out(`${s.id.padEnd(24)} ${s.access.padEnd(15)} ${s.howTo}`);
      return 0;
    }
    case 'hn': {
      const q = {
        term: rest.join(' '),
        tags: flag(a, 'tags'),
        limit: int(a, 'limit', 20),
        byDate: Boolean(a.flags.recent),
      };
      const r = await cache.get(
        researchCacheKey('hn', q),
        () => hackerNewsSearch(q.term, { tags: q.tags, limit: q.limit, byDate: q.byDate }),
        cacheOpts,
      );
      const hits = r.data;
      if (asJson)
        return printJson(ctx, {
          source: 'hn.algolia.com',
          capturedAt: r.capturedAt,
          fromCache: r.fromCache,
          hits,
        });
      ctx.out(cacheNote(r));
      for (const h of hits)
        ctx.out(
          `${String(h.points).padStart(5)} pts ${String(h.comments).padStart(4)} com  ${h.title}  ${h.hnUrl}`,
        );
      return 0;
    }
    case 'appstore': {
      const q = { term: rest.join(' '), country: flag(a, 'country'), limit: int(a, 'limit', 20) };
      const r = await cache.get(
        researchCacheKey('appstore', q),
        () => appStoreSearch(q.term, { country: q.country, limit: q.limit }),
        cacheOpts,
      );
      const apps = r.data;
      if (asJson)
        return printJson(ctx, {
          source: 'itunes.apple.com/search',
          capturedAt: r.capturedAt,
          fromCache: r.fromCache,
          apps,
        });
      ctx.out(cacheNote(r));
      for (const x of apps)
        ctx.out(
          `${x.id}  ${x.rating ?? '-'}★ (${x.ratingCount})  ${x.price} ${x.currency}  ${x.name} — ${x.seller}`,
        );
      return 0;
    }
    case 'reviews': {
      const q = { appId: Number(rest[0]), country: flag(a, 'country') ?? 'br' };
      const r = await cache.get(
        researchCacheKey('appstore-reviews', q),
        () => appStoreReviews(q.appId, q.country),
        cacheOpts,
      );
      const summary = complaintSummary(r.data);
      // Feed vazio não significa "sem reclamações": a Apple deixou de preencher o RSS para muitos apps.
      const unavailable = summary.total === 0;
      if (asJson)
        return printJson(ctx, {
          source: 'Apple RSS customerreviews',
          capturedAt: r.capturedAt,
          fromCache: r.fromCache,
          sourceUnavailable: unavailable,
          ...summary,
        });
      if (unavailable) {
        ctx.out(
          'Feed de avaliações da Apple veio vazio (fonte indisponível, não "sem reclamações"). Leia a página pública: me browse https://apps.apple.com/<pais>/app/id<id>',
        );
        return 0;
      }
      ctx.out(cacheNote(r));
      ctx.out(
        `${summary.total} avaliações recentes; negativas: ${summary.negativeShareBps === null ? '-' : `${summary.negativeShareBps / 100}%`}`,
      );
      for (const n of summary.negative.slice(0, 15))
        ctx.out(`  ${n.rating}★ ${n.title}: ${n.text.slice(0, 160)}`);
      return 0;
    }
  }
  throw new ValidationError('Use: me research sources | hn "termo" | appstore "termo" | reviews <id>');
}

export async function browse(ctx: TeamContext, a: CliArgs, rest: string[]) {
  const url = rest[0];
  if (!url) throw new ValidationError('Use: me browse <url> [--screenshot arquivo.png] [--full] [--json]');
  const shot = flag(a, 'screenshot');
  const r = await readPage(url, {
    maxChars: int(a, 'max-chars', 12_000),
    screenshot: shot ? insideRoot(ctx.config.rootDir, shot) : undefined,
    fullPage: Boolean(a.flags.full),
  });
  if (a.flags.json) return printJson(ctx, r);
  ctx.out(`${r.title} (${r.status ?? '?'}) ${r.finalUrl}  capturado em ${r.capturedAt}`);
  if (r.blocked) ctx.out(`BLOQUEADO: ${r.blocked}. Não insista nem tente contornar; registre a limitação.`);
  if (r.screenshot) ctx.out(`Captura: ${path.relative(ctx.config.rootDir, r.screenshot)}`);
  ctx.out('');
  ctx.out(r.text);
  return 0;
}

function parseVars(pairs: string[] = []): Record<string, string> {
  const o: Record<string, string> = {};
  for (const p of pairs) {
    const i = p.indexOf('=');
    if (i < 1) throw new ValidationError(`--var inválido (use chave=valor): ${p}`);
    o[p.slice(0, i)] = p.slice(i + 1);
  }
  return o;
}

export async function creative(ctx: TeamContext, sub: string | undefined, a: CliArgs) {
  const root = ctx.config.rootDir;
  switch (sub) {
    case 'formats': {
      if (a.flags.json) return printJson(ctx, AD_FORMATS);
      for (const f of AD_FORMATS)
        ctx.out(
          `${f.id.padEnd(20)} ${`${f.width}x${f.height}`.padEnd(10)} ${f.ratio.padEnd(7)} ${f.platform} ${f.placement} — ${f.safeZone}`,
        );
      return 0;
    }
    case 'render': {
      const tpl = fs.readFileSync(insideRoot(root, need(a, 'template')), 'utf8');
      const vars = { ...parseVars(a.multi.var) };
      const varsFile = flag(a, 'vars-file');
      if (varsFile) Object.assign(vars, JSON.parse(fs.readFileSync(insideRoot(root, varsFile), 'utf8')));
      const files = await renderFormats({
        template: tpl,
        vars,
        formats: need(a, 'formats').split(','),
        outDir: insideRoot(root, need(a, 'out')),
        baseName: flag(a, 'name') ?? 'criativo',
      });
      for (const f of files) ctx.out(path.relative(root, f));
      return 0;
    }
    case 'narrate': {
      const text = flag(a, 'text') ?? fs.readFileSync(insideRoot(root, need(a, 'text-file')), 'utf8');
      const out = await narrate(text, insideRoot(root, need(a, 'out')), flag(a, 'voice'));
      ctx.out(`${path.relative(root, out)} (${(await mediaDuration(out))?.toFixed(1) ?? '?'} s)`);
      return 0;
    }
    case 'video': {
      const f = formatById(need(a, 'format'));
      const images = need(a, 'images')
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => {
          const abs = insideRoot(root, p);
          if (!fs.existsSync(abs) || !fs.statSync(abs).isFile())
            throw new ValidationError(`Imagem não encontrada: ${p}`);
          return abs;
        });
      const audio = flag(a, 'audio');
      const out = insideRoot(root, need(a, 'out'));
      // Sem extensão .mp4 a legenda .srt teria o mesmo nome e sobrescreveria o vídeo.
      if (!/\.mp4$/i.test(out)) throw new ValidationError('video: --out precisa terminar em .mp4');
      const audioAbs = audio ? insideRoot(root, audio) : undefined;
      // Com narração, cada imagem fica tempo suficiente para o áudio inteiro caber no vídeo.
      const audioDur = audioAbs ? await mediaDuration(audioAbs) : null;
      const secondsEach = Math.min(
        30,
        Math.max(int(a, 'seconds', 3), audioDur ? Math.ceil((audioDur + 0.5) / images.length) : 0),
      );
      await slideshowVideo({ images, secondsEach, width: f.width, height: f.height, out, audio: audioAbs });
      const dur = await mediaDuration(out);
      ctx.out(`${path.relative(root, out)} ${f.width}x${f.height} ${dur?.toFixed(1) ?? '?'} s`);
      const captions = flag(a, 'captions-file');
      if (captions && dur) {
        const srt = out.replace(/\.mp4$/i, '.srt');
        fs.writeFileSync(
          srt,
          buildSrt(fs.readFileSync(insideRoot(root, captions), 'utf8').split(/\r?\n/), dur),
        );
        ctx.out(path.relative(root, srt));
      }
      return 0;
    }
  }
  throw new ValidationError('Use: me creative formats | render | narrate | video');
}

export async function audit(ctx: TeamContext, sub: string | undefined, a: CliArgs, rest: string[]) {
  const root = ctx.config.rootDir;
  switch (sub) {
    case 'a11y': {
      const htmlFile = flag(a, 'html');
      const r = htmlFile
        ? await accessibilityAuditHtml(fs.readFileSync(insideRoot(root, htmlFile), 'utf8'))
        : await accessibilityAudit(rest[0] ?? '');
      if (a.flags.json) return printJson(ctx, r);
      ctx.out(`${r.violations.length} violação(ões) de acessibilidade; ${r.passes} regra(s) ok`);
      for (const v of r.violations)
        ctx.out(`  [${v.impact ?? '-'}] ${v.id} (${v.nodes} elemento(s)): ${v.help}`);
      return r.violations.some((v) => v.impact === 'critical' || v.impact === 'serious') ? 1 : 0;
    }
    case 'deps': {
      const r = await dependencyAudit(root);
      if (!r.ok) throw new ValidationError(`npm audit falhou: ${r.error ?? ''}`);
      ctx.out(`Vulnerabilidades: ${JSON.stringify(r.vulnerabilities)}`);
      return Object.entries(r.vulnerabilities).some(([k, v]) => (k === 'high' || k === 'critical') && v > 0)
        ? 1
        : 0;
    }
    case 'code': {
      const target = flag(a, 'target') ?? '.';
      insideRoot(root, target);
      const r = await staticAnalysis(root, target, undefined, {
        includeIgnored: Boolean(a.flags['include-ignored']),
      });
      if (!r.ok) throw new ValidationError(`Semgrep falhou: ${'detail' in r ? r.detail : ''}`);
      if (a.flags.json) return printJson(ctx, r);
      ctx.out(
        `${r.findings.length} achado(s) em ${'scanned' in r ? (r.scanned ?? '?') : '?'} arquivo(s); ${r.errors} erro(s) de análise`,
      );
      for (const f of r.findings) ctx.out(`  [${f.severity}] ${f.file}:${f.line} ${f.rule}`);
      return r.findings.some((f) => f.severity === 'ERROR') ? 1 : 0;
    }
  }
  throw new ValidationError('Use: me audit a11y <url> | --html arquivo | deps | code [--target pasta]');
}

/**
 * Publica no cofre as bibliotecas geradas a partir do repositório: catálogo de ferramentas, matriz de
 * capacidades, fontes de pesquisa, formatos de criativos e as bibliotecas de `docs/library/*.md`.
 */
export async function publishLibraries(ctx: TeamContext) {
  const root = ctx.config.rootDir;
  const defs = ctx.agents().list();
  const ids = defs.map((d) => d.id);
  const types = Object.fromEntries(defs.map((d) => [d.id, d.permissions.taskTypes]));
  const cat = loadCatalog(root, ids);
  const v = ctx.vault('luis');
  const res: { path: string; action: string }[] = [];
  const put = async (rel: string, title: string, source: string, body: string) =>
    res.push(await v.writeGeneratedNote(rel, { title, source, body }));

  await put(
    '12 - AI Library/Biblioteca de Ferramentas',
    'Biblioteca de Ferramentas',
    'configs/tools.json',
    catalogMarkdown(cat, ids, types),
  );
  const perAgent = ids
    .map((id) => {
      const ts = toolsForAgent(cat, id);
      return [
        `## ${id}`,
        '',
        ...ts.map((t) => `- **${t.name}** (${statusLabel(t.status)}): ${t.usage}`),
      ].join('\n');
    })
    .join('\n\n');
  await put(
    '12 - AI Library/Matriz de Capacidades',
    'Matriz de Capacidades',
    'configs/tools.json',
    `> O Orchestrator consulta esta matriz (ou \`npm run me -- tools matrix\`) antes de delegar.\n\n${capabilityMatrix(cat, ids, types)}\n\n${perAgent}`,
  );
  await put(
    '12 - AI Library/Fontes de Pesquisa',
    'Fontes de Pesquisa',
    'packages/toolkit/src/sources.ts',
    [
      '| Fonte | Acesso | Como usar | API oficial | Observações |',
      '|---|---|---|---|---|',
      ...RESEARCH_SOURCES.map(
        (s) =>
          `| [${s.name}](${s.url}) | ${s.access} | ${s.howTo.replace(/\|/g, '/')} | ${s.officialApi ?? '-'} | ${s.notes || '-'} |`,
      ),
    ].join('\n'),
  );
  await put(
    '06 - Creative Factory/Biblioteca de Formatos',
    'Biblioteca de Formatos',
    'packages/toolkit/src/creative.ts',
    [
      '| ID | Plataforma | Posição | Tamanho | Proporção | Zona segura |',
      '|---|---|---|---|---|---|',
      ...AD_FORMATS.map(
        (f) =>
          `| ${f.id} | ${f.platform} | ${f.placement} | ${f.width}x${f.height} | ${f.ratio} | ${f.safeZone} |`,
      ),
      '',
      'Templates: `assets/creative-templates/`. Ângulos: `agents/creative-producer/angle-library.json`. Gerar: `npm run me -- creative render`.',
    ].join('\n'),
  );
  const libDir = path.join(root, 'docs', 'library');
  if (fs.existsSync(libDir))
    for (const f of fs
      .readdirSync(libDir)
      .filter((x) => x.endsWith('.md'))
      .sort()) {
      const raw = fs.readFileSync(path.join(libDir, f), 'utf8');
      const title = raw.match(/^# (.+)$/m)?.[1]?.trim() ?? path.basename(f, '.md');
      await put(`12 - AI Library/${title}`, title, `docs/library/${f}`, raw.replace(/^# .+\r?\n/m, ''));
    }
  return res;
}

export async function tools(ctx: TeamContext, sub: string | undefined, a: CliArgs, rest: string[]) {
  const defs = ctx.agents().list();
  const ids = defs.map((d) => d.id);
  const cat = loadCatalog(ctx.config.rootDir, ids);
  switch (sub) {
    case undefined:
    case 'list': {
      const agent = flag(a, 'agent');
      const list = agent ? toolsForAgent(cat, agent) : cat.tools;
      if (a.flags.json) return printJson(ctx, list);
      for (const t of list)
        ctx.out(`${t.id.padEnd(28)} ${t.kind.padEnd(11)} ${statusLabel(t.status).padEnd(24)} ${t.name}`);
      return 0;
    }
    case 'show': {
      const t = cat.tools.find((x) => x.id === rest[0]);
      if (!t) throw new ValidationError(`Ferramenta desconhecida: ${rest[0]}`);
      return printJson(ctx, t);
    }
    case 'matrix':
      return ctx.out(
        capabilityMatrix(cat, ids, Object.fromEntries(defs.map((d) => [d.id, d.permissions.taskTypes]))),
      );
    case 'publish': {
      for (const r of await publishLibraries(ctx)) ctx.out(`Cofre: ${r.path} (${r.action})`);
      return 0;
    }
  }
  throw new ValidationError('Use: me tools list [--agent ID] | show <id> | matrix | publish');
}

export function financeExtra(ctx: TeamContext, sub: string | undefined, a: CliArgs): number | null {
  if (sub === 'unit') {
    const u = unitEconomics({
      priceCents: int(a, 'price'),
      platformFeeBps: int(a, 'platform-fee-bps', 0),
      platformFixedFeeCents: int(a, 'platform-fixed', 0),
      taxBps: int(a, 'tax-bps', 0),
      refundBps: int(a, 'refund-bps', 0),
      infraPerSaleCents: int(a, 'infra', 0),
      supportPerSaleCents: int(a, 'support', 0),
      aiPerSaleCents: int(a, 'ai', 0),
      cacCents: int(a, 'cac'),
    });
    return printJson(ctx, u);
  }
  if (sub === 'ads') {
    const stats = {
      spendCents: int(a, 'spend'),
      impressions: int(a, 'impressions'),
      clicks: int(a, 'clicks'),
      conversions: int(a, 'conversions'),
      revenueCents: int(a, 'revenue', 0),
    };
    const maxCacCents = flag(a, 'max-cac');
    return printJson(ctx, {
      metrics: adMetrics(stats),
      ...(maxCacCents ? { reading: readAdSet(stats, int(a, 'max-cac'), int(a, 'min-conversions', 10)) } : {}),
      note: 'Bid Cap ou qualquer estratégia de lance não garante ausência de prejuízo; o controle é gasto real vs CAC máximo.',
    });
  }
  if (sub === 'utm') {
    return ctx.out(
      withUtm(need(a, 'url'), {
        source: need(a, 'source'),
        medium: need(a, 'medium'),
        campaign: need(a, 'campaign'),
        content: flag(a, 'content'),
        term: flag(a, 'term'),
      }),
    );
  }
  return null;
}
