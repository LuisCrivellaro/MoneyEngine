import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  analyzeIntel,
  blocking,
  buildCampaignDraft,
  type CampaignDraft,
  checkCompliance,
  contrast,
  DEFAULT_MARKETING_CONFIG,
  evaluateAbTest,
  loadIntel,
  loadProductBrief,
  MarketingStore,
  opportunities,
  type PerfRow,
  type ProductBrief,
  parseMarketingConfig,
  parseTokens,
  perfMetrics,
  planAbTest,
  publishCampaign,
  recommend,
  researchLinks,
  scoreCreative,
  selectFrameworks,
  similarity,
  type Targeting,
} from '../src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const CALDA = 'b01-confeitaria';
const cfg = DEFAULT_MARKETING_CONFIG;

function brief(over: Partial<ProductBrief> = {}): ProductBrief {
  return {
    slug: 'p-teste',
    name: 'Produto',
    description: '',
    priceCents: 4900,
    priceStatus: 'hipotese',
    currency: 'BRL',
    monetization: 'one_time',
    landingPath: '/p/p-teste/',
    checkoutUrl: null,
    headline: 'Preço certo por canal',
    subheadline: 'A taxa se divide',
    cta: 'Conheça',
    benefits: [{ title: 'Preço por canal', text: 'Balcão e delivery' }],
    features: [],
    audience: { for: ['Confeiteira que vende por delivery'], notFor: [] },
    icp: null,
    pains: [{ value: 'A taxa come a margem', source: { ref: 'x', capturedAt: '2026-12-13', kind: 'fato' } }],
    desires: [],
    objections: [
      { q: 'a', a: 'b' },
      { q: 'c', a: 'd' },
      { q: 'e', a: 'f' },
    ],
    differentiators: [],
    forbiddenClaims: ['mais lucro', 'sincroniza entre aparelhos'],
    requiredDisclaimers: [{ when: 'iFood', text: 'Não afiliado ao iFood' }],
    notices: ['Não afiliado ao iFood.'],
    brand: {
      name: 'Produto',
      colors: { paper: '#fbf6ee', ink: '#3b2418', accent: '#a3213f' },
      logoPath: null,
      faceless: true,
    },
    screens: [{ path: 'demo/04-precos.png', alt: 'tela', caption: '' }],
    guarantee: '7 dias',
    publishBlockers: [],
    sources: [],
    ...over,
  };
}

const target: Targeting = {
  id: 't1',
  name: 'Confeitaria',
  platform: 'meta',
  stage: 'frio',
  hypothesis: 'Quem se interessa por confeitaria inclui quem vende.',
  audience: 'Brasil 20-55',
  signals: ['confeitaria'],
  exclusions: ['compradores'],
  placements: ['Feed'],
  source: { ref: 'x', capturedAt: '2026-12-13', kind: 'hipotese' },
};

describe('configuração', () => {
  it('lê configs/marketing.json do repositório e valida limites', () => {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'configs', 'marketing.json'), 'utf8'));
    const c = parseMarketingConfig(raw);
    assert.equal(c.costs.maxCostPerRunCents, 0, 'sem gasto aprovado, teto de custo é zero');
    assert.throws(() => parseMarketingConfig({ quality: { minScore: 120 } }), /minScore/);
    assert.throws(() => parseMarketingConfig({ desconhecida: 1 }), /desconhecida/);
  });
  it('não deixa desligar o bloqueio por violação de política', () => {
    assert.throws(() => parseMarketingConfig({ quality: { blockOnPolicyViolation: false } }));
  });
});

describe('conformidade', () => {
  const b = brief();
  it('bloqueia escassez, resultado inventado, depoimento e promessa proibida do produto', () => {
    const rules = (t: string) => checkCompliance(t, b).map((v) => v.rule);
    assert.ok(rules('Últimas vagas, só hoje!').includes('escassez-artificial'));
    assert.ok(rules('Veja o depoimento da Ana').includes('depoimento-falso'));
    assert.ok(rules('Tenha mais lucro todo mês').includes('promessa-proibida-do-produto'));
    assert.ok(rules('Sincroniza entre aparelhos').includes('promessa-proibida-do-produto'));
    assert.ok(rules('"Mudou minha vida" — Ana').includes('depoimento-falso'));
  });
  it('aceita negação honesta, mas não engana com pontuação', () => {
    assert.deepEqual(checkCompliance('Ele não sincroniza entre aparelhos.', b), []);
    assert.deepEqual(checkCompliance('Não vira depoimento de cliente.', b), []);
    assert.ok(checkCompliance('Não perca: últimas vagas', b).some((v) => v.rule === 'escassez-artificial'));
  });
  it('exige o aviso quando cita a marca de terceiro', () => {
    assert.ok(blocking(checkCompliance('Preço para o iFood', b)).some((v) => v.rule === 'aviso-obrigatorio'));
    assert.deepEqual(checkCompliance('Preço para o iFood. Não afiliado ao iFood.', b), []);
  });
  it('acusa marcador pendente', () => {
    assert.ok(checkCompliance('Preço: {{preco}}', b).some((v) => v.rule === 'marcador-pendente'));
  });
});

