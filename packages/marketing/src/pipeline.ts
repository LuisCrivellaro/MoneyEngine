import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { formatById } from '../../toolkit/src/creative.ts';
import { loadProductBrief } from './brief.ts';
import { buildCampaignDraft, type CampaignDraft, submitForApproval } from './campaigns.ts';
import { blocking, checkCompliance } from './compliance.ts';
import type { MarketingConfig } from './config.ts';
import { type FrameworkPick, selectFrameworks } from './frameworks.ts';
import { analyzeIntel, type IntelFile, loadIntel, opportunities, researchLinks } from './intel.ts';
import { brandVars, renderStatic, renderVideo, scriptMarkdown } from './producer.ts';
import type { MediaTools } from './providers.ts';
import { type ScoreInput, scoreCreative } from './scoring.ts';
import type { CreativeRow, MarketingStore } from './store.ts';
import type { ContentPack, CreativeKind, Platform, ProductBrief, Stage, Targeting } from './types.ts';
import { type AbTest, planAbTest } from './variations.ts';

/**
 * Fluxo completo do sistema de anúncios em 17 passos, com estado persistido por passo,
 * retomada do ponto em que parou, log de eventos e teto de custo. Uma falha isolada (um
 * criativo que não renderiza) não derruba o passo; uma falha de passo para a execução, que
 * pode ser retomada sem refazer o que já terminou. Nada publica nem gasta.
 */

export const STEPS = [
  { key: 'produto', title: 'Identificar o produto', agent: 'orchestrator' },
  { key: 'informacoes', title: 'Recuperar informações comerciais', agent: 'orchestrator' },
  { key: 'mercado', title: 'Pesquisar o mercado', agent: 'market-researcher' },
  { key: 'concorrentes', title: 'Analisar concorrentes', agent: 'market-researcher' },
  { key: 'publico', title: 'Identificar o público-alvo', agent: 'market-researcher' },
  { key: 'estrategia', title: 'Elaborar a estratégia publicitária', agent: 'traffic-manager' },
  { key: 'canais', title: 'Selecionar os canais', agent: 'traffic-manager' },
  { key: 'copies', title: 'Produzir copies', agent: 'copywriter' },
  { key: 'conceitos', title: 'Produzir conceitos criativos', agent: 'designer' },
  { key: 'materiais', title: 'Gerar os materiais', agent: 'creative-producer' },
  { key: 'avaliacao', title: 'Avaliar a qualidade', agent: 'auditor' },
  { key: 'correcao', title: 'Corrigir materiais insuficientes', agent: 'creative-producer' },
  { key: 'variacoes', title: 'Gerar variações', agent: 'copywriter' },
  { key: 'campanhas', title: 'Organizar campanhas', agent: 'traffic-manager' },
  { key: 'rastreamento', title: 'Configurar rastreamento', agent: 'traffic-manager' },
  { key: 'testes', title: 'Preparar os testes', agent: 'traffic-manager' },
  { key: 'aprovacao', title: 'Disponibilizar para aprovação', agent: 'orchestrator' },
] as const;
export type StepKey = (typeof STEPS)[number]['key'];

export const MAX_STEP_ATTEMPTS = 3;

export interface PipelineDeps {
  rootDir: string;
  store: MarketingStore;
  config: MarketingConfig;
  tools: MediaTools;
  maxCacCents: number;
  baseUrl: string;
  conversionStatus: { ga4: string; metaPixel: string };
  /** Pede trabalho a um agente pela fila (retorna o id da tarefa). Sem ele, falta de insumo é erro. */
  requestAgent?: (agent: string, type: string, title: string, objective: string) => string;
  actor?: string;
  now?: () => Date;
}

class WaitForAgent extends Error {}

export class CostLimitError extends Error {}

/** Teto de custo por execução (configs/marketing.json). Local custa 0; pago exige teto aprovado. */
export function chargeCost(store: MarketingStore, runId: string, cents: number, cfg: MarketingConfig) {
  if (cents <= 0) return;
  const cur =
    store.get<{ cost_cents: number }>('SELECT cost_cents FROM runs WHERE id = ?', runId)?.cost_cents ?? 0;
  if (cur + cents > cfg.costs.maxCostPerRunCents)
    throw new CostLimitError(
      `teto de custo da execução: ${cur + cents} centavos passaria de ${cfg.costs.maxCostPerRunCents} (configs/marketing.json)`,
    );
  store.run('UPDATE runs SET cost_cents = cost_cents + ? WHERE id = ?', cents, runId);
}

export function createRun(store: MarketingStore, product: string, author: string, now = new Date()): string {
  const id = `run_${now.toISOString().replace(/\D/g, '').slice(0, 14)}_${crypto.randomBytes(3).toString('hex')}`;
  store.tx(() => {
    store.run(
      'INSERT INTO runs (id, product, status, current_step, started_at, updated_at, author) VALUES (?, ?, ?, ?, ?, ?, ?)',
      id,
      product,
      'pendente',
      STEPS[0].key,
      now.toISOString(),
      now.toISOString(),
      author,
    );
    for (const [i, s] of STEPS.entries())
      store.run(
        'INSERT INTO run_steps (run_id, step, position, status) VALUES (?, ?, ?, ?)',
        id,
        s.key,
        i + 1,
        'pendente',
      );
  });
  store.log(id, 'info', author, 'execucao_criada', `produto ${product}`, now);
  return id;
}

