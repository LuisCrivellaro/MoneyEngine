import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { generateLicenseKeys } from '../../factory/src/license.ts';
import { rotateAdminToken } from '../src/auth.ts';
import { setConsent, unsubscribeUrl } from '../src/emails.ts';
import { clientIp, createSalesServer } from '../src/server.ts';
import { simulateHotmart } from '../src/simulator.ts';
import { testCatalog, testContext } from './helpers.ts';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sales-srv-'));
const dataDir = path.join(root, 'data');
// Valor aleatório gerado no teste (não é credencial de nenhum serviço).
const HOOK_VALUE = `teste_${crypto.randomUUID()}`;
const catalog = testCatalog();
const keys = await generateLicenseKeys();
let base = '';
let close: () => Promise<void>;
const ctx0 = testContext();
const db = ctx0.db;

function writeFixtures() {
  const page = (id: string) => ({
    title: `Página ${id}`,
    description: 'Descrição de teste da página.',
    headline: `Título ${id}`,
    subheadline: 'Subtítulo de teste.',
    cta: 'Comprar',
    benefits: [{ title: 'Benefício', text: 'Texto do benefício.' }],
    screens: [{ src: 'demo/tela.png', alt: 'Tela', caption: 'Tela de exemplo' }],
    faq: [{ q: 'Pergunta?', a: 'Resposta.' }],
    theme: { tokens: null, logo: null, css: null },
  });
  for (const id of ['app-a', 'kit-b']) {
    fs.mkdirSync(path.join(root, 'products', id, 'sales'), { recursive: true });
    fs.mkdirSync(path.join(root, 'products', id, 'demo'), { recursive: true });
    fs.writeFileSync(path.join(root, 'products', id, 'sales', 'page.json'), JSON.stringify(page(id)));
    fs.writeFileSync(
      path.join(root, 'products', id, 'demo', 'tela.png'),
      Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    );
    fs.writeFileSync(path.join(root, 'products', id, 'segredo.txt'), 'não pode sair');
  }
  fs.mkdirSync(path.join(root, 'products', 'app-a', 'dist', 'app'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'products', 'app-a', 'dist', 'index.html'),
    '<!doctype html><title>App A</title>',
  );
  fs.writeFileSync(path.join(root, 'products', 'app-a', 'dist', 'app', 'main.js'), 'export {};');
  fs.writeFileSync(path.join(root, 'products', 'app-a', 'dist', 'revoked.json'), '["estatico"]');
  fs.mkdirSync(path.join(root, 'products', 'kit-b', 'delivery'), { recursive: true });
  fs.writeFileSync(path.join(root, 'products', 'kit-b', 'delivery', 'kit.zip'), 'conteúdo do kit');
}

