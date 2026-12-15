import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  CostLimitError,
  chargeCost,
  createRun,
  DEFAULT_MARKETING_CONFIG,
  MAX_STEP_ATTEMPTS,
  MarketingStore,
  type MediaTools,
  type PipelineDeps,
  runPipeline,
  STEPS,
} from '../src/index.ts';

/**
 * Fluxo de 17 passos com ferramentas de mídia falsas (sem navegador, FFmpeg nem voz), sobre uma
 * cópia dos dados reais da Calda num diretório temporário.
 */

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const SLUG = 'b01-confeitaria';

function sandbox(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'me-pipe-'));
  const src = path.join(ROOT, 'products', SLUG);
  const dst = path.join(tmp, 'products', SLUG);
  for (const f of [
    'product.json',
    'commerce.json',
    'sales/page.json',
    'design/tokens.css',
    'marketing/brief.json',
    'marketing/intel.json',
    'marketing/content.json',
    'demo/01-onboarding.png',
    'demo/02-insumos.png',
    'demo/03-ficha-tecnica.png',
    'demo/04-precos.png',
  ]) {
    fs.mkdirSync(path.dirname(path.join(dst, f)), { recursive: true });
    fs.copyFileSync(path.join(src, f), path.join(dst, f));
  }
  fs.cpSync(
    path.join(ROOT, 'assets', 'creative-templates', 'marketing'),
    path.join(tmp, 'assets', 'creative-templates', 'marketing'),
    { recursive: true },
  );
  return tmp;
}

function fakeTools(fail: (out: string) => boolean = () => false) {
  const calls = { png: 0, voice: 0, video: 0 };
  const tools: MediaTools = {
    async renderPng(html, out) {
      if (fail(out)) throw new Error('render falhou (simulado)');
      assert.ok(!html.includes('{{'), 'template sem marcador pendente');
      calls.png++;
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, 'png');
      return out;
    },
    async narrate(_t, out) {
      calls.voice++;
      fs.writeFileSync(out, 'wav');
      return out;
    },
    async slideshow(o) {
      if (fail(o.out)) throw new Error('vídeo falhou (simulado)');
      calls.video++;
      fs.writeFileSync(o.out, 'mp4');
      return o.out;
    },
    async duration() {
      return 24;
    },
  };
  return { tools, calls };
}

function deps(
  root: string,
  store: MarketingStore,
  tools: MediaTools,
  extra: Partial<PipelineDeps> = {},
): PipelineDeps {
  return {
    rootDir: root,
    store,
    config: DEFAULT_MARKETING_CONFIG,
    tools,
    maxCacCents: 3279,
    baseUrl: 'https://exemplo.test',
    conversionStatus: { ga4: 'pending', metaPixel: 'pending' },
    actor: 'teste',
    ...extra,
  };
}