export function loadPack(rootDir: string, slug: string): ContentPack | null {
  const f = path.join(rootDir, 'products', slug, 'marketing', 'content.json');
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, 'utf8')) as ContentPack) : null;
}

const rel = (rootDir: string, f: string) => path.relative(rootDir, f).split(path.sep).join('/');

interface Ctx {
  deps: PipelineDeps;
  runId: string;
  product: string;
  now: () => Date;
  actor: string;
  kv<T>(k: string): T;
  save(k: string, v: unknown): void;
}

function kindFor(formatId: string): CreativeKind {
  const f = formatById(formatId);
  return f.height / f.width > 1.5 ? 'story' : 'static';
}

function platformFor(formatId: string): Platform {
  const p = formatById(formatId).platform.toLowerCase();
  return p.includes('tiktok')
    ? 'tiktok'
    : p.includes('google')
      ? 'google'
      : p.includes('youtube')
        ? 'youtube'
        : 'meta';
}

/** Copy de reserva, montada só com fatos da ficha, quando não há pacote de agente. */
export function templateCopies(brief: ProductBrief, picks: FrameworkPick[]): ContentPack['copies'] {
  const pain = brief.pains[0]?.value ?? brief.headline;
  const b = brief.benefits;
  const disclaimer = brief.notices[0] ?? '';
  return picks.map((p, i) => ({
    id: `modelo-${p.id}`,
    concept: 'modelo',
    framework: p.id,
    platform: 'meta' as Platform,
    stage: (['frio', 'morno', 'quente'] as Stage[])[Math.min(i, 2)] as Stage,
    headline: brief.headline,
    primaryText:
      p.id === 'pas'
        ? `${pain} ${brief.subheadline}`
        : p.id === 'fab'
          ? b
              .map((x) => `${x.title}: ${x.text}`)
              .slice(0, 3)
              .join(' ')
          : `${brief.subheadline} ${b[0] ? `${b[0].title}: ${b[0].text}` : ''}`,
    description: `${disclaimer}`.trim(),
    cta: brief.cta || 'Conheça',
  }));
}

