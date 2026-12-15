import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { MarketingStore, scoreCreative } from '../../marketing/src/index.ts';
import { rotateAdminToken } from '../src/auth.ts';
import { createSalesServer } from '../src/server.ts';
import { testCatalog, testContext } from './helpers.ts';

/** Central de anúncios no Command Center: arquivos por id, ações com CSRF e sem publicação. */

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sales-ads-'));
const dataDir = path.join(root, 'data');
const store = new MarketingStore(':memory:');
let base = '';
let close: () => Promise<void>;

const brief = {
  slug: 'app-a',
  name: 'App A',
  description: '',
  priceCents: 4900,
  priceStatus: 'hipotese' as const,
  currency: 'BRL',
  monetization: 'one_time',
  landingPath: '/p/app-a/',
  checkoutUrl: null,
  headline: 'h',
  subheadline: 's',
  cta: 'c',
  benefits: [],
  features: [],
  audience: { for: [], notFor: [] },
  icp: null,
  pains: [],
  desires: [],
  objections: [],
  differentiators: [],
  forbiddenClaims: [],
  requiredDisclaimers: [],
  notices: [],
  brand: { name: 'App A', colors: {}, logoPath: null, faceless: true },
  screens: [],
  guarantee: '',
  publishBlockers: [],
  sources: [],
};

function seed() {
  const mk = path.join(root, 'products', 'app-a', 'marketing', 'assets');
  fs.mkdirSync(mk, { recursive: true });
  fs.writeFileSync(path.join(mk, 'e1.png'), Buffer.alloc(1000, 7));
  fs.writeFileSync(path.join(root, 'products', 'app-a', 'segredo.txt'), 'não pode sair');
  fs.mkdirSync(path.join(root, 'products', 'app-a', 'sales'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'products', 'app-a', 'sales', 'page.json'),
    JSON.stringify({ headline: 'Título', subheadline: 'Sub', cta: 'Comprar', faq: [] }),
  );
  const row = (id: string, file: string | null, kind = 'static') => ({
    id,
    product: 'app-a',
    kind,
    platform: 'meta',
    format: kind === 'static' ? 'meta-feed-portrait' : null,
    concept: 'c1',
    title: `Criativo ${id}`,
    file,
    text: 'Você soma a taxa ao custo?\n\nTítulo: A taxa se divide\n\nCTA: Veja como funciona',
    meta: JSON.stringify({
      hook: 'Você soma a taxa ao custo?',
      headline: 'A taxa se divide',
      body: 'Preço por canal.',
      cta: 'Veja como funciona',
      size: { width: 1080, height: 1350 },
      colors: { fg: '#3b2418', bg: '#fbf6ee' },
    }),
    cost_cents: 0,
    origin: 'teste',
    run_id: null,
  });
  store.upsertCreative(row('app-a/e1', 'products/app-a/marketing/assets/e1.png'), 'teste');
  store.upsertCreative(row('app-a/fuga', 'products/app-a/segredo.txt'), 'teste');
  store.upsertCreative(row('app-a/copy1', null, 'copy'), 'teste');
  const s = scoreCreative(
    {
      kind: 'static',
      platform: 'meta',
      hook: 'Você soma a taxa ao custo?',
      headline: 'A taxa se divide',
      cta: 'Veja como funciona',
      size: { width: 1080, height: 1350 },
    },
    brief,
    { minScore: 0 },
  );
  store.saveScore('app-a/e1', s);
}

