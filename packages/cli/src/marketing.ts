import fs from 'node:fs';
import path from 'node:path';
import { maxCac } from '../../finance/src/policy.ts';
import { integration } from '../../integrations/src/registry.ts';
import {
  analyzeIntel,
  CREATIVE_PROVIDERS,
  type CreativeRow,
  type CreativeStatus,
  createRun,
  exportLibrary,
  FRAMEWORKS,
  LOCAL_TOOLS,
  loadIntel,
  loadMarketingConfig,
  loadProductBrief,
  MarketingStore,
  opportunities,
  type PerfRow,
  recommend,
  researchLinks,
  runPipeline,
  scoreCreative,
  scoreInput,
  selectFrameworks,
} from '../../marketing/src/index.ts';
import { ValidationError } from '../../shared/src/index.ts';
import type { CliArgs, TeamContext } from './team.ts';

/**
 * `me marketing`: sistema de anúncios e criativos (Etapa 10). Gera, avalia e organiza
 * materiais e campanhas em RASCUNHO. Nada aqui publica anúncio, cria campanha na plataforma
 * ou gasta dinheiro: isso é bloqueado em código (BlockedAdsWriter) e depende da Etapa 11.
 */

export const USAGE = `me marketing brief <produto> [--json]           Ficha de marketing (fatos, hipóteses e bloqueios)
  me marketing intel <produto> [--json]           Concorrentes, anúncios observados e oportunidades
  me marketing links "palavra-chave" [--country BR]   Links de pesquisa assistida (Ad Library, Trends, TikTok, Google)
  me marketing frameworks <produto> [--stage frio|morno|quente] [--kind static|reel|carousel|copy]
  me marketing providers                          Ferramentas criativas (custo, licença, situação)
  me marketing run <produto> [--until passo]      Fluxo completo de 17 passos (retomável)
  me marketing resume <execução>                  Retoma do passo que parou
  me marketing status [<execução>]                Execuções e passos
  me marketing library <produto> [--status S] [--json]
  me marketing score <criativo>                   Reavalia um criativo
  me marketing approve|archive|reject <criativo> --note "motivo"
  me marketing export <produto>                   Exporta products/<p>/marketing/library.json
  me marketing recommend --file metricas.json [--max-cac C]   Recomendações (não executa nada)`;

const flag = (a: CliArgs, k: string): string | undefined =>
  typeof a.flags[k] === 'string' ? (a.flags[k] as string) : undefined;

export function openMarketing(dataDir: string): MarketingStore {
  return new MarketingStore(path.join(dataDir, 'marketing.sqlite'));
}

/** CAC máximo de equilíbrio do produto, com as premissas da política (Hotmart, imposto, reembolso). */
export function productMaxCac(priceCents: number): number {
  return maxCac({
    priceCents,
    platformFeeBps: 990,
    platformFixedFeeCents: 249,
    taxBps: 600,
    refundBps: 700,
    infraPerSaleCents: 50,
    supportPerSaleCents: 200,
    aiPerSaleCents: 0,
    targetMarginBps: 0,
  }).maxCacCents;
}

const statusOf = (id: string) => integration(id)?.status ?? 'pending';