const STEP_IMPL: Record<StepKey, (c: Ctx) => Promise<string>> = {
  async produto(c) {
    const dir = path.join(c.deps.rootDir, 'products', c.product);
    if (!fs.existsSync(path.join(dir, 'product.json')))
      throw new Error(`produto sem product.json: ${c.product}`);
    return `products/${c.product}`;
  },
  async informacoes(c) {
    const brief = loadProductBrief(c.deps.rootDir, c.product);
    c.save('brief', brief);
    return `${brief.benefits.length} benefícios, ${brief.objections.length} objeções, ${brief.pains.length} dores com fonte, ${brief.screens.length} telas reais; ${brief.publishBlockers.length} bloqueio(s) de publicação`;
  },
  async mercado(c) {
    const intel = loadIntel(c.deps.rootDir, c.product);
    const brief = c.kv<ProductBrief>('brief');
    if (!intel) {
      if (c.deps.requestAgent) {
        const t = c.deps.requestAgent(
          'market-researcher',
          'market.ads_intel',
          `Inteligência publicitária de ${brief.name}`,
          `Registrar concorrentes, anúncios observados (paráfrase, data e fonte), tendências e sinais de demanda em products/${c.product}/marketing/intel.json. Buscas: ${researchLinks(
            [brief.name],
          )
            .map((s) => s.url)
            .join(' ')}`,
        );
        throw new WaitForAgent(`aguardando market-researcher (tarefa ${t})`);
      }
      throw new Error(`sem inteligência registrada: products/${c.product}/marketing/intel.json`);
    }
    c.save('intel', intel);
    return `${intel.competitors.length} concorrentes, ${intel.observations.length} anúncios observados, ${intel.trends.length} tendências, ${intel.demandSignals.length} sinais de demanda (método: ${intel.method})`;
  },
  async concorrentes(c) {
    const intel = c.kv<IntelFile>('intel');
    const brief = c.kv<ProductBrief>('brief');
    const a = analyzeIntel(intel, c.now());
    const opps = opportunities(brief, intel, a);
    c.save('analise', a);
    c.save('oportunidades', opps);
    return `${a.competitors} concorrentes; ganchos ${JSON.stringify(a.hookTypes)}; ${opps.length} oportunidade(s) de posicionamento`;
  },
  async publico(c) {
    const brief = c.kv<ProductBrief>('brief');
    const pack = loadPack(c.deps.rootDir, c.product);
    const targeting: Targeting[] =
      pack?.targeting ??
      brief.audience.for.slice(0, 3).map((a, i) => ({
        id: `publico-${i + 1}`,
        name: a,
        platform: 'meta' as Platform,
        stage: 'frio' as Stage,
        hypothesis: `Quem se reconhece em "${a}" tem o problema que o produto resolve.`,
        audience: a,
        signals: [],
        exclusions: ['compradores'],
        placements: ['Feed', 'Reels', 'Stories'],
        source: {
          ref: `products/${c.product}/sales/page.json`,
          capturedAt: c.now().toISOString().slice(0, 10),
          kind: 'hipotese' as const,
        },
      }));
    c.save('publico', targeting);
    return `${targeting.length} proposta(s) de segmentação (${pack ? `pacote de ${pack.author}` : 'derivadas da página'})`;
  },
  async estrategia(c) {
    const brief = c.kv<ProductBrief>('brief');
    const a = c.kv<ReturnType<typeof analyzeIntel>>('analise');
    const stages: Stage[] = ['frio', 'morno', 'quente'];
    const kinds: CreativeKind[] = ['static', 'reel', 'carousel'];
    const plan = stages.map((stage) => ({
      stage,
      byKind: kinds.map((kind) => ({
        kind,
        ...selectFrameworks(brief, { stage, kind, platform: 'meta', competitorsKnown: a.competitors }),
      })),
    }));
    c.save('estrategia', {
      positioning: brief.headline,
      differentiators: brief.differentiators.map((d) => d.value),
      frameworks: plan,
      opportunities: c.kv('oportunidades'),
    });
    const used = new Set(plan.flatMap((p) => p.byKind.flatMap((k) => k.picks.map((x) => x.id))));
    return `frameworks escolhidos por estágio e formato: ${[...used].join(', ')}`;
  },
  async canais(c) {
    const pack = loadPack(c.deps.rootDir, c.product);
    const fromFormats = new Set<Platform>((pack?.statics ?? []).flatMap((s) => s.formats.map(platformFor)));
    for (const v of pack?.videos ?? []) fromFormats.add(v.platform);
    if (pack?.campaign) fromFormats.add(pack.campaign.platform);
    if (!fromFormats.size) fromFormats.add('meta');
    const channels = [...fromFormats].map((p) => ({
      platform: p,
      role:
        p === pack?.campaign?.platform
          ? 'principal (campanha de teste em rascunho)'
          : 'criativos prontos; campanha futura',
    }));
    c.save('canais', channels);
    return channels.map((x) => `${x.platform}: ${x.role}`).join('; ');
  },
  async copies(c) {
    const brief = c.kv<ProductBrief>('brief');
    const pack = loadPack(c.deps.rootDir, c.product);
    let copies = pack?.copies;
    let origin = pack ? `pacote:${pack.author}` : 'modelo-deterministico';
    if (!copies?.length) {
      const picks = selectFrameworks(brief, {
        stage: 'frio',
        kind: 'copy',
        platform: 'meta',
        competitorsKnown: 1,
        limit: 3,
      }).picks;
      copies = templateCopies(brief, picks);
      origin = 'modelo-deterministico';
    }
    for (const cp of copies) {
      const text = [
        cp.primaryText,
        `Título: ${cp.headline}`,
        `Descrição: ${cp.description}`,
        `CTA: ${cp.cta}`,
      ].join('\n\n');
      c.deps.store.upsertCreative(
        {
          id: `${c.product}/${cp.id}`,
          product: c.product,
          kind: 'copy',
          platform: cp.platform,
          format: null,
          concept: cp.concept,
          title: cp.headline,
          file: null,
          text,
          meta: JSON.stringify({
            hook: cp.primaryText.split(/(?<=[.?!])\s/)[0],
            headline: cp.headline,
            body: `${cp.primaryText}\n${cp.description}`,
            cta: cp.cta,
            framework: cp.framework,
            stage: cp.stage,
          }),
          cost_cents: 0,
          origin,
          run_id: c.runId,
        },
        c.actor,
      );
    }
    c.save('headlines', pack?.headlines ?? []);
    c.save('hooks', pack?.hooks ?? []);
    return `${copies.length} copies, ${pack?.headlines.length ?? 0} headlines, ${pack?.hooks.length ?? 0} hooks (${origin})`;
  },
  async conceitos(c) {
    const pack = loadPack(c.deps.rootDir, c.product);
    const concepts = pack?.concepts ?? [];
    c.save('conceitos', concepts);
    if (!concepts.length && c.deps.requestAgent) {
      const t = c.deps.requestAgent(
        'designer',
        'design.creative_direction',
        `Conceitos criativos de ${c.product}`,
        'Definir conceitos, direção de arte, formatos e storyboards.',
      );
      throw new WaitForAgent(`aguardando designer (tarefa ${t})`);
    }
    return `${concepts.length} conceito(s): ${concepts.map((x) => x.name).join('; ')}`;
  },
  async materiais(c) {
    const brief = c.kv<ProductBrief>('brief');
    const pack = loadPack(c.deps.rootDir, c.product);
    if (!pack) return 'sem pacote de conteúdo: só copies de modelo (nada para renderizar)';
    const root = c.deps.rootDir;
    const outDir = path.join(root, 'products', c.product, 'marketing', 'assets');
    const colors = brandVars(brief);
    let ok = 0;
    let failed = 0;
    const fail = (id: string, e: unknown) => {
      failed++;
      c.deps.store.log(
        c.runId,
        'erro',
        c.actor,
        'render_falhou',
        `${id}: ${(e as Error).message}`.slice(0, 500),
      );
    };
    for (const s of pack.statics) {
      for (const fmt of s.formats) {
        const id = `${c.product}/${s.id}--${fmt}`;
        try {
          chargeCost(c.deps.store, c.runId, 0, c.deps.config);
          const out = path.join(outDir, `${s.id}--${fmt}.png`);
          const r = await renderStatic({
            rootDir: root,
            brief,
            template: s.template,
            vars: s.vars,
            formatId: fmt,
            screen: s.screen,
            out,
            tools: c.deps.tools,
          });
          c.deps.store.upsertCreative(
            {
              id,
              product: c.product,
              kind: kindFor(fmt),
              platform: platformFor(fmt),
              format: fmt,
              concept: s.concept,
              title: s.vars.headline ?? s.id,
              file: rel(root, r.file),
              text: Object.entries(s.vars)
                .map(([k, v]) => `${k}: ${v}`)
                .join('\n'),
              meta: JSON.stringify({
                hook: s.vars.tag,
                headline: s.vars.headline,
                body: [s.vars.sub, s.vars.leftNote, s.vars.rightNote, s.vars.foot].filter(Boolean).join('\n'),
                cta: s.vars.cta,
                onScreen: [s.vars.headline, s.vars.sub].filter(Boolean),
                colors: { fg: colors.ink, bg: colors.bg },
                size: { width: r.width, height: r.height },
                usesRealScreen: Boolean(s.screen),
                template: s.template,
                packId: s.id,
              }),
              cost_cents: 0,
              origin: `pacote:${pack.author}; render local (Playwright)`,
              run_id: c.runId,
            },
            c.actor,
          );
          ok++;
        } catch (e) {
          if (e instanceof CostLimitError) throw e;
          fail(id, e);
        }
      }
    }
    if (pack.carousel) {
      const id = `${c.product}/${pack.carousel.id}`;
      try {
        const files: string[] = [];
        for (const [i, sl] of pack.carousel.slides.entries()) {
          const out = path.join(outDir, `${pack.carousel.id}-${i + 1}.png`);
          await renderStatic({
            rootDir: root,
            brief,
            template: 'slide',
            vars: {
              kicker: `${i + 1}/${pack.carousel.slides.length}`,
              headline: sl.title,
              sub: sl.body,
              foot: brief.notices.join(' '),
            },
            formatId: 'carousel-portrait',
            screen: sl.screen,
            out,
            tools: c.deps.tools,
          });
          files.push(rel(root, out));
        }
        const slides = pack.carousel.slides;
        c.deps.store.upsertCreative(
          {
            id,
            product: c.product,
            kind: 'carousel',
            platform: 'meta',
            format: 'carousel-portrait',
            concept: pack.carousel.concept,
            title: slides[0]?.title ?? pack.carousel.id,
            file: files[0] ?? null,
            text: slides.map((s, i) => `${i + 1}. ${s.title}\n${s.body}`).join('\n\n'),
            meta: JSON.stringify({
              hook: slides[0]?.title,
              headline: slides[0]?.title,
              body: slides.map((s) => s.body).join('\n'),
              cta: slides.at(-1)?.title,
              onScreen: slides.map((s) => s.title),
              colors: { fg: colors.ink, bg: colors.bg },
              size: { width: 1080, height: 1350 },
              usesRealScreen: slides.some((s) => s.screen),
              files,
            }),
            cost_cents: 0,
            origin: `pacote:${pack.author}; render local (Playwright)`,
            run_id: c.runId,
          },
          c.actor,
        );
        ok++;
      } catch (e) {
        fail(id, e);
      }
    }
    for (const v of pack.videos) {
      const id = `${c.product}/${v.id}`;
      const md = path.join(outDir, `${v.id}.md`);
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(md, scriptMarkdown(v), 'utf8');
      const total = v.scenes.reduce((a, s) => a + s.seconds, 0);
      const base = {
        hook: v.scenes[0]?.onScreen,
        headline: v.title,
        body: `${v.scenes.map((s) => s.voice).join(' ')}\n${v.disclosure}`,
        cta: v.scenes.at(-1)?.onScreen,
        onScreen: v.scenes.map((s) => s.onScreen),
        firstSceneSec: v.scenes[0]?.seconds,
        hasVisualDirection: true,
        usesRealScreen: Boolean(v.screens?.length),
        disclosure: v.disclosure,
        script: rel(root, md),
      };
      if (v.kind === 'ugc') {
        c.deps.store.upsertCreative(
          {
            id,
            product: c.product,
            kind: 'ugc_script',
            platform: v.platform,
            format: null,
            concept: v.concept,
            title: v.title,
            file: rel(root, md),
            text: scriptMarkdown(v),
            meta: JSON.stringify({
              ...base,
              durationSec: total,
              rendered: false,
              notRenderedWhy:
                'UGC exige pessoa real usando o app, contrato e divulgação de parceria (decisão do Luis).',
            }),
            cost_cents: 0,
            origin: `pacote:${pack.author}`,
            run_id: c.runId,
          },
          c.actor,
        );
        ok++;
        continue;
      }
      try {
        const r = await renderVideo({
          rootDir: root,
          brief,
          script: v,
          formatId: 'meta-stories-reels',
          outDir: path.join(outDir, 'video'),
          tools: c.deps.tools,
        });
        c.deps.store.upsertCreative(
          {
            id,
            product: c.product,
            kind: v.platform === 'tiktok' ? 'tiktok' : 'reel',
            platform: v.platform,
            format: 'meta-stories-reels',
            concept: v.concept,
            title: v.title,
            file: rel(root, r.file),
            text: scriptMarkdown(v),
            meta: JSON.stringify({
              ...base,
              durationSec: r.durationSec,
              size: { width: r.width, height: r.height },
              colors: { fg: colors.ink, bg: colors.bg },
              srt: rel(root, r.srt),
              frames: r.frames.map((f) => rel(root, f)),
              rendered: true,
              voice: 'sintética (Microsoft Maria, Windows), identificada',
            }),
            cost_cents: 0,
            origin: `pacote:${pack.author}; render local (Playwright + FFmpeg + voz do Windows)`,
            run_id: c.runId,
          },
          c.actor,
        );
        ok++;
      } catch (e) {
        // Falha isolada: o roteiro fica na biblioteca, sem vídeo, para regenerar depois.
        c.deps.store.upsertCreative(
          {
            id,
            product: c.product,
            kind: 'video_script',
            platform: v.platform,
            format: null,
            concept: v.concept,
            title: v.title,
            file: rel(root, md),
            text: scriptMarkdown(v),
            meta: JSON.stringify({
              ...base,
              durationSec: total,
              rendered: false,
              notRenderedWhy: (e as Error).message.slice(0, 200),
            }),
            cost_cents: 0,
            origin: `pacote:${pack.author}`,
            run_id: c.runId,
          },
          c.actor,
        );
        fail(id, e);
      }
    }
    if (!ok && failed) throw new Error(`nenhum material gerado (${failed} falhas)`);
    return `${ok} material(is) gerado(s)${failed ? `, ${failed} falha(s) isolada(s) registradas` : ''}`;
  },
  async avaliacao(c) {
    const brief = c.kv<ProductBrief>('brief');
    const intel = c.kv<IntelFile | null>('intel');
    const competitorTexts = (intel?.observations ?? []).map((o) => o.hookSummary);
    const rows = c.deps.store.all<CreativeRow>(
      "SELECT * FROM creatives WHERE run_id = ? AND status NOT IN ('arquivado', 'aprovado')",
      c.runId,
    );
    const tally = { aprovado: 0, corrigir: 0, reprovado: 0 };
    for (const r of rows) {
      const s = scoreCreative(scoreInput(r, competitorTexts), brief, {
        minScore: c.deps.config.quality.minScore,
      });
      c.deps.store.saveScore(r.id, s, c.now());
      tally[s.verdict]++;
    }
    return `${rows.length} avaliados: ${tally.aprovado} acima do mínimo, ${tally.corrigir} a corrigir, ${tally.reprovado} reprovados (nota mínima ${c.deps.config.quality.minScore})`;
  },
  async correcao(c) {
    const brief = c.kv<ProductBrief>('brief');
    const max = c.deps.config.quality.maxAttemptsPerCreative;
    const rows = c.deps.store.all<CreativeRow>(
      "SELECT * FROM creatives WHERE run_id = ? AND status = 'corrigir'",
      c.runId,
    );
    let fixed = 0;
    let dropped = 0;
    for (const r of rows) {
      const meta = JSON.parse(r.meta) as Record<string, unknown>;
      const v = checkCompliance(
        [meta.hook, meta.headline, meta.body, meta.cta].filter(Boolean).join('\n'),
        brief,
      );
      const missing = blocking(v).filter((x) => x.rule === 'aviso-obrigatorio');
      if (r.attempts < max && missing.length) {
        const add = brief.requiredDisclaimers
          .filter((d) => missing.some((m) => m.excerpt === d.when))
          .map((d) => d.text);
        const body = `${meta.body ?? ''}\n${add.join(' ')}`.trim();
        c.deps.store.upsertCreative(
          {
            ...r,
            text: `${r.text}\n${add.join(' ')}`,
            meta: JSON.stringify({ ...meta, body }),
            status: 'rascunho',
          },
          c.actor,
          'aviso obrigatório incluído',
        );
        const s = scoreCreative(scoreInput(c.deps.store.creative(r.id) as CreativeRow, []), brief, {
          minScore: c.deps.config.quality.minScore,
        });
        c.deps.store.saveScore(r.id, s, c.now());
        if (s.verdict === 'aprovado') {
          fixed++;
          continue;
        }
      }
      // Sem correção automática segura: descarta (reprovado) e, se houver fila, pede nova versão ao agente.
      c.deps.store.setStatus(
        r.id,
        'reprovado',
        c.actor,
        `nota ${r.score} abaixo do mínimo ou sem correção automática`,
        c.now(),
      );
      if (c.deps.requestAgent && r.attempts < max)
        c.deps.requestAgent(
          'copywriter',
          'copy.ad',
          `Refazer criativo ${r.id}`,
          `Nota ${r.score}: ${r.score_json?.slice(0, 300)}`,
        );
      dropped++;
    }
    return `${fixed} corrigido(s) automaticamente, ${dropped} reprovado(s) (limite de ${max} tentativas por criativo)`;
  },
  async variacoes(c) {
    const pack = loadPack(c.deps.rootDir, c.product);
    const cfg = c.deps.config;
    const tests: AbTest[] = [];
    const skipped: string[] = [];
    for (const t of (pack?.abTests ?? []).slice(0, cfg.variations.maxTestsPerCampaign)) {
      const res = (pid: string) => {
        const row = c.deps.store.get<CreativeRow>(
          "SELECT * FROM creatives WHERE product = ? AND (id = ? OR id LIKE ?) AND status NOT IN ('reprovado', 'arquivado') ORDER BY id LIMIT 1",
          c.product,
          `${c.product}/${pid}`,
          `${c.product}/${pid}--%`,
        );
        if (!row) throw new Error(`teste A/B: criativo ${pid} não existe ou foi reprovado`);
        const m = JSON.parse(row.meta) as Record<string, string>;
        const value =
          t.variable === 'hook'
            ? (m.hook ?? row.title)
            : t.variable === 'cta'
              ? (m.cta ?? row.title)
              : row.title;
        return { creativeId: row.id, value };
      };
      try {
        tests.push(
          planAbTest(
            {
              product: c.product,
              platform: t.platform,
              variable: t.variable,
              control: res(t.control),
              challengers: t.challengers.map(res),
              hypothesis: t.hypothesis,
              objective: t.objective,
              audience: t.audience,
              now: c.now(),
            },
            cfg,
          ),
        );
      } catch (e) {
        // Falha isolada: só esse teste fica fora, com registro.
        skipped.push(`${t.control}: ${(e as Error).message}`);
        c.deps.store.log(c.runId, 'aviso', c.actor, 'teste_ab_fora', (e as Error).message);
      }
    }
    const total = tests.reduce((a, t) => a + t.arms.length, 0);
    if (total > cfg.variations.maxVariationsPerRun)
      throw new Error(`${total} variações passam do limite de ${cfg.variations.maxVariationsPerRun}`);
    c.deps.store.tx(() => {
      for (const t of tests) {
        c.deps.store.run(
          'INSERT OR REPLACE INTO ab_tests (id, product, json, created_at) VALUES (?, ?, ?, ?)',
          t.id,
          c.product,
          JSON.stringify(t),
          c.now().toISOString(),
        );
        for (const v of t.arms)
          c.deps.store.run(
            'INSERT OR REPLACE INTO variations (id, product, test_id, json, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            v.id,
            c.product,
            t.id,
            JSON.stringify(v),
            v.status,
            v.createdAt,
          );
      }
    });
    c.save(
      'testes',
      tests.map((t) => t.id),
    );
    return `${tests.length} teste(s) A/B, ${total} variações (uma variável por teste)${skipped.length ? `; fora: ${skipped.join('; ')}` : ''}`;
  },
  async campanhas(c) {
    const brief = c.kv<ProductBrief>('brief');
    const pack = loadPack(c.deps.rootDir, c.product);
    if (!pack?.campaign) return 'sem estrutura de campanha no pacote';
    const targeting = c.kv<Targeting[]>('publico');
    const testIds = c.kv<string[]>('testes');
    const tests = testIds.map(
      (id) =>
        JSON.parse(
          c.deps.store.get<{ json: string }>('SELECT json FROM ab_tests WHERE id = ?', id)?.json ?? '{}',
        ) as AbTest,
    );
    const skipped: string[] = [];
    const adsets = pack.campaign.adsets
      .map((s) => {
        const t = targeting.find((x) => x.id === s.targeting);
        if (!t) throw new Error(`campanha: segmentação ${s.targeting} não existe`);
        const ads = s.ads.flatMap((a) => {
          const row = c.deps.store.get<CreativeRow>(
            'SELECT * FROM creatives WHERE product = ? AND (id = ? OR id LIKE ?) ORDER BY id LIMIT 1',
            c.product,
            `${c.product}/${a.creative}`,
            `${c.product}/${a.creative}--%`,
          );
          if (!row || row.status === 'reprovado' || row.status === 'arquivado') {
            skipped.push(a.creative);
            return [];
          }
          return [
            { creativeId: row.id, copyId: a.copy ? `${c.product}/${a.copy}` : null, content: a.creative },
          ];
        });
        return { targeting: t, ads };
      })
      .filter((s) => s.ads.length);
    const draft = submitForApproval(
      buildCampaignDraft({
        brief,
        platform: pack.campaign.platform,
        objective: pack.campaign.objective,
        baseUrl: c.deps.baseUrl,
        campaignSlug: pack.campaign.slug,
        adsets,
        maxCacCents: c.deps.maxCacCents,
        conversionStatus: c.deps.conversionStatus,
        tests,
        remarketing: pack.remarketing.audiences.map((a) => `${a.name}: ${a.rule} (${a.windowDays} dias)`),
        hypotheses: pack.campaign.hypotheses,
        now: c.now(),
      }),
    );
    const now = c.now().toISOString();
    c.deps.store.run(
      'INSERT INTO campaigns (id, product, platform, name, status, json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, status = excluded.status, updated_at = excluded.updated_at',
      draft.id,
      c.product,
      draft.platform,
      draft.name,
      'rascunho',
      JSON.stringify({ ...draft, status: 'rascunho' }),
      now,
      now,
    );
    c.save('campanha', draft.id);
    c.save('remarketing', pack.remarketing);
    return `campanha ${draft.name}: ${draft.adsets.length} conjunto(s), ${draft.adsets.reduce((a, s) => a + s.ads.length, 0)} anúncio(s), orçamento PROPOSTO ${draft.budget.plannedTotalCents} centavos${skipped.length ? `; fora por reprovação: ${skipped.join(', ')}` : ''}`;
  },
  async rastreamento(c) {
    const id = c.kv<string | null>('campanha');
    if (!id) return 'sem campanha';
    const draft = JSON.parse(
      c.deps.store.get<{ json: string }>('SELECT json FROM campaigns WHERE id = ?', id)?.json ?? '{}',
    ) as CampaignDraft;
    const bad: string[] = [];
    for (const s of draft.adsets)
      for (const a of s.ads) {
        const u = new URL(a.url);
        for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'])
          if (!u.searchParams.get(k)) bad.push(`${a.name}:${k}`);
      }
    if (bad.length) throw new Error(`UTMs incompletas: ${bad.join(', ')}`);
    c.save('rastreamento', draft.tracking);
    return `UTMs completas em todos os anúncios; eventos: ${draft.tracking.events.map((e) => `${e.name} (${e.status})`).join('; ')}`;
  },
  async testes(c) {
    const ids = c.kv<string[]>('testes');
    return ids.length
      ? `${ids.length} teste(s) ligados à campanha com regra de decisão e de parada`
      : 'nenhum teste planejado';
  },
  async aprovacao(c) {
    const id = c.kv<string | null>('campanha');
    if (id) {
      const row = c.deps.store.get<{ json: string }>('SELECT json FROM campaigns WHERE id = ?', id);
      const draft = JSON.parse(row?.json ?? '{}') as CampaignDraft;
      c.deps.store.run(
        'UPDATE campaigns SET status = ?, json = ?, updated_at = ? WHERE id = ?',
        'aguardando_aprovacao',
        JSON.stringify({ ...draft, status: 'aguardando_aprovacao' }),
        c.now().toISOString(),
        id,
      );
    }
    const file = exportLibrary(c.deps.store, c.deps.rootDir, c.product, c.runId);
    return `campanha aguardando aprovação do Luis (nada publicado); biblioteca exportada em ${file}`;
  },
};