describe('frameworks', () => {
  it('escolhe no máximo 2 e exclui o que exige prova que o produto não tem', () => {
    const r = selectFrameworks(brief(), {
      stage: 'frio',
      kind: 'static',
      platform: 'meta',
      competitorsKnown: 3,
    });
    assert.ok(r.picks.length <= 2 && r.picks.length > 0);
    const story = r.excluded.find((e) => e.id === 'storytelling');
    assert.ok(story, 'storytelling sem história real fica fora');
  });
  it('sem telas reais, demonstração fica fora', () => {
    const r = selectFrameworks(brief({ screens: [] }), {
      stage: 'frio',
      kind: 'reel',
      platform: 'meta',
      competitorsKnown: 0,
    });
    assert.ok(!r.picks.some((p) => p.id === 'demo'));
    assert.ok(r.excluded.some((e) => e.id === 'demo'));
  });
});

describe('avaliação de criativos', () => {
  const b = brief();
  const good = {
    kind: 'static' as const,
    platform: 'meta' as const,
    size: { width: 1080, height: 1350 },
    hook: 'Você soma a taxa ao custo?',
    headline: 'A taxa se divide, não se soma',
    body: 'Preço por canal com a fórmula. Não afiliado ao iFood.',
    cta: 'Veja como funciona',
    onScreen: ['A taxa se divide'],
    colors: { fg: '#3b2418', bg: '#fbf6ee' },
    usesRealScreen: true,
  };
  it('nota 0-100 com justificativa e nota de que não prevê vendas', () => {
    const s = scoreCreative(good, b, { minScore: 70 });
    assert.ok(s.total >= 70 && s.total <= 100);
    assert.equal(s.verdict, 'aprovado');
    assert.ok(s.criteria.every((c) => c.reason.length > 0));
    assert.match(s.note, /não/i);
  });
  it('violação bloqueante reprova, mesmo com nota alta', () => {
    const s = scoreCreative({ ...good, body: 'Últimas vagas! Mais lucro garantido.' }, b, { minScore: 70 });
    assert.equal(s.verdict, 'reprovado');
  });
  it('aviso faltando é corrigível', () => {
    const s = scoreCreative({ ...good, body: 'Preço para o iFood.' }, b, { minScore: 70 });
    assert.equal(s.verdict, 'corrigir');
  });
  it('texto quase igual ao de concorrente é bloqueado (originalidade)', () => {
    const comp = 'Você sabe quanto lucra de verdade em cada produto do seu cardápio hoje';
    const s = scoreCreative({ ...good, hook: comp, competitorTexts: [comp] }, b, { minScore: 70 });
    assert.equal(s.verdict, 'reprovado');
    assert.ok(similarity(comp, comp) > 0.99 && similarity(comp, 'outra coisa bem diferente') < 0.2);
  });
  it('contraste WCAG calculado', () => {
    assert.ok(contrast('#000000', '#ffffff') > 20);
    assert.ok(contrast('#3b2418', '#fbf6ee') > 7);
  });
});