export async function marketingCmd(
  ctx: TeamContext,
  sub: string,
  a: CliArgs,
  rest: string[] = [],
): Promise<number> {
  const root = ctx.config.rootDir;
  const out = ctx.out;
  const json = a.flags.json === true;
  const arg = rest[0];
  const need = (v: string | undefined, what: string) => {
    if (!v) throw new ValidationError(`informe ${what}\n${USAGE}`);
    return v;
  };

  switch (sub) {
    case 'brief': {
      const b = loadProductBrief(root, need(arg, '<produto>'));
      if (json) return out(JSON.stringify(b, null, 2));
      out(`${b.name} (${b.slug}): ${b.headline}`);
      out(
        `Preço: ${b.priceCents === null ? 'sem preço' : b.priceCents / 100} ${b.currency} (${b.priceStatus}); garantia ${b.guarantee}`,
      );
      out(
        `Dores com fonte: ${b.pains.length}; desejos: ${b.desires.length}; diferenciais: ${b.differentiators.length}; objeções: ${b.objections.length}; telas reais: ${b.screens.length}`,
      );
      out(`Proibido prometer: ${b.forbiddenClaims.join('; ')}`);
      out(`Bloqueios de publicação:\n${b.publishBlockers.map((x) => `  - ${x}`).join('\n') || '  nenhum'}`);
      return 0;
    }
    case 'intel': {
      const slug = need(arg, '<produto>');
      const i = loadIntel(root, slug);
      if (!i)
        return out(
          `Sem products/${slug}/marketing/intel.json. Use "me marketing links" e registre o que observar.`,
        );
      const an = analyzeIntel(i);
      const op = opportunities(loadProductBrief(root, slug), i, an);
      if (json) return out(JSON.stringify({ analysis: an, opportunities: op }, null, 2));
      out(`Método: ${i.method}`);
      out(`${an.competitors} concorrentes; ${an.observations} anúncios observados`);
      out(
        `Formatos: ${JSON.stringify(an.formats)} | ganchos: ${JSON.stringify(an.hookTypes)} | anunciantes: ${JSON.stringify(an.advertiserKinds)}`,
      );
      for (const l of an.longevity)
        out(`  ${l.advertiser}: ativo há ${l.days} dias (sinal de interesse, não de lucro)`);
      out('Oportunidades:');
      for (const o of op) out(`  - ${o.title}: ${o.why}`);
      out('Ressalvas:');
      for (const c of an.caveats) out(`  - ${c}`);
      return 0;
    }
    case 'links': {
      for (const l of researchLinks([need(arg, '"palavra-chave"')], flag(a, 'country') ?? 'BR'))
        out(`${l.platform}: ${l.url}`);
      out(
        'Pesquisa assistida: abra, observe e registre paráfrase, data e fonte no intel.json. Sem raspagem.',
      );
      return 0;
    }
    case 'frameworks': {
      const b = loadProductBrief(root, need(arg, '<produto>'));
      const r = selectFrameworks(b, {
        stage: (flag(a, 'stage') ?? 'frio') as 'frio',
        kind: (flag(a, 'kind') ?? 'static') as 'static',
        platform: 'meta',
        competitorsKnown: loadIntel(root, b.slug)?.competitors.length ?? 0,
      });
      for (const p of r.picks) out(`ESCOLHIDO ${p.id} (${p.score}): ${p.reason}`);
      for (const e of r.excluded) out(`fora ${e.id}: ${e.reason}`);
      out(`Biblioteca: ${FRAMEWORKS.map((f) => f.id).join(', ')}`);
      return 0;
    }
    case 'providers': {
      for (const p of CREATIVE_PROVIDERS)
        out(
          `${p.id.padEnd(18)} ${p.status.padEnd(24)} ${p.cost} | ${p.commercialLicense} | ${p.capabilities.join(', ')}`,
        );
      return 0;
    }
    case 'run':
    case 'resume': {
      const store = openMarketing(ctx.config.dataDir);
      const cfg = loadMarketingConfig(root);
      let runId: string;
      if (sub === 'run') {
        const slug = need(arg, '<produto>');
        runId = createRun(store, slug, 'cli');
      } else runId = need(arg, '<execução>');
      const product = store.get<{ product: string }>('SELECT product FROM runs WHERE id = ?', runId)?.product;
      if (!product) throw new ValidationError(`execução não encontrada: ${runId}`);
      const brief = loadProductBrief(root, product);
      out(`Execução ${runId} (${product})`);
      const r = await runPipeline(
        {
          rootDir: root,
          store,
          config: cfg,
          tools: LOCAL_TOOLS,
          maxCacCents: brief.priceCents ? productMaxCac(brief.priceCents) : 0,
          baseUrl: flag(a, 'base-url') ?? 'https://dominio-a-definir.example',
          conversionStatus: { ga4: statusOf('ga4'), metaPixel: statusOf('meta-pixel') },
          actor: 'cli',
        },
        runId,
        { until: flag(a, 'until') as never },
      );
      for (const s of store.all<{
        step: string;
        status: string;
        detail: string | null;
        error: string | null;
      }>('SELECT step, status, detail, error FROM run_steps WHERE run_id = ? ORDER BY position', runId))
        out(`  ${s.status.padEnd(17)} ${s.step}: ${s.error ?? s.detail ?? ''}`);
      out(`Resultado: ${r.status}${r.step ? ` em ${r.step}` : ''}: ${r.detail}`);
      return r.status === 'concluido' || r.status === 'pausado' ? 0 : 1;
    }
    case 'status': {
      const store = openMarketing(ctx.config.dataDir);
      if (arg) {
        for (const s of store.all<{
          step: string;
          status: string;
          attempts: number;
          detail: string | null;
          error: string | null;
        }>(
          'SELECT step, status, attempts, detail, error FROM run_steps WHERE run_id = ? ORDER BY position',
          arg,
        ))
          out(`${s.status.padEnd(17)} ${s.step} (${s.attempts}x): ${s.error ?? s.detail ?? ''}`);
        return 0;
      }
      for (const r of store.all<{
        id: string;
        product: string;
        status: string;
        current_step: string | null;
        cost_cents: number;
        updated_at: string;
      }>(
        'SELECT id, product, status, current_step, cost_cents, updated_at FROM runs ORDER BY started_at DESC LIMIT 20',
      ))
        out(`${r.id} ${r.product} ${r.status} ${r.current_step ?? ''} custo=${r.cost_cents} ${r.updated_at}`);
      return 0;
    }
    case 'library': {
      const store = openMarketing(ctx.config.dataDir);
      const st = flag(a, 'status');
      const rows = store.all<CreativeRow>(
        `SELECT * FROM creatives WHERE product = ? ${st ? 'AND status = ?' : ''} ORDER BY kind, id`,
        ...(st ? [need(arg, '<produto>'), st] : [need(arg, '<produto>')]),
      );
      if (json) return out(JSON.stringify(rows, null, 2));
      for (const r of rows)
        out(
          `${String(r.score ?? '-').padStart(3)} ${r.status.padEnd(12)} v${r.version} ${r.kind.padEnd(11)} ${r.id}  ${r.file ?? ''}`,
        );
      return 0;
    }
    case 'score': {
      const store = openMarketing(ctx.config.dataDir);
      const c = store.creative(need(arg, '<criativo>'));
      if (!c) throw new ValidationError(`criativo não encontrado: ${arg}`);
      const brief = loadProductBrief(root, c.product);
      const comp = (loadIntel(root, c.product)?.observations ?? []).map((o) => o.hookSummary);
      const s = scoreCreative(scoreInput(c, comp), brief, {
        minScore: loadMarketingConfig(root).quality.minScore,
      });
      store.saveScore(c.id, s);
      out(`${c.id}: ${s.total}/100 → ${s.verdict}`);
      for (const k of s.criteria) out(`  ${k.id.padEnd(14)} ${String(k.score).padStart(3)}  ${k.reason}`);
      for (const v of s.violations) out(`  VIOLAÇÃO ${v}`);
      out(s.note);
      return 0;
    }
    case 'approve':
    case 'archive':
    case 'reject': {
      const store = openMarketing(ctx.config.dataDir);
      const note = need(flag(a, 'note'), '--note "motivo"');
      const status: CreativeStatus =
        sub === 'approve' ? 'aprovado' : sub === 'archive' ? 'arquivado' : 'reprovado';
      store.setStatus(need(arg, '<criativo>'), status, 'luis(cli)', note);
      out(`${arg}: ${status}. Aprovado aqui = liberado para campanha em rascunho; não publica nada.`);
      return 0;
    }
    case 'export': {
      const store = openMarketing(ctx.config.dataDir);
      const slug = need(arg, '<produto>');
      const last = store.get<{ id: string }>(
        'SELECT id FROM runs WHERE product = ? ORDER BY started_at DESC LIMIT 1',
        slug,
      );
      out(exportLibrary(store, root, slug, last?.id ?? null));
      return 0;
    }
    case 'recommend': {
      const file = need(flag(a, 'file'), '--file metricas.json');
      const rows = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as PerfRow[];
      const max = Number(flag(a, 'max-cac') ?? 0);
      if (!Number.isInteger(max) || max <= 0)
        throw new ValidationError('--max-cac em centavos (inteiro > 0)');
      for (const r of recommend(rows, loadMarketingConfig(root), max))
        out(`[${r.kind}] ${r.key}: ${r.reason} | precisa: ${r.needs} (executa: não)`);
      return 0;
    }
    default:
      out(USAGE);
      return sub ? 1 : 0;
  }
}