export function scoreInput(r: CreativeRow, competitorTexts: string[]): ScoreInput {
  const m = JSON.parse(r.meta) as Record<string, unknown>;
  return {
    kind: r.kind as CreativeKind,
    platform: r.platform as Platform,
    size: (m.size as ScoreInput['size']) ?? null,
    hook: m.hook as string | undefined,
    headline: m.headline as string | undefined,
    body: m.body as string | undefined,
    cta: m.cta as string | undefined,
    onScreen: m.onScreen as string[] | undefined,
    colors: m.colors as ScoreInput['colors'],
    durationSec: m.durationSec as number | undefined,
    firstSceneSec: m.firstSceneSec as number | undefined,
    usesRealScreen: Boolean(m.usesRealScreen),
    hasVisualDirection: Boolean(m.hasVisualDirection),
    competitorTexts,
  };
}

/** Executa (ou retoma) uma execução até terminar, falhar ou esperar um agente. */
export async function runPipeline(deps: PipelineDeps, runId: string, opts: { until?: StepKey } = {}) {
  const store = deps.store;
  const now = deps.now ?? (() => new Date());
  const actor = deps.actor ?? 'sistema';
  const run = store.get<{ product: string; status: string }>(
    'SELECT product, status FROM runs WHERE id = ?',
    runId,
  );
  if (!run) throw new Error(`execução não encontrada: ${runId}`);
  const kvKey = (k: string) => `run:${runId}:${k}`;
  const ctx: Ctx = {
    deps,
    runId,
    product: run.product,
    now,
    actor,
    kv: <T>(k: string) => {
      const v = store.getKv<T>(kvKey(k));
      if (v === null) throw new Error(`estado ausente: ${k} (passo anterior não concluído)`);
      return v;
    },
    save: (k, v) => store.setKv(kvKey(k), v, now()),
  };
  const steps = store.all<{ step: StepKey; status: string; attempts: number }>(
    'SELECT step, status, attempts FROM run_steps WHERE run_id = ? ORDER BY position',
    runId,
  );
  for (const s of steps) {
    if (s.status === 'concluido') continue;
    if (s.attempts >= MAX_STEP_ATTEMPTS) {
      store.run(
        "UPDATE runs SET status = 'falhou', error = ?, updated_at = ? WHERE id = ?",
        `passo ${s.step}: limite de ${MAX_STEP_ATTEMPTS} tentativas`,
        now().toISOString(),
        runId,
      );
      return {
        status: 'falhou' as const,
        step: s.step,
        detail: 'limite de tentativas: intervenção necessária',
      };
    }
    store.run(
      "UPDATE runs SET status = 'executando', current_step = ?, updated_at = ? WHERE id = ?",
      s.step,
      now().toISOString(),
      runId,
    );
    store.run(
      "UPDATE run_steps SET status = 'executando', attempts = attempts + 1, started_at = ?, error = NULL WHERE run_id = ? AND step = ?",
      now().toISOString(),
      runId,
      s.step,
    );
    try {
      const detail = await STEP_IMPL[s.step](ctx);
      store.run(
        "UPDATE run_steps SET status = 'concluido', finished_at = ?, detail = ? WHERE run_id = ? AND step = ?",
        now().toISOString(),
        detail.slice(0, 1000),
        runId,
        s.step,
      );
      store.log(runId, 'info', actor, `passo_${s.step}`, detail);
    } catch (e) {
      const waiting = e instanceof WaitForAgent;
      const status = waiting ? 'aguardando_agente' : 'falhou';
      const msg = (e as Error).message.slice(0, 500);
      store.run(
        'UPDATE run_steps SET status = ?, error = ?, finished_at = ? WHERE run_id = ? AND step = ?',
        status,
        msg,
        now().toISOString(),
        runId,
        s.step,
      );
      if (waiting)
        store.run(
          'UPDATE run_steps SET attempts = attempts - 1 WHERE run_id = ? AND step = ?',
          runId,
          s.step,
        );
      store.run(
        'UPDATE runs SET status = ?, error = ?, updated_at = ? WHERE id = ?',
        status,
        msg,
        now().toISOString(),
        runId,
      );
      store.log(runId, waiting ? 'aviso' : 'erro', actor, `passo_${s.step}_${status}`, msg);
      return { status, step: s.step, detail: msg };
    }
    if (opts.until === s.step) {
      store.run(
        "UPDATE runs SET status = 'pausado', updated_at = ? WHERE id = ?",
        now().toISOString(),
        runId,
      );
      return { status: 'pausado' as const, step: s.step, detail: 'parado a pedido' };
    }
  }
  store.run(
    "UPDATE runs SET status = 'concluido', error = NULL, current_step = NULL, updated_at = ? WHERE id = ?",
    now().toISOString(),
    runId,
  );
  return { status: 'concluido' as const, step: null, detail: 'todos os passos concluídos' };
}