describe('variações A/B', () => {
  const base = {
    product: 'p',
    platform: 'meta' as const,
    variable: 'headline' as const,
    control: { creativeId: 'c1', value: 'A taxa se divide' },
    challengers: [{ creativeId: 'c2', value: 'Preço por canal' }],
    hypothesis: 'Headline educativa prende mais no público frio.',
    objective: 'CTR',
    audience: 't1',
  };
  it('planeja com todos os campos e uma variável por teste', () => {
    const t = planAbTest(base, cfg);
    assert.equal(t.arms.length, 2);
    const v = t.arms[0];
    assert.ok(v);
    for (const k of [
      'id',
      'product',
      'platform',
      'hypothesis',
      'objective',
      'audience',
      'createdAt',
      'version',
      'status',
      'baseCreative',
      'costCents',
      'metrics',
    ])
      assert.ok(k in v, `campo ${k}`);
    assert.equal(v.metrics, null, 'métrica só com dado real');
  });
  it('limita braços, exige hipótese e valores distintos', () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ creativeId: `x${i}`, value: `v${i}` }));
    assert.throws(() => planAbTest({ ...base, challengers: many }, cfg), /braços|bra/);
    assert.throws(() => planAbTest({ ...base, hypothesis: 'curta' }, cfg));
    assert.throws(() =>
      planAbTest({ ...base, challengers: [{ creativeId: 'c2', value: 'A taxa se divide' }] }, cfg),
    );
  });
  it('não declara vencedor sem amostra mínima', () => {
    const t = planAbTest(base, cfg);
    const r = evaluateAbTest(t, [
      { arm: 'A', impressions: 300, clicks: 3, conversions: 0 },
      { arm: 'B', impressions: 300, clicks: 30, conversions: 0 },
    ]);
    assert.equal(r.verdict, 'sem_dados');
    assert.equal(r.winner, null);
  });
  it('declara vencedor só com diferença significativa', () => {
    const t = planAbTest(base, cfg);
    const r = evaluateAbTest(t, [
      { arm: 'A', impressions: 20000, clicks: 200, conversions: 10 },
      { arm: 'B', impressions: 20000, clicks: 400, conversions: 10 },
    ]);
    assert.equal(r.verdict, 'vencedor');
    assert.equal(r.winner, 'B');
    const same = evaluateAbTest(t, [
      { arm: 'A', impressions: 20000, clicks: 200, conversions: 10 },
      { arm: 'B', impressions: 20000, clicks: 205, conversions: 10 },
    ]);
    assert.equal(same.verdict, 'inconclusivo');
  });
});

describe('campanhas em rascunho', () => {
  const draft = (): CampaignDraft =>
    buildCampaignDraft({
      brief: brief(),
      platform: 'meta',
      objective: 'vendas',
      baseUrl: 'https://exemplo.test',
      campaignSlug: 'teste-01',
      adsets: [{ targeting: target, ads: [{ creativeId: 'p/c1', copyId: null, content: 'c1' }] }],
      maxCacCents: 3279,
      conversionStatus: { ga4: 'pending', metaPixel: 'pending' },
    });
  it('monta UTMs completas, orçamento só proposto e bloqueios', () => {
    const d = draft();
    assert.equal(d.status, 'rascunho');
    assert.equal(d.budget.status, 'proposta_nao_aprovada');
    assert.ok(d.budget.plannedDailyCents * d.budget.days <= d.budget.plannedTotalCents);
    const ad = d.adsets[0]?.ads[0];
    assert.ok(ad);
    const u = new URL(ad.url);
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'])
      assert.ok(u.searchParams.get(k), k);
    assert.ok(d.blockers.some((b) => /publica/i.test(b)));
  });
  it('publicar é sempre recusado (prova de não publicação)', async () => {
    await assert.rejects(() => publishCampaign(draft()));
  });
});

describe('otimização futura', () => {
  const row = (o: Partial<PerfRow> = {}): PerfRow => ({
    key: 'ad1',
    platform: 'meta',
    product: 'p',
    audience: 't1',
    creative: 'c1',
    impressions: 0,
    reach: 0,
    clicks: 0,
    conversions: 0,
    spendCents: 0,
    revenueCents: 0,
    netPerSaleCents: 3500,
    creativeCostCents: 0,
    source: 'relatório Meta 2026-12-20',
    ...o,
  });
  it('calcula métricas sem dividir por zero', () => {
    const m = perfMetrics(row());
    assert.equal(m.ctrBps, null);
    const m2 = perfMetrics(
      row({
        impressions: 10000,
        reach: 5000,
        clicks: 100,
        conversions: 5,
        spendCents: 10000,
        revenueCents: 24500,
      }),
    );
    assert.equal(m2.cpcCents, 100);
    assert.equal(m2.cpaCents, 2000);
    assert.equal(m2.frequency, 2);
  });
  it('sem dados suficientes só recomenda aguardar, e nada executa', () => {
    const r = recommend([row({ impressions: 200, clicks: 2, spendCents: 500 })], cfg, 3279);
    assert.ok(r.every((x) => x.executes === false));
    assert.ok(r.some((x) => x.kind === 'aguardar_dados'));
    assert.ok(!r.some((x) => x.kind === 'candidato_a_escala'));
  });
  it('detecta fadiga por frequência e queda de CTR', () => {
    const r = recommend(
      [
        row({
          impressions: 40000,
          reach: 10000,
          clicks: 200,
          conversions: 12,
          spendCents: 30000,
          baselineCtrBps: 150,
        }),
      ],
      cfg,
      3279,
    );
    assert.ok(r.some((x) => x.kind === 'fadiga_criativa'));
  });
  it('exige fonte dos números', () => {
    assert.throws(() => recommend([row({ source: '' })], cfg, 3279));
  });
});