describe('fluxo de 17 passos', () => {
  it('tem os 17 passos pedidos, na ordem', () => {
    assert.equal(STEPS.length, 17);
    assert.equal(STEPS[0]?.key, 'produto');
    assert.equal(STEPS.at(-1)?.key, 'aprovacao');
  });

  it('roda tudo, gera materiais, campanha em rascunho aguardando aprovação e biblioteca exportada', async () => {
    const root = sandbox();
    const store = new MarketingStore(':memory:');
    const { tools, calls } = fakeTools();
    const id = createRun(store, SLUG, 'teste');
    const r = await runPipeline(deps(root, store, tools), id);
    assert.equal(r.status, 'concluido', r.detail);
    assert.ok(calls.png >= 8 + 5, 'estáticos e carrossel renderizados');
    assert.equal(calls.video, 3, '3 vídeos renderizados; UGC não');
    const kinds = store.all<{ kind: string; n: number }>(
      'SELECT kind, COUNT(*) n FROM creatives GROUP BY kind',
    );
    const n = (k: string) => kinds.find((x) => x.kind === k)?.n ?? 0;
    assert.equal(n('copy'), 5);
    assert.equal(n('ugc_script'), 3);
    assert.ok(n('static') + n('story') >= 5);
    const camp = store.get<{ status: string; json: string }>('SELECT status, json FROM campaigns');
    assert.equal(camp?.status, 'aguardando_aprovacao');
    assert.equal(JSON.parse(camp?.json ?? '{}').budget.status, 'proposta_nao_aprovada');
    assert.equal(store.all('SELECT * FROM ab_tests').length, 3);
    const lib = JSON.parse(
      fs.readFileSync(path.join(root, 'products', SLUG, 'marketing', 'library.json'), 'utf8'),
    );
    assert.ok(lib.creatives.length >= 15);
    assert.ok(lib.creatives.every((c: { origin: string }) => c.origin));
    assert.equal(lib.costCents, 0);
  });

  it('falha isolada de um criativo não derruba o fluxo', async () => {
    const root = sandbox();
    const store = new MarketingStore(':memory:');
    const { tools } = fakeTools((out) => out.includes('e3-fatia') || out.includes('v3-tres-jeitos.mp4'));
    const id = createRun(store, SLUG, 'teste');
    const r = await runPipeline(deps(root, store, tools), id);
    assert.equal(r.status, 'concluido', r.detail);
    assert.equal(store.creative(`${SLUG}/e3-fatia--meta-feed-square`), undefined);
    const v3 = store.creative(`${SLUG}/v3-tres-jeitos`);
    assert.equal(v3?.kind, 'video_script', 'vídeo que falhou fica como roteiro');
    assert.ok(store.all("SELECT * FROM events WHERE action = 'render_falhou'").length >= 2);
  });

  it('pausa, espera agente sem gastar tentativa e retoma de onde parou', async () => {
    const root = sandbox();
    const intel = path.join(root, 'products', SLUG, 'marketing', 'intel.json');
    const saved = fs.readFileSync(intel, 'utf8');
    fs.rmSync(intel);
    const store = new MarketingStore(':memory:');
    const { tools } = fakeTools();
    const asked: string[] = [];
    const d = deps(root, store, tools, {
      requestAgent: (agent, type) => {
        asked.push(`${agent}:${type}`);
        return 'task_x';
      },
    });
    const id = createRun(store, SLUG, 'teste');
    const p = await runPipeline(d, id, { until: 'informacoes' });
    assert.equal(p.status, 'pausado');
    const w = await runPipeline(d, id);
    assert.equal(w.status, 'aguardando_agente');
    assert.equal(w.step, 'mercado');
    assert.deepEqual(asked, ['market-researcher:market.ads_intel']);
    const st = store.get<{ attempts: number }>(
      "SELECT attempts FROM run_steps WHERE run_id = ? AND step = 'mercado'",
      id,
    );
    assert.equal(st?.attempts, 0);
    fs.writeFileSync(intel, saved);
    const done = await runPipeline(d, id);
    assert.equal(done.status, 'concluido', done.detail);
    const first = store.get<{ attempts: number }>(
      "SELECT attempts FROM run_steps WHERE run_id = ? AND step = 'produto'",
      id,
    );
    assert.equal(first?.attempts, 1, 'passo concluído não é refeito');
  });

  it('para no limite de tentativas por passo (sem laço infinito)', async () => {
    const root = sandbox();
    fs.rmSync(path.join(root, 'products', SLUG, 'marketing', 'intel.json'));
    const store = new MarketingStore(':memory:');
    const { tools } = fakeTools();
    const id = createRun(store, SLUG, 'teste');
    for (let i = 0; i < MAX_STEP_ATTEMPTS; i++)
      assert.equal((await runPipeline(deps(root, store, tools), id)).status, 'falhou');
    const last = await runPipeline(deps(root, store, tools), id);
    assert.equal(last.status, 'falhou');
    assert.match(last.detail, /limite/);
  });
});

describe('teto de custo', () => {
  it('local custa zero; qualquer custo acima do teto aprovado é recusado', () => {
    const store = new MarketingStore(':memory:');
    const id = createRun(store, SLUG, 'teste');
    chargeCost(store, id, 0, DEFAULT_MARKETING_CONFIG);
    assert.throws(() => chargeCost(store, id, 1, DEFAULT_MARKETING_CONFIG), CostLimitError);
    const cfg = {
      ...DEFAULT_MARKETING_CONFIG,
      costs: { ...DEFAULT_MARKETING_CONFIG.costs, maxCostPerRunCents: 100 },
    };
    chargeCost(store, id, 60, cfg);
    assert.throws(() => chargeCost(store, id, 60, cfg), CostLimitError);
    assert.equal(
      store.get<{ cost_cents: number }>('SELECT cost_cents FROM runs WHERE id = ?', id)?.cost_cents,
      60,
    );
  });
});