before(async () => {
  seed();
  const { server } = createSalesServer({
    rootDir: root,
    dataDir,
    db: testContext().db,
    catalog: testCatalog(),
    environment: 'teste',
    baseUrl: 'http://127.0.0.1:0',
    hotmartToken: null,
    delivery: { licenseKey: () => null, fileExists: () => false },
    marketing: store,
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => new Promise((r) => server.close(() => r()));
});
after(() => close());

async function login() {
  const adminValue = rotateAdminToken(dataDir);
  const r = await fetch(`${base}/admin/entrar`, {
    method: 'POST',
    body: new URLSearchParams([['token', adminValue]]),
    redirect: 'manual',
  });
  const cookie = (r.headers.get('set-cookie') ?? '').split(';')[0] as string;
  const page = await (await fetch(`${base}/admin/anuncios?aba=biblioteca`, { headers: { cookie } })).text();
  const csrf = page.match(/name="csrf" value="([\w-]+)"/)?.[1] as string;
  return { cookie, csrf, page };
}

describe('central de anúncios', () => {
  it('exige login, inclusive para arquivos', async () => {
    assert.equal((await fetch(`${base}/admin/anuncios`)).status, 401);
    assert.equal((await fetch(`${base}/admin/anuncios/arquivo?id=app-a/e1&i=0`)).status, 401);
  });

  it('abre as 5 abas e mostra a biblioteca com nota e origem', async () => {
    const { cookie, page } = await login();
    assert.match(page, /Criativo app-a\/e1/);
    assert.match(page, /não previsão de vendas/);
    for (const aba of ['visao', 'biblioteca', 'inteligencia', 'campanhas', 'agentes']) {
      const r = await fetch(`${base}/admin/anuncios?aba=${aba}&produto=app-a`, { headers: { cookie } });
      assert.equal(r.status, 200, aba);
    }
  });

  it('serve arquivo por id, com Range e download, e recusa caminho fora da pasta de marketing', async () => {
    const { cookie } = await login();
    const ok = await fetch(`${base}/admin/anuncios/arquivo?id=app-a/e1&i=0`, { headers: { cookie } });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('content-type'), 'image/png');
    assert.equal((await ok.arrayBuffer()).byteLength, 1000);
    const part = await fetch(`${base}/admin/anuncios/arquivo?id=app-a/e1&i=0`, {
      headers: { cookie, range: 'bytes=0-99' },
    });
    assert.equal(part.status, 206);
    assert.equal((await part.arrayBuffer()).byteLength, 100);
    const dl = await fetch(`${base}/admin/anuncios/arquivo?id=app-a/e1&i=0&download=1`, {
      headers: { cookie },
    });
    assert.match(dl.headers.get('content-disposition') ?? '', /attachment/);
    await dl.arrayBuffer();
    assert.equal(
      (await fetch(`${base}/admin/anuncios/arquivo?id=app-a/fuga&i=0`, { headers: { cookie } })).status,
      404,
    );
    assert.equal(
      (await fetch(`${base}/admin/anuncios/arquivo?id=app-a/e1&i=9`, { headers: { cookie } })).status,
      404,
    );
    assert.equal(
      (await fetch(`${base}/admin/anuncios/arquivo?id=nada&i=0`, { headers: { cookie } })).status,
      404,
    );
  });

  it('ações exigem CSRF; aprovar exige avaliação; edição gera versão nova reavaliada', async () => {
    const { cookie, csrf } = await login();
    const post = (url: string, body: Record<string, string>) =>
      fetch(`${base}${url}`, {
        method: 'POST',
        headers: { cookie },
        body: new URLSearchParams(body),
        redirect: 'manual',
      });
    assert.equal(
      (await post('/admin/anuncios/acao', { csrf: 'x', id: 'app-a/e1', acao: 'aprovar', nota: 'ok' })).status,
      403,
    );
    const ap = await post('/admin/anuncios/acao', {
      csrf,
      id: 'app-a/e1',
      acao: 'aprovar',
      nota: 'conferi',
      voltar: 'https://fora.example',
    });
    assert.equal(ap.status, 303);
    assert.match(ap.headers.get('location') ?? '', /^\/admin\/anuncios/, 'sem redirecionamento aberto');
    assert.equal(store.creative('app-a/e1')?.status, 'aprovado');
    const semNota = await post('/admin/anuncios/acao', {
      csrf,
      id: 'app-a/copy1',
      acao: 'aprovar',
      nota: 'x',
    });
    assert.equal(semNota.status, 400, 'aprovar sem avaliação é recusado');
    const ed = await post('/admin/anuncios/editar', {
      csrf,
      id: 'app-a/copy1',
      texto: 'Texto novo honesto.\n\nTítulo: Preço por canal\n\nCTA: Veja como funciona',
    });
    assert.equal(ed.status, 303);
    const c = store.creative('app-a/copy1');
    assert.equal(c?.version, 2);
    assert.notEqual(c?.score, null);
    assert.equal(
      (await post('/admin/anuncios/editar', { csrf, id: 'app-a/e1', texto: 'x' })).status,
      400,
      'imagem não é editável como texto',
    );
  });
});