/** Exporta o estado da biblioteca para o repositório (registro versionado, sem dado sensível). */
export function exportLibrary(
  store: MarketingStore,
  rootDir: string,
  product: string,
  runId: string | null,
): string {
  const kv = <T>(k: string) => (runId ? store.getKv<T>(`run:${runId}:${k}`) : null);
  const creatives = store
    .all<CreativeRow>('SELECT * FROM creatives WHERE product = ? ORDER BY kind, id', product)
    .map((r) => {
      const s = r.score_json
        ? (JSON.parse(r.score_json) as {
            verdict: string;
            criteria: { id: string; score: number }[];
            violations: string[];
          })
        : null;
      const m = JSON.parse(r.meta) as Record<string, unknown>;
      return {
        id: r.id,
        kind: r.kind,
        platform: r.platform,
        format: r.format,
        concept: r.concept,
        title: r.title,
        status: r.status,
        version: r.version,
        file: r.file,
        extraFiles: [m.srt, ...((m.files as string[]) ?? [])].filter(Boolean),
        rendered: m.rendered ?? Boolean(r.file),
        notRenderedWhy: m.notRenderedWhy ?? null,
        score: r.score,
        verdict: s?.verdict ?? null,
        criteria: s?.criteria.map((x) => `${x.id}:${x.score}`) ?? [],
        violations: s?.violations ?? [],
        costCents: r.cost_cents,
        origin: r.origin,
      };
    });
  const out = {
    product,
    exportedAt: new Date().toISOString(),
    run: runId,
    note: 'Gerado por me marketing run. Nada publicado; campanhas em rascunho aguardando o Luis. Notas são heurísticas, não previsão de vendas.',
    steps: runId
      ? store.all(
          'SELECT step, status, attempts, detail, error FROM run_steps WHERE run_id = ? ORDER BY position',
          runId,
        )
      : [],
    strategy: kv('estrategia'),
    opportunities: kv('oportunidades'),
    channels: kv('canais'),
    concepts: kv('conceitos'),
    headlines: kv('headlines'),
    hooks: kv('hooks'),
    targeting: kv('publico'),
    remarketing: kv('remarketing'),
    creatives,
    tests: store
      .all<{ json: string }>('SELECT json FROM ab_tests WHERE product = ?', product)
      .map((r) => JSON.parse(r.json)),
    campaigns: store
      .all<{ json: string; status: string }>('SELECT json, status FROM campaigns WHERE product = ?', product)
      .map((r) => ({ ...JSON.parse(r.json), status: r.status })),
    costCents:
      store.all<{ n: number }>(
        'SELECT COALESCE(SUM(cost_cents), 0) n FROM creatives WHERE product = ?',
        product,
      )[0]?.n ?? 0,
  };
  const file = path.join(rootDir, 'products', product, 'marketing', 'library.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
  return rel(rootDir, file);
}