before(async () => {
  writeFixtures();
  const { server } = createSalesServer({
    rootDir: root,
    dataDir,
    db,
    catalog,
    environment: 'teste',
    baseUrl: 'http://127.0.0.1:0',
    hotmartToken: HOOK_VALUE,
    delivery: {
      licenseKey: (id) => (id === 'app-a' ? keys.privateKey : null),
      fileExists: (p, f) => fs.existsSync(path.join(root, 'products', p, 'delivery', f)),
    },
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => new Promise((r) => server.close(() => r()));
});
after(async () => {
  await close();
  fs.rmSync(root, { recursive: true, force: true });
});

const hook = (body: string, header?: string) =>
  fetch(`${base}/webhooks/hotmart`, {
    method: 'POST',
    headers: { 'x-hotmart-hottok': header ?? HOOK_VALUE, 'content-type': 'application/json' },
    body,
  });
const buy = (
  productId: string,
  email: string,
  transaction: string,
  event: Parameters<typeof simulateHotmart>[0]['event'] = 'PURCHASE_APPROVED',
) =>
  hook(
    simulateHotmart({
      event,
      product: catalog.products.find((p) => p.productId === productId) as (typeof catalog.products)[number],
      email,
      transaction,
    }),
  );

/** Faz login pelo link do outbox e devolve o cookie de sessão e o token CSRF. */
async function login(email: string) {
  const r = await fetch(`${base}/conta/entrar`, {
    method: 'POST',
    body: new URLSearchParams({ email }),
    redirect: 'manual',
  });
  assert.equal(r.status, 303);
  const mail = db.get<{ body: string }>(
    "SELECT body FROM email_outbox WHERE template = 'login_link' ORDER BY created_at DESC, rowid DESC",
  );
  const link = mail?.body.match(/\/conta\/link\?t=([\w-]+)/)?.[1];
  assert.ok(link, 'link no outbox');
  const page = await fetch(`${base}/conta/link?t=${link}`, { redirect: 'manual' });
  assert.equal(page.status, 200, 'GET só mostra o botão');
  assert.match(await page.text(), /Entrar na área do cliente/);
  const l = await fetch(`${base}/conta/link`, {
    method: 'POST',
    body: new URLSearchParams({ t: link }),
    redirect: 'manual',
  });
  assert.equal(l.status, 303);
  const cookie = (l.headers.get('set-cookie') ?? '').split(';')[0] as string;
  assert.match(l.headers.get('set-cookie') ?? '', /HttpOnly; SameSite=Strict/);
  const home = await (await fetch(`${base}/conta`, { headers: { cookie } })).text();
  const csrf = home.match(/name="csrf" value="([\w-]+)"/)?.[1] as string;
  return { cookie, csrf, link, home };
}

describe('servidor de vendas', () => {
  it('webhook recusa token errado e aceita o certo, sem duplicar', async () => {
    assert.equal((await buy('app-a', 'x@teste.local', 'T-0')).status, 200);
    const bad = await hook(
      simulateHotmart({
        event: 'PURCHASE_APPROVED',
        product: catalog.products[0] as (typeof catalog.products)[number],
        email: 'y@teste.local',
      }),
      'errado',
    );
    assert.equal(bad.status, 401);
    const body = simulateHotmart({
      event: 'PURCHASE_APPROVED',
      product: catalog.products[0] as (typeof catalog.products)[number],
      email: 'z@teste.local',
      transaction: 'T-1',
      eventId: 'dup-1',
    });
    assert.equal((await hook(body)).status, 200);
    const again = await (await hook(body)).json();
    assert.deepEqual(again, { outcome: 'duplicate' });
  });

  it('webhook inválido vira falha registrada (422) e corpo grande é recusado', async () => {
    const r = await hook(
      JSON.stringify({
        id: 'x',
        creation_date: 1,
        event: 'PURCHASE_APPROVED',
        version: '2.0.0',
        data: {
          product: { ucode: 'desconhecido' },
          buyer: { email: 'a@b.cd' },
          purchase: { transaction: 'T', price: { value: 1, currency_value: 'BRL' } },
        },
      }),
    );
    assert.equal(r.status, 422);
    assert.ok(
      (db.get<{ n: number }>("SELECT COUNT(*) n FROM failures WHERE kind = 'webhook' AND status = 'open'")
        ?.n ?? 0) >= 1,
    );
    const big = await hook('x'.repeat(300 * 1024));
    assert.equal(big.status, 413);
  });

  it('página de sucesso não libera acesso', async () => {
    await fetch(`${base}/obrigado/app-a`);
    const r = await fetch(`${base}/checkout/app-a?offer=principal`);
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Checkout de teste/);
    assert.equal(
      db.get<{ n: number }>(
        "SELECT COUNT(*) n FROM entitlements e JOIN customers c ON c.id = e.customer_id WHERE c.email = 'ninguem@teste.local'",
      )?.n,
      0,
    );
  });

  it('login por link: resposta igual para quem não comprou, link vale uma vez', async () => {
    await buy('app-a', 'ana@teste.local', 'T-ANA');
    const none = await fetch(`${base}/conta/entrar`, {
      method: 'POST',
      body: new URLSearchParams({ email: 'nao-comprou@teste.local' }),
      redirect: 'manual',
    });
    assert.equal(none.headers.get('location'), '/conta?ok=link');
    const { cookie, link, home } = await login('ana@teste.local');
    assert.match(home, /App A/);
    assert.match(home, /Código de ativação/);
    const reuse = await fetch(`${base}/conta/link?t=${link}`, { redirect: 'manual' });
    assert.equal(reuse.status, 400);
    const reusePost = await fetch(`${base}/conta/link`, {
      method: 'POST',
      body: new URLSearchParams({ t: link }),
      redirect: 'manual',
    });
    assert.equal(reusePost.status, 400);
    assert.ok(cookie.startsWith('me_s='));
  });

  it('isolamento: cliente só vê e baixa o que comprou', async () => {
    await buy('kit-b', 'bia@teste.local', 'T-BIA');
    const bia = await login('bia@teste.local');
    const dl = await fetch(`${base}/conta/download/kit-b/kit.zip`, { headers: { cookie: bia.cookie } });
    assert.equal(dl.status, 200);
    assert.match(dl.headers.get('content-disposition') ?? '', /attachment/);
    const ana = await login('ana@teste.local');
    assert.doesNotMatch(ana.home, /Kit B/);
    assert.equal(
      (await fetch(`${base}/conta/download/kit-b/kit.zip`, { headers: { cookie: ana.cookie } })).status,
      404,
    );
    assert.equal((await fetch(`${base}/conta/download/kit-b/kit.zip`, { redirect: 'manual' })).status, 303);
    assert.equal(
      (await fetch(`${base}/conta/download/kit-b/..%2Fsegredo.txt`, { headers: { cookie: bia.cookie } }))
        .status,
      404,
    );
  });

  it('reembolso encerra o acesso na área do cliente', async () => {
    await buy('kit-b', 'cid@teste.local', 'T-CID');
    const c = await login('cid@teste.local');
    await buy('kit-b', 'cid@teste.local', 'T-CID', 'PURCHASE_REFUNDED');
    const home = await (await fetch(`${base}/conta`, { headers: { cookie: c.cookie } })).text();
    assert.match(home, /Acesso encerrado/);
    assert.equal(
      (await fetch(`${base}/conta/download/kit-b/kit.zip`, { headers: { cookie: c.cookie } })).status,
      404,
    );
  });

  it('suporte exige CSRF e origem; ticket fica ligado ao cliente', async () => {
    const a = await login('ana@teste.local');
    const form = (csrf: string) =>
      new URLSearchParams({
        csrf,
        product: 'app-a',
        subject: 'Código não ativa',
        body: 'O código de ativação não funciona no meu celular.',
      });
    const noCsrf = await fetch(`${base}/conta/suporte`, {
      method: 'POST',
      headers: { cookie: a.cookie },
      body: form('x'),
      redirect: 'manual',
    });
    assert.equal(noCsrf.status, 403);
    const evil = await fetch(`${base}/conta/suporte`, {
      method: 'POST',
      headers: { cookie: a.cookie, origin: 'https://malicioso.example' },
      body: form(a.csrf),
      redirect: 'manual',
    });
    assert.equal(evil.status, 403);
    const ok = await fetch(`${base}/conta/suporte`, {
      method: 'POST',
      headers: { cookie: a.cookie },
      body: form(a.csrf),
      redirect: 'manual',
    });
    assert.equal(ok.status, 303);
    const t = db.get<{ category: string; product_id: string }>(
      "SELECT category, product_id FROM tickets WHERE subject = 'Código não ativa'",
    );
    assert.deepEqual({ ...t }, { category: 'access', product_id: 'app-a' });
  });

  it('Command Center exige token; sessão de cliente não entra', async () => {
    assert.equal((await fetch(`${base}/admin/`)).status, 401);
    const a = await login('ana@teste.local');
    assert.equal((await fetch(`${base}/admin/vendas`, { headers: { cookie: a.cookie } })).status, 401);
    const adminValue = rotateAdminToken(dataDir);
    const bad = await fetch(`${base}/admin/entrar`, {
      method: 'POST',
      body: new URLSearchParams({ token: `adm_${'x'.repeat(43)}` }),
      redirect: 'manual',
    });
    assert.equal(bad.status, 401);
    const r = await fetch(`${base}/admin/entrar`, {
      method: 'POST',
      body: new URLSearchParams([['token', adminValue]]),
      redirect: 'manual',
    });
    assert.equal(r.status, 303);
    const cookie = (r.headers.get('set-cookie') ?? '').split(';')[0] as string;
    for (const mod of [
      '',
      'produtos',
      'vendas',
      'clientes',
      'marketing',
      'anuncios',
      'emails',
      'atendimento',
      'entregas',
      'financeiro',
      'agentes',
      'integracoes',
      'configuracoes',
      'auditoria',
    ]) {
      const p = await fetch(`${base}/admin/${mod}`, { headers: { cookie } });
      assert.equal(p.status, 200, mod);
      assert.match(await p.text(), /Ambiente de teste/, mod);
    }
    const post = await fetch(`${base}/admin/falhas/reprocessar`, {
      method: 'POST',
      headers: { cookie },
      body: new URLSearchParams({ csrf: 'x' }),
      redirect: 'manual',
    });
    assert.equal(post.status, 403);
  });

  it('app entregue no mesmo endereço: index, módulos, revogação dinâmica e sem travessia', async () => {
    const r = await fetch(`${base}/apps/app-a`, { redirect: 'manual' });
    assert.equal(r.status, 303);
    const idx = await fetch(`${base}/apps/app-a/`);
    assert.equal(idx.status, 200);
    assert.match(await idx.text(), /App A/);
    assert.equal(idx.headers.get('cache-control'), 'no-cache');
    assert.match(idx.headers.get('content-security-policy') ?? '', /img-src 'self' data: blob:/);
    const js = await fetch(`${base}/apps/app-a/app/main.js`);
    assert.equal(js.status, 200);
    assert.match(js.headers.get('content-type') ?? '', /javascript/);
    // A lista de revogação vem do banco, nunca do arquivo estático do build.
    const rev = await fetch(`${base}/apps/app-a/revoked.json`);
    assert.doesNotMatch(await rev.text(), /estatico/);
    for (const bad of [
      '/apps/app-a/../segredo.txt',
      '/apps/app-a/%2e%2e/segredo.txt',
      '/apps/app-a/.env',
      '/apps/kit-b/',
      '/apps/nao-existe/',
    ])
      assert.notEqual((await fetch(`${base}${bad}`)).status, 200, bad);
  });

  it('arquivos da página: só os citados no page.json, sem travessia', async () => {
    assert.equal((await fetch(`${base}/p/app-a/f/demo/tela.png`)).status, 200);
    assert.equal((await fetch(`${base}/p/app-a/f/demo/outra.png`)).status, 404);
    assert.equal((await fetch(`${base}/p/app-a/f/..%2Fsegredo.txt`)).status, 404);
    const page = await fetch(`${base}/p/app-a/`);
    assert.match(page.headers.get('content-security-policy') ?? '', /script-src 'self'/);
    assert.equal(page.headers.get('x-frame-options'), 'DENY');
    assert.match(await page.text(), /noindex/);
  });

  it('tracking aceita só eventos permitidos e sem dado pessoal', async () => {
    const t = (body: unknown) =>
      fetch(`${base}/t`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    assert.equal(
      (
        await t({
          id: 'v1',
          name: 'page_view',
          product: 'app-a',
          utm: { utm_source: 'IG', utm_campaign: 'dez<script>' },
        })
      ).status,
      204,
    );
    assert.equal((await t({ id: 'v2', name: 'purchase', product: 'app-a' })).status, 400);
    const row = db.get<{ utm_source: string; utm_campaign: string | null; id: string }>(
      "SELECT id, utm_source, utm_campaign FROM tracking_events WHERE name = 'page_view'",
    );
    assert.equal(row?.utm_source, 'ig');
    assert.equal(row?.utm_campaign, null);
    assert.doesNotMatch(row?.id ?? '', /v1/);
  });

  it('descadastro: GET só confirma, POST assinado nega o consentimento e encerra o carrinho', async () => {
    const ref = db.customerRef('descadastro@teste.local');
    setConsent(db, ref, 'marketing', true, 'teste');
    db.run(
      "INSERT INTO carts (id, product_id, offer_code, customer_ref, status, messages, reason, created_at, updated_at, environment) VALUES ('cart_d', 'app-a', NULL, ?, 'contacted', 1, NULL, ?, ?, 'teste')",
      ref,
      new Date().toISOString(),
      new Date().toISOString(),
    );
    const link = new URL(unsubscribeUrl(db, base, ref));
    const consent = () =>
      db.get<{ granted: number }>(
        "SELECT granted FROM consents WHERE customer_ref = ? AND kind = 'marketing'",
        ref,
      )?.granted;
    const get = await fetch(link);
    assert.equal(get.status, 200);
    assert.match(await get.text(), /Confirmar descadastro/);
    assert.equal(consent(), 1, 'abrir o link não descadastra');
    const bad = await fetch(`${base}/descadastro`, {
      method: 'POST',
      body: new URLSearchParams({ r: ref, t: '0'.repeat(40) }),
    });
    assert.equal(bad.status, 400);
    assert.equal(consent(), 1);
    const ok = await fetch(`${base}/descadastro`, {
      method: 'POST',
      body: new URLSearchParams({ r: ref, t: link.searchParams.get('t') ?? '' }),
    });
    assert.equal(ok.status, 200);
    assert.equal(consent(), 0);
    assert.equal(
      db.get<{ status: string }>("SELECT status FROM carts WHERE id = 'cart_d'")?.status,
      'opted_out',
    );
    // Descadastro em um clique (RFC 8058): campos na URL, corpo do provedor de e-mail.
    const oneClick = await fetch(link, { method: 'POST', body: 'List-Unsubscribe=One-Click' });
    assert.equal(oneClick.status, 200);
  });

  it('cookie malformado e alvo inválido não derrubam o servidor (S01)', async () => {
    const r = await fetch(`${base}/conta`, { headers: { cookie: 'x=%; me_s=%E0%A4%A' } });
    assert.equal(r.status, 200);
    const status = await new Promise<number>((resolve, reject) => {
      const u = new URL(base);
      const rq = http.request({ host: u.hostname, port: u.port, path: '//', method: 'GET' }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      });
      rq.on('error', reject);
      rq.end();
    });
    assert.ok(status >= 400 && status < 500, `alvo // respondeu ${status}`);
    assert.equal((await fetch(`${base}/`)).status, 200, 'servidor continua de pé');
  });

  it('checkout: UTM inválida não é gravada (S07)', async () => {
    const r = await fetch(`${base}/checkout/app-a?utm_campaign=${'x'.repeat(300)}`);
    assert.equal(r.status, 200);
    const row = db.get<{ utm_campaign: string | null }>(
      "SELECT utm_campaign FROM tracking_events WHERE name = 'checkout_start' ORDER BY created_at DESC, rowid DESC",
    );
    assert.equal(row?.utm_campaign ?? null, null);
  });

  it('limite de tentativas de login', async () => {
    let last = 0;
    for (let i = 0; i < 8; i++)
      last = (
        await fetch(`${base}/conta/entrar`, {
          method: 'POST',
          body: new URLSearchParams({ email: 'limite@teste.local' }),
          redirect: 'manual',
        })
      ).status;
    assert.equal(last, 429);
  });
});

describe('servidor atrás do proxy da hospedagem', () => {
  const req = (headers: Record<string, string>, remote = '10.0.0.1') =>
    ({ headers, socket: { remoteAddress: remote } }) as never;
  it('sem cabeçalho configurado, vale o socket (não dá para forjar IP)', () => {
    assert.equal(clientIp(req({ 'x-real-ip': '1.2.3.4', 'x-forwarded-for': '1.2.3.4' })), '10.0.0.1');
  });
  it('com o cabeçalho da hospedagem, vale ele; x-forwarded-for nunca', () => {
    assert.equal(clientIp(req({ 'fly-client-ip': '200.1.2.3' }), 'Fly-Client-IP'), '200.1.2.3');
    assert.equal(clientIp(req({ 'x-real-ip': '2804:14c::1' }), 'x-real-ip'), '2804:14c::1');
    assert.equal(clientIp(req({ 'x-real-ip': 'lixo<script>' }), 'x-real-ip'), '10.0.0.1');
    assert.equal(clientIp(req({ 'x-forwarded-for': '9.9.9.9' }), 'x-real-ip'), '10.0.0.1');
  });
  it('com HTTPS, toda resposta leva HSTS', async () => {
    const ctx = testContext();
    const { server } = createSalesServer({
      rootDir: root,
      dataDir,
      db: ctx.db,
      catalog,
      environment: 'teste',
      baseUrl: 'https://loja.exemplo.test',
      hotmartToken: null,
      delivery: { licenseKey: () => null, fileExists: () => false },
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/saude`);
      assert.equal(r.headers.get('strict-transport-security'), 'max-age=31536000');
    } finally {
      await new Promise((r) => server.close(() => r(null)));
    }
  });
});
