import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import {
  BlockedAdsWriter,
  CONNECTION_STATUSES,
  deriveConnection,
  envPresence,
  Ga4Client,
  ga4CommerceEvent,
  HotmartApi,
  HttpClient,
  INTEGRATIONS,
  type IntegrationError,
  integration,
  MetaAdsReader,
  MetaPixelClient,
  ProbeUnavailable,
  parseIntegrationSettings,
  ResendSender,
  redact,
  runProbe,
} from '../src/index.ts';

// Valores aleatórios gerados no teste: não são credenciais de nenhum serviço.
const K = crypto.randomUUID();
const CID = crypto.randomUUID();
const CSEC = crypto.randomUUID();
const BASIC = crypto.randomUUID();

/** Servidor local que imita as respostas documentadas de cada provedor (HTTP real em 127.0.0.1). */
const seen: { method: string; path: string; headers: http.IncomingHttpHeaders; body: string }[] = [];
let tokenCalls = 0;
let expireOnce = false;
let flaky = 0;
let base = '';
let server: http.Server;

function json(res: http.ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

before(async () => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => {
      body += c;
    });
    req.on('end', () => {
      const u = new URL(req.url ?? '/', 'http://x');
      seen.push({ method: req.method ?? '', path: u.pathname + u.search, headers: req.headers, body });
      const auth = req.headers.authorization;
      // Resend
      if (u.pathname === '/emails') {
        if (auth !== `Bearer ${K}`) return json(res, 401, { message: 'invalid' });
        return json(res, 200, { id: `msg-${seen.length}` });
      }
      // Hotmart: token
      if (u.pathname === '/security/oauth/token') {
        const okQ =
          u.searchParams.get('grant_type') === 'client_credentials' &&
          u.searchParams.get('client_id') === CID &&
          u.searchParams.get('client_secret') === CSEC;
        if (auth !== `Basic ${BASIC}` || !okQ) return json(res, 401, { error: 'unauthorized_client' });
        tokenCalls++;
        return json(res, 200, { access_token: `tk${tokenCalls}`, token_type: 'bearer', expires_in: 172799 });
      }
      // Hotmart: histórico
      if (u.pathname === '/payments/api/v1/sales/history') {
        if (expireOnce) {
          expireOnce = false;
          return json(res, 401, { error: 'invalid_token' });
        }
        if (auth !== `Bearer tk${tokenCalls}`) return json(res, 401, { error: 'invalid_token' });
        const st = u.searchParams.get('transaction_status');
        const item = (tx: string, status: string, value: number) => ({
          product: { id: 2125812 },
          buyer: { email: 'nao-guardar@teste.local' },
          purchase: {
            transaction: tx,
            status,
            approved_date: 1765000000000,
            price: { value, currency_code: 'BRL' },
            offer: { code: 'k2pasun0' },
            tracking: { source: 'face', source_sck: 'lanc' },
          },
        });
        if (st === 'APPROVED') {
          if (u.searchParams.get('page_token') === 'p2')
            return json(res, 200, { items: [item('HP2', 'APPROVED', 49.9)], page_info: {} });
          return json(res, 200, {
            items: [item('HP1', 'APPROVED', 29.9)],
            page_info: { next_page_token: 'p2' },
          });
        }
        if (st === 'REFUNDED')
          return json(res, 200, { items: [item('HP3', 'REFUNDED', 29.9)], page_info: {} });
        return json(res, 200, { items: [], page_info: {} });
      }
      // Meta
      if (u.pathname.startsWith('/v27.0/')) {
        if (u.searchParams.get('access_token') !== K)
          return json(res, 401, { error: { message: 'bad token' } });
        if (u.pathname === '/v27.0/123456') return json(res, 200, { id: '123456', name: 'Pixel teste' });
        if (u.pathname === '/v27.0/123456/events') {
          const b = JSON.parse(body) as { data: unknown[] };
          return json(res, 200, { events_received: b.data.length, messages: [], fbtrace_id: 'x' });
        }
        if (u.pathname === '/v27.0/act_99999')
          return json(res, 200, { id: 'act_99999', currency: 'BRL', account_status: 1 });
        if (u.pathname === '/v27.0/act_99999/insights') {
          if (u.searchParams.get('after') === 'c2')
            return json(res, 200, {
              data: [
                {
                  campaign_id: 'c-2',
                  date_start: '2026-12-02',
                  spend: '3.10',
                  impressions: '50',
                  clicks: '2',
                },
              ],
              paging: { cursors: { after: 'c3' } },
            });
          return json(res, 200, {
            data: [
              {
                campaign_id: 'c-1',
                date_start: '2026-12-01',
                spend: '12.34',
                impressions: '1000',
                clicks: '40',
                actions: [
                  { action_type: 'link_click', value: '40' },
                  { action_type: 'purchase', value: '2' },
                  { action_type: 'omni_purchase', value: '2' },
                ],
                action_values: [{ action_type: 'purchase', value: '59.80' }],
                account_currency: 'BRL',
              },
            ],
            paging: { cursors: { after: 'c2' }, next: 'https://graph.facebook.com/next' },
          });
        }
      }
      // GA4
      if (u.pathname === '/debug/mp/collect') {
        const b = JSON.parse(body) as { events: { name: string }[] };
        const bad = b.events.filter((e) => !/^[a-z]/.test(e.name));
        return json(res, 200, {
          validationMessages: bad.map((e) => ({ description: `nome inválido ${e.name}` })),
        });
      }
      if (u.pathname === '/mp/collect') {
        res.writeHead(204);
        return res.end();
      }
      // Diversos
      if (u.pathname === '/flaky') {
        flaky++;
        if (flaky < 3) return json(res, 503, { error: 'busy' }, { 'retry-after': '2' });
        return json(res, 200, { ok: true });
      }
      if (u.pathname === '/always500') return json(res, 500, { error: 'boom' });
      if (u.pathname === '/slow') return setTimeout(() => json(res, 200, {}), 400);
      json(res, 404, {});
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => new Promise<void>((r) => server.close(() => r())));

describe('HttpClient: resiliência', () => {
  it('repete 503 respeitando Retry-After e conclui', async () => {
    flaky = 0;
    const waits: number[] = [];
    const c = new HttpClient({ name: 't', baseUrl: base, sleep: async (ms) => void waits.push(ms) });
    const r = await c.request({ path: '/flaky' });
    assert.equal(r.status, 200);
    assert.deepEqual(waits, [2000, 2000]);
  });
  it('POST sem idempotência não é repetido', async () => {
    flaky = 0;
    const c = new HttpClient({ name: 't', baseUrl: base, sleep: async () => {} });
    await assert.rejects(
      c.request({ method: 'POST', path: '/flaky' }),
      (e: IntegrationError) => e.kind === 'server',
    );
    assert.equal(flaky, 1);
  });
  it('disjuntor abre após falhas seguidas e fecha na reconexão', async () => {
    let t = 0;
    const c = new HttpClient({
      name: 't',
      baseUrl: base,
      maxRetries: 0,
      circuit: { failures: 2, coolDownMs: 60_000 },
      now: () => t,
    });
    for (let i = 0; i < 2; i++) await assert.rejects(c.request({ path: '/always500' }));
    assert.equal(c.circuitState().open, true);
    const before = seen.length;
    await assert.rejects(
      c.request({ path: '/always500' }),
      (e: IntegrationError) => e.kind === 'circuit_open',
    );
    assert.equal(seen.length, before, 'disjuntor aberto não chama o provedor');
    t += 61_000;
    assert.equal(c.circuitState().open, false);
    c.reset();
    assert.equal(c.circuitState().failures, 0);
  });
  it('tempo esgotado vira erro "timeout"', async () => {
    const c = new HttpClient({ name: 't', baseUrl: base, timeoutMs: 50, maxRetries: 0 });
    await assert.rejects(c.request({ path: '/slow' }), (e: IntegrationError) => e.kind === 'timeout');
  });
  it('controle de taxa espera quando a janela enche', async () => {
    const waits: number[] = [];
    let t = 0;
    const c = new HttpClient({
      name: 't',
      baseUrl: base,
      rateLimit: { max: 2, windowMs: 1000 },
      now: () => t,
      sleep: async (ms) => {
        waits.push(ms);
        t += ms;
      },
    });
    for (let i = 0; i < 3; i++) await c.request({ path: '/mp/collect', method: 'POST' });
    assert.equal(waits.length, 1);
  });
  it('401 vira "auth" e a mensagem não carrega a credencial', async () => {
    const logs: string[] = [];
    const c = new HttpClient({
      name: 't',
      baseUrl: base,
      secrets: [K],
      onLog: (l) => logs.push(l.url),
    });
    await assert.rejects(
      c.request({ path: '/v27.0/123456', query: { access_token: `${K}x` } }),
      (e: IntegrationError) => e.kind === 'auth' && !e.message.includes(K),
    );
    assert.ok(logs.every((u) => !u.includes(K)));
  });
  it('redact esconde valores, cabeçalhos, parâmetros e e-mails', () => {
    const s = redact(`Bearer abc.def access_token=${K} {"client_secret":"zz"} ${CID} x@y.com`, [CID]);
    for (const v of [K, CID, 'abc.def', '"zz"', 'x@y.com']) assert.ok(!s.includes(v), v);
  });
});

describe('situação das integrações (central)', () => {
  const email = integration('email');
  assert.ok(email);
  const all = new Set(email.envVars);
  const at = '2026-12-13T10:00:00.000Z';
  const now = new Date('2026-12-13T12:00:00Z');
  it('os 8 status pedidos existem', () => {
    assert.deepEqual(Object.values(CONNECTION_STATUSES), [
      'Conectado',
      'Não conectado',
      'Configuração pendente',
      'Autenticação expirada',
      'Erro de conexão',
      'Disponível para teste',
      'Validado em ambiente de testes',
      'Validado em produção',
    ]);
  });
  it('nunca conectado sem teste; credencial removida derruba a situação', () => {
    assert.equal(deriveConnection(email, new Set(), null, now).status, 'not_connected');
    assert.equal(deriveConnection(email, new Set(['EMAIL_FROM']), null, now).status, 'config_pending');
    assert.equal(deriveConnection(email, all, null, now).status, 'available_for_test');
    const ok = { integration: 'email', ok: true, outcome: 'validated_test' as const, detail: '', at };
    assert.equal(deriveConnection(email, all, ok, now).status, 'validated_test');
    assert.equal(deriveConnection(email, new Set(), ok, now).status, 'not_connected');
    const prod = { ...ok, outcome: 'validated_production' as const };
    assert.equal(deriveConnection(email, all, prod, now).status, 'validated_production');
    const conn = { ...ok, outcome: 'connected' as const };
    assert.equal(deriveConnection(email, all, conn, now).status, 'connected');
    const auth = { ...ok, ok: false, outcome: 'auth' as const };
    assert.equal(deriveConnection(email, all, auth, now).status, 'auth_expired');
    const err = { ...ok, ok: false, outcome: 'error' as const };
    assert.equal(deriveConnection(email, all, err, now).status, 'connection_error');
    assert.equal(deriveConnection(email, all, ok, new Date('2026-12-30T00:00:00Z')).stale, true);
  });
  it('integração sem adaptador nunca passa de "configuração pendente"', () => {
    const g = integration('google-ads');
    assert.ok(g);
    assert.equal(deriveConnection(g, new Set(g.envVars), null, now).status, 'config_pending');
  });
  it('catálogo: ids únicos, campos da central preenchidos, nada marcado como conectado sem evidência', () => {
    assert.equal(new Set(INTEGRATIONS.map((i) => i.id)).size, INTEGRATIONS.length);
    for (const i of INTEGRATIONS) {
      assert.ok(i.purpose && i.test && i.reconnect, i.id);
      if (['hotmart', 'hotmart-api', 'email', 'ga4', 'meta-pixel', 'meta-ads', 'cloudflare'].includes(i.id))
        assert.equal(i.status, 'pending', i.id);
    }
  });
  it('envPresence devolve só nomes presentes', () => {
    assert.deepEqual([...envPresence(['A', 'B', 'C'], { A: 'x', B: '  ' })], ['A']);
  });
});

describe('ativação e bloqueio financeiro', () => {
  it('padrão tudo desligado; validação do arquivo', () => {
    const s = parseIntegrationSettings({});
    assert.equal(s.email.enabled, false);
    assert.equal(s.email.dailyLimit, 90);
    assert.throws(() => parseIntegrationSettings({ email: { dailyLimit: 500 } }), /dailyLimit/);
    assert.throws(() => parseIntegrationSettings({ 'google-ads': { enabled: true } }), /desconhecida/);
    assert.throws(() => parseIntegrationSettings({ ga4: { enabled: 'sim' } }), /true ou false/);
  });
  it('escrita em anúncios e reembolso pela API são sempre recusados', async () => {
    await assert.rejects(
      new BlockedAdsWriter('meta-ads').applyApprovedBudget(),
      (e: IntegrationError) => e.kind === 'blocked',
    );
    const api = new HotmartApi({ clientId: CID, clientSecret: CSEC, basic: BASIC, env: 'sandbox' });
    assert.throws(
      () => api.refund(),
      (e: IntegrationError) => e.kind === 'blocked',
    );
  });
});

describe('adaptadores contra servidor local', () => {
  it('Resend: Bearer, Idempotency-Key, texto e cabeçalhos de descadastro', async () => {
    const s = new ResendSender({ apiKey: K, from: 'Calda <acesso@exemplo.com.br>', baseUrl: base });
    const r = await s.send(
      {
        to: 'pessoa@exemplo.com',
        subject: 'Oi',
        text: 'corpo',
        headers: { 'List-Unsubscribe': '<https://x/descadastro>' },
        kind: 'marketing',
      },
      { idempotencyKey: 'outbox-1' },
    );
    assert.match(r.messageId, /^msg-/);
    const req = seen.at(-1);
    assert.equal(req?.headers['idempotency-key'], 'outbox-1');
    const b = JSON.parse(req?.body ?? '{}');
    assert.deepEqual(b.to, ['pessoa@exemplo.com']);
    assert.equal(b.text, 'corpo');
    assert.equal(b.headers['List-Unsubscribe'], '<https://x/descadastro>');
    assert.throws(() => new ResendSender({ apiKey: K, from: 'sem-arroba', baseUrl: base }), /EMAIL_FROM/);
  });
  it('Hotmart: token com Basic, cache, renovação após 401 e histórico paginado por status', async () => {
    tokenCalls = 0;
    const api = new HotmartApi({
      clientId: CID,
      clientSecret: CSEC,
      basic: BASIC,
      env: 'sandbox',
      authBaseUrl: base,
      apiBaseUrl: base,
    });
    const range = { from: new Date('2026-12-01'), to: new Date('2026-12-13') };
    const sales = await api.salesHistory({ ...range, statuses: ['APPROVED', 'REFUNDED'] });
    assert.equal(tokenCalls, 1, 'um token para várias chamadas');
    assert.deepEqual(
      sales.map((s) => [s.orderId, s.status, s.grossCents]),
      [
        ['HP1', 'approved', 2990],
        ['HP2', 'approved', 4990],
        ['HP3', 'refunded', 2990],
      ],
    );
    assert.ok(!JSON.stringify(sales).includes('nao-guardar'), 'e-mail do comprador não é guardado');
    expireOnce = true;
    await api.salesHistory({ ...range, statuses: ['APPROVED'], maxResults: 1 });
    assert.equal(tokenCalls, 2, 'token renovado depois do 401');
    const bad = new HotmartApi({
      clientId: CID,
      clientSecret: K,
      basic: BASIC,
      env: 'sandbox',
      authBaseUrl: base,
      apiBaseUrl: base,
    });
    await assert.rejects(bad.accessToken(), (e: IntegrationError) => e.kind === 'auth');
  });
  it('Meta: lê pixel, exige event_id, envia test_event_code; insights paginados', async () => {
    const px = new MetaPixelClient({ accessToken: K, pixelId: '123456', baseUrl: base });
    assert.deepEqual(await px.pixelInfo(), { id: '123456', name: 'Pixel teste' });
    await assert.rejects(px.sendEvents([{}]), /event_id/);
    assert.deepEqual(await px.sendEvents([{ event_id: 'e1' }], 'TEST1'), { received: 1 });
    assert.equal(JSON.parse(seen.at(-1)?.body ?? '{}').test_event_code, 'TEST1');
    const ads = new MetaAdsReader({ accessToken: K, adAccountId: 'act_99999', baseUrl: base });
    assert.equal((await ads.accountInfo()).currency, 'BRL');
    const m = await ads.getDailyMetrics({ from: '2026-12-01', to: '2026-12-02' });
    assert.deepEqual(m[0], {
      campaignId: 'c-1',
      date: '2026-12-01',
      spendCents: 1234,
      impressions: 1000,
      clicks: 40,
      conversions: 2,
      conversionValueCents: 5980,
      currency: 'BRL',
    });
    assert.equal(m.length, 2);
  });
  it('GA4: validação devolve mensagens; envio sem dado pessoal', async () => {
    const g = new Ga4Client({ measurementId: 'G-ABC1234', apiSecret: K, baseUrl: base });
    const ev = ga4CommerceEvent({
      kind: 'purchase',
      clientId: 'srv.1',
      transactionId: 't1',
      valueCents: 2990,
      currency: 'BRL',
      productId: 'b01',
      productName: 'Calda',
    });
    assert.deepEqual(await g.validate(ev), []);
    assert.deepEqual(await g.validate({ client_id: 'x', events: [{ name: '_ruim', params: {} }] }), [
      'nome inválido _ruim',
    ]);
    await g.send(ev);
    assert.equal(ev.events[0]?.params.value, 29.9);
    assert.throws(() => new Ga4Client({ measurementId: 'UA-1', apiSecret: K }), /G-XXXXXXX/);
  });
});

describe('teste de conexão (runProbe)', () => {
  const baseUrls = () => ({ resend: base, hotmartAuth: base, hotmartApi: base, meta: base, ga4: base });
  it('sem credencial não chama ninguém', async () => {
    const n = seen.length;
    for (const id of ['email', 'hotmart-api', 'meta-pixel', 'meta-ads', 'ga4', 'cloudflare'])
      await assert.rejects(runProbe(id, { env: {}, baseUrls: baseUrls() }), ProbeUnavailable, id);
    await assert.rejects(runProbe('hotmart', { env: {} }), /webhook real/);
    await assert.rejects(runProbe('google-ads', { env: {} }), /sem adaptador/);
    assert.equal(seen.length, n);
  });
  it('com credencial: resultado vem da resposta real do provedor', async () => {
    tokenCalls = 0;
    const env = {
      EMAIL_PROVIDER_API_KEY: K,
      EMAIL_FROM: 'MoneyEngine <teste@exemplo.com.br>',
      HOTMART_CLIENT_ID: CID,
      HOTMART_CLIENT_SECRET: CSEC,
      HOTMART_BASIC_TOKEN: BASIC,
      META_PIXEL_ID: '123456',
      META_CAPI_ACCESS_TOKEN: K,
      META_ADS_ACCESS_TOKEN: K,
      META_AD_ACCOUNT_ID: '99999',
      GA4_MEASUREMENT_ID: 'G-ABC1234',
      GA4_API_SECRET: K,
    };
    const r = async (id: string) => runProbe(id, { env, baseUrls: baseUrls() });
    const email = await r('email');
    assert.deepEqual([email.ok, email.outcome], [true, 'validated_test']);
    assert.match(seen.at(-1)?.body ?? '', /delivered@resend\.dev/);
    assert.deepEqual([(await r('hotmart-api')).outcome], ['validated_test']);
    assert.deepEqual([(await r('meta-pixel')).outcome], ['connected']);
    assert.deepEqual([(await r('meta-ads')).outcome], ['connected']);
    assert.deepEqual([(await r('ga4')).outcome], ['validated_test']);
    const wrong = await runProbe('email', {
      env: { ...env, EMAIL_PROVIDER_API_KEY: CID },
      baseUrls: baseUrls(),
    });
    assert.deepEqual([wrong.ok, wrong.outcome], [false, 'auth']);
    assert.ok(!wrong.detail.includes(CID));
  });
  it('site público: exige https e /saude ok', async () => {
    const http1 = await runProbe('cloudflare', { env: { SALES_PUBLIC_URL: 'http://x' } });
    assert.equal(http1.ok, false);
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ ok: true, environment: 'producao' }), { status: 200 })) as typeof fetch;
    const ok = await runProbe('cloudflare', {
      env: { SALES_PUBLIC_URL: 'https://loja.exemplo.com.br' },
      fetchImpl,
    });
    assert.deepEqual([ok.ok, ok.outcome], [true, 'connected']);
  });
});