describe('dados reais da Calda', () => {
  it('ficha carrega com fontes, tema principal e bloqueios de publicação', () => {
    const b = loadProductBrief(ROOT, CALDA);
    assert.equal(b.priceStatus, 'hipotese');
    assert.ok(b.publishBlockers.some((x) => /hipótese/.test(x)));
    assert.equal(b.brand.colors.paper, '#fbf6ee', 'tema claro, não o escuro');
    assert.ok(b.pains.every((p) => p.source.ref && p.source.capturedAt));
    assert.ok(b.screens.length >= 3);
  });
  it('inteligência valida fonte e data de cada observação e não estima métrica de concorrente', () => {
    const i = loadIntel(ROOT, CALDA);
    assert.ok(i);
    assert.ok(i.observations.every((o) => o.source.ref && o.source.capturedAt));
    const a = analyzeIntel(i, new Date('2026-12-14T12:00:00Z'));
    assert.ok(a.caveats.some((c) => /não prova|não é prova|não/.test(c)));
    assert.ok(opportunities(loadProductBrief(ROOT, CALDA), i, a).length >= 1);
  });
  it('links de pesquisa assistida apontam para as bibliotecas oficiais', () => {
    const urls = researchLinks(['ficha técnica']).map((l) => new URL(l.url).hostname);
    assert.ok(urls.includes('www.facebook.com'));
    assert.ok(urls.some((h) => h.includes('trends.google')));
  });
  it('tokens: primeira definição vence', () => {
    assert.equal(
      parseTokens(':root{--c-paper:#ffffff}@media(prefers-color-scheme:dark){:root{--c-paper:#000000}}')
        .paper,
      '#ffffff',
    );
  });
});

describe('biblioteca (persistência)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'me-mkt-'));
  const store = new MarketingStore(path.join(tmp, 'm.sqlite'));
  const base = {
    id: 'p/c1',
    product: 'p',
    kind: 'static',
    platform: 'meta',
    format: 'meta-feed-portrait',
    concept: 'c1',
    title: 'T',
    file: 'a.png',
    text: 'v1',
    meta: '{}',
    cost_cents: 0,
    origin: 'teste',
    run_id: 'r1',
  };
  it('texto novo vira versão nova; mesmo texto não', () => {
    store.upsertCreative(base, 'teste');
    store.upsertCreative({ ...base, run_id: 'r2' }, 'teste');
    assert.equal(store.creative('p/c1')?.version, 1);
    assert.equal(store.creative('p/c1')?.run_id, 'r2');
    store.upsertCreative({ ...base, text: 'v2' }, 'teste');
    assert.equal(store.creative('p/c1')?.version, 2);
    assert.equal(store.all('SELECT * FROM creative_versions WHERE creative_id = ?', 'p/c1').length, 2);
  });
  it('aprovar exige avaliação e não aceita reprovado', () => {
    assert.throws(() => store.setStatus('p/c1', 'aprovado', 'luis', 'ok'), /avaliação/);
    const s = scoreCreative({ kind: 'static', platform: 'meta', body: 'Últimas vagas!' }, brief(), {
      minScore: 70,
    });
    store.saveScore('p/c1', s);
    assert.equal(store.creative('p/c1')?.status, 'reprovado');
    assert.throws(() => store.setStatus('p/c1', 'aprovado', 'luis', 'ok'), /reprovado/);
    store.setStatus('p/c1', 'arquivado', 'luis', 'fora');
    assert.equal(store.creative('p/c1')?.status, 'arquivado');
  });
});
