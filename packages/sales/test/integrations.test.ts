import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { Ga4Client } from '../../integrations/src/adapters/ga4.ts';
import type { MetaPixelClient } from '../../integrations/src/adapters/meta.ts';
import type { EmailMessage, EmailSender } from '../../integrations/src/contracts.ts';
import { IntegrationError } from '../../integrations/src/http.ts';
import { DEFAULT_SETTINGS, type IntegrationSettings } from '../../integrations/src/settings.ts';
import { rotateAdminToken } from '../src/auth.ts';
import { queueEmail, setConsent } from '../src/emails.ts';
import { ingestSaleEvent } from '../src/engine.ts';
import { parseHotmartSale } from '../src/hotmart-sales.ts';
import {
  deliverOutbox,
  integrationAlerts,
  integrationCenter,
  lastCheck,
  MAX_JOB_ATTEMPTS,
  notifyOps,
  recordCheck,
  runConversionJobs,
} from '../src/integrations.ts';
import { createSalesServer } from '../src/server.ts';
import { productMaps, type SimInput, simulateHotmart } from '../src/simulator.ts';
import { testContext } from './helpers.ts';

const settings = (patch: (s: IntegrationSettings) => void = () => {}) => {
  const s = structuredClone(DEFAULT_SETTINGS);
  patch(s);
  return s;
};

function send(ctx: ReturnType<typeof testContext>, i: Omit<SimInput, 'product'>) {
  const product = ctx.catalog.products.find((p) => p.productId === 'app-a');
  if (!product) throw new Error('produto');
  const body = simulateHotmart({ ...i, product });
  const ev = parseHotmartSale(body, productMaps(ctx.catalog.products));
  if ('ignored' in ev) throw new Error(ev.ignored);
  return ingestSaleEvent(ctx, ev, body);
}

class FakeSender implements EmailSender {
  readonly name = 'email';
  sent: { m: EmailMessage; key?: string }[] = [];
  failures: IntegrationError[] = [];
  async send(m: EmailMessage, ctx: { idempotencyKey?: string }) {
    const f = this.failures.shift();
    if (f) throw f;
    this.sent.push({ m, key: ctx.idempotencyKey });
    return { messageId: `m${this.sent.length}` };
  }
}

const outbox = (ctx: ReturnType<typeof testContext>) =>
  ctx.db.all<{ template: string; status: string }>(
    'SELECT template, status FROM email_outbox ORDER BY created_at',
  );

describe('envio do outbox', () => {
  it('desligado: recusa tudo sem chamar o provedor', async () => {
    const ctx = testContext();
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: 'HP-1' });
    const s = new FakeSender();
    await assert.rejects(
      deliverOutbox(ctx.db, { sender: s, settings: settings(), environment: 'teste', testRecipients: [] }),
      (e: IntegrationError) => e.kind === 'blocked',
    );
    assert.equal(s.sent.length, 0);
  });

  it('teste: só destinatários da lista; idempotência; sem reenvio', async () => {
    const ctx = testContext();
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: 'HP-1' });
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'bia@teste.local', transaction: 'HP-2' });
    const s = new FakeSender();
    const on = settings((x) => {
      x.email.enabled = true;
    });
    const r = await deliverOutbox(ctx.db, {
      sender: s,
      settings: on,
      environment: 'teste',
      testRecipients: ['ANA@teste.local'],
    });
    assert.ok(r.sent >= 1);
    assert.ok(r.skippedTestEnv >= 1);
    assert.ok(s.sent.every((x) => x.m.to === 'ana@teste.local'));
    assert.ok(s.sent.every((x) => x.key?.startsWith('outbox-')));
    const again = await deliverOutbox(ctx.db, {
      sender: s,
      settings: on,
      environment: 'teste',
      testRecipients: ['ana@teste.local'],
    });
    assert.equal(again.sent, 0, 'enviado não volta a sair');
    assert.ok(outbox(ctx).some((o) => o.status === 'sent'));
  });

  it('limite diário respeitado', async () => {
    const ctx = testContext();
    for (let i = 0; i < 4; i++)
      send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: `HP-${i}` });
    const s = new FakeSender();
    const on = settings((x) => {
      x.email.enabled = true;
      x.email.dailyLimit = 2;
    });
    const r = await deliverOutbox(ctx.db, {
      sender: s,
      settings: on,
      environment: 'teste',
      testRecipients: ['ana@teste.local'],
    });
    assert.equal(r.sent, 2);
    assert.match(r.stoppedBy ?? '', /limite diário/);
  });

  it('falha passageira reagenda; credencial recusada interrompe; 5 tentativas = descartado', async () => {
    const ctx = testContext();
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: 'HP-1' });
    const on = settings((x) => {
      x.email.enabled = true;
    });
    const opts = (s: EmailSender, now: Date) => ({
      sender: s,
      settings: on,
      environment: 'teste' as const,
      testRecipients: ['ana@teste.local'],
      now,
    });
    const s = new FakeSender();
    s.failures.push(new IntegrationError('email', 'network', 'caiu'));
    let now = new Date('2026-12-10T12:00:00Z');
    const r1 = await deliverOutbox(ctx.db, opts(s, now));
    assert.equal(r1.retry, 1);
    const r2 = await deliverOutbox(ctx.db, opts(s, now));
    assert.equal(r2.sent + r2.retry, 0, 'antes da espera não tenta de novo');
    now = new Date(now.getTime() + 3 * 60_000);
    s.failures.push(new IntegrationError('email', 'auth', 'recusada'));
    const r3 = await deliverOutbox(ctx.db, opts(s, now));
    assert.match(r3.stoppedBy ?? '', /auth/);
    for (let i = 0; i < MAX_JOB_ATTEMPTS; i++) {
      now = new Date(now.getTime() + 61 * 60_000);
      s.failures.push(new IntegrationError('email', 'server', 'erro 500'));
      await deliverOutbox(ctx.db, opts(s, now));
    }
    const dead = ctx.db.get<{ n: number }>("SELECT COUNT(*) n FROM email_sends WHERE status = 'dead'")?.n;
    assert.equal(dead, 1);
    const center = integrationCenter(ctx.db, 'teste', on, {});
    assert.ok(integrationAlerts(ctx.db, 'teste', center).some((a) => /não enviados/.test(a.message)));
  });

  it('marketing: só com permissão, consentimento vigente e link de descadastro', async () => {
    const ctx = testContext();
    const product = ctx.catalog.products[0];
    const brand = ctx.catalog.brands[0];
    assert.ok(product && brand);
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: 'HP-1' });
    const c = ctx.db.get<{ id: string; ref: string }>('SELECT id, ref FROM customers');
    assert.ok(c);
    setConsent(ctx.db, c.ref, 'marketing', true, 'teste');
    const q = queueEmail(ctx.db, {
      template: 'product_update',
      customerId: c.id,
      customerRef: c.ref,
      product,
      brand,
      vars: { memberUrl: ctx.memberUrl },
      dedupeKey: 'mk-1',
      environment: 'teste',
      siteUrl: 'http://127.0.0.1:4180',
    });
    assert.equal('status' in q ? q.status : null, 'prepared');
    const s = new FakeSender();
    const base = { sender: s, environment: 'teste' as const, testRecipients: ['ana@teste.local'] };
    const noMk = await deliverOutbox(ctx.db, {
      ...base,
      settings: settings((x) => {
        x.email.enabled = true;
      }),
    });
    assert.equal(noMk.skippedMarketing, 1);
    const mk = settings((x) => {
      x.email.enabled = true;
      x.email.allowMarketing = true;
    });
    setConsent(ctx.db, c.ref, 'marketing', false, 'descadastro');
    const r = await deliverOutbox(ctx.db, { ...base, settings: mk });
    assert.equal(r.canceledNoConsent, 1);
    assert.ok(!s.sent.some((x) => x.m.kind === 'marketing'));
    // Com consentimento: vai com List-Unsubscribe (RFC 8058).
    setConsent(ctx.db, c.ref, 'marketing', true, 'teste');
    queueEmail(ctx.db, {
      template: 'product_update',
      customerId: c.id,
      customerRef: c.ref,
      product,
      brand,
      vars: { memberUrl: ctx.memberUrl },
      dedupeKey: 'mk-2',
      environment: 'teste',
      siteUrl: 'http://127.0.0.1:4180',
    });
    await deliverOutbox(ctx.db, { ...base, settings: mk });
    const m = s.sent.find((x) => x.m.kind === 'marketing');
    assert.match(m?.m.headers?.['List-Unsubscribe'] ?? '', /descadastro\?r=/);
    assert.equal(m?.m.headers?.['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  });
});

describe('fila de conversões', () => {
  it('compra enfileira GA4 sempre e Meta só com consentimento; sem duplicar', () => {
    const ctx = { ...testContext(), conversions: ['ga4', 'meta-pixel'] as const };
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: 'HP-1' });
    send(ctx, {
      event: 'PURCHASE_APPROVED',
      email: 'ana@teste.local',
      transaction: 'HP-1',
      eventId: 'outro-id',
    });
    const jobs = () =>
      ctx.db.all<{ integration: string; kind: string; payload: string }>(
        'SELECT integration, kind, payload FROM conversion_jobs ORDER BY integration',
      );
    assert.deepEqual(
      jobs().map((j) => j.integration),
      ['ga4'],
    );
    assert.ok(!jobs()[0]?.payload.includes('ana@'), 'GA4 sem dado pessoal');
    const c = ctx.db.get<{ ref: string }>('SELECT ref FROM customers');
    assert.ok(c);
    setConsent(ctx.db, c.ref, 'marketing', true, 'checkout');
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: 'HP-2' });
    const meta = jobs().find((j) => j.integration === 'meta-pixel');
    assert.ok(meta);
    assert.ok(!meta.payload.includes('ana@'), 'e-mail só em hash');
    send(ctx, { event: 'PURCHASE_REFUNDED', email: 'ana@teste.local', transaction: 'HP-2' });
    assert.ok(jobs().some((j) => j.integration === 'ga4' && j.kind === 'refund'));
  });

  it('sem plataforma ativada, nada é enfileirado', () => {
    const ctx = testContext();
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: 'HP-1' });
    assert.equal(ctx.db.get<{ n: number }>('SELECT COUNT(*) n FROM conversion_jobs')?.n, 0);
  });

  it('trabalhador: envia, apaga o corpo, reagenda e para a plataforma com credencial recusada', async () => {
    const ctx = { ...testContext(), conversions: ['ga4'] as const };
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: 'HP-1' });
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'bia@teste.local', transaction: 'HP-2' });
    const calls: unknown[] = [];
    let fail: IntegrationError | null = new IntegrationError('ga4', 'auth', 'segredo recusado');
    const ga4 = {
      send: async (p: unknown) => {
        if (fail) {
          const f = fail;
          fail = null;
          throw f;
        }
        calls.push(p);
      },
    } as unknown as Ga4Client;
    const now = new Date('2026-12-10T12:00:00Z');
    const r1 = await runConversionJobs(ctx.db, 'teste', { ga4 }, { now });
    assert.equal(r1.retry, 1);
    assert.equal(r1.sent, 0, 'credencial recusada para a plataforma na rodada');
    const later = new Date(now.getTime() + 3 * 60_000);
    const r2 = await runConversionJobs(ctx.db, 'teste', { ga4 }, { now: later });
    assert.equal(r2.sent, 2);
    assert.equal(
      ctx.db.get<{ n: number }>(
        "SELECT COUNT(*) n FROM conversion_jobs WHERE status = 'sent' AND payload = '{}'",
      )?.n,
      2,
    );
    const r3 = await runConversionJobs(ctx.db, 'teste', {}, { now: later });
    assert.equal(r3.sent + r3.waiting, 0);
  });

  it('Meta sem cliente configurado fica aguardando', async () => {
    const ctx = { ...testContext(), conversions: ['meta-pixel'] as const };
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: 'HP-1' });
    const c = ctx.db.get<{ ref: string }>('SELECT ref FROM customers');
    assert.ok(c);
    setConsent(ctx.db, c.ref, 'marketing', true, 'checkout');
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'ana@teste.local', transaction: 'HP-9' });
    const r = await runConversionJobs(ctx.db, 'teste', {}, { now: new Date('2026-12-10T13:00:00Z') });
    assert.equal(r.waiting, 1);
    const sent: unknown[] = [];
    const meta = { sendEvents: async (e: unknown[]) => void sent.push(...e) } as unknown as MetaPixelClient;
    const r2 = await runConversionJobs(ctx.db, 'teste', { meta }, { now: new Date('2026-12-10T13:00:00Z') });
    assert.equal(r2.sent, 1);
  });
});

describe('central: testes registrados e alertas', () => {
  it('situação vem do último teste; alerta para credencial recusada; notificação 1 vez por dia', async () => {
    const ctx = testContext();
    const hidden = crypto.randomUUID();
    const env = { EMAIL_PROVIDER_API_KEY: hidden, EMAIL_FROM: hidden };
    const on = settings((x) => {
      x.email.enabled = true;
      x['ops-alerts'].enabled = true;
    });
    const row = () => integrationCenter(ctx.db, 'teste', on, env).find((r) => r.info.id === 'email');
    assert.equal(row()?.view.status, 'available_for_test');
    assert.ok(
      integrationAlerts(ctx.db, 'teste', integrationCenter(ctx.db, 'teste', on, env)).some((a) =>
        /ativada, mas sem teste/.test(a.message),
      ),
    );
    recordCheck(
      ctx.db,
      'teste',
      {
        integration: 'email',
        ok: false,
        outcome: 'auth',
        detail: 'recusada',
        at: '2026-12-10T12:00:00.000Z',
      },
      'cli',
    );
    assert.equal(row()?.view.status, 'auth_expired');
    const alerts = integrationAlerts(ctx.db, 'teste', integrationCenter(ctx.db, 'teste', on, env));
    assert.ok(alerts.some((a) => a.level === 'erro' && a.integration === 'email'));
    const s = new FakeSender();
    assert.equal(await notifyOps(ctx.db, 'teste', s, 'luis@exemplo.com', alerts, on), 'sent');
    assert.equal(await notifyOps(ctx.db, 'teste', s, 'luis@exemplo.com', alerts, on), 'already_sent');
    assert.equal(await notifyOps(ctx.db, 'teste', s, 'luis@exemplo.com', alerts, settings()), 'disabled');
    assert.equal(s.sent.length, 1);
    assert.ok(
      !JSON.stringify(integrationCenter(ctx.db, 'teste', on, env)).includes(hidden),
      'valores nunca aparecem',
    );
  });
});

describe('servidor: /saude, hottok real, tela de integrações', () => {
  it('fluxo completo', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'integ-srv-'));
    const dataDir = path.join(root, 'data');
    const ctx0 = testContext();
    const real = `real_${crypto.randomUUID()}`;
    const local = `teste_${crypto.randomUUID()}`;
    const secretValue = `valor_${crypto.randomUUID()}`;
    const probed: string[] = [];
    const { server } = createSalesServer({
      rootDir: root,
      dataDir,
      db: ctx0.db,
      catalog: ctx0.catalog,
      environment: 'teste',
      baseUrl: 'http://127.0.0.1:0',
      hotmartToken: local,
      hotmartRealToken: real,
      integrationSettings: settings((x) => {
        x.ga4.enabled = true;
      }),
      processEnv: {
        GA4_MEASUREMENT_ID: secretValue,
        GA4_API_SECRET: secretValue,
        HOTMART_WEBHOOK_HOTTOK: secretValue,
      },
      probe: async (id) => {
        probed.push(id);
        return {
          integration: id,
          ok: true,
          outcome: 'validated_test',
          detail: 'ok no teste',
          at: new Date().toISOString(),
        };
      },
      delivery: { licenseKey: () => null, fileExists: () => false },
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const h = await fetch(`${base}/saude`);
      assert.equal(h.status, 200);
      const hj = (await h.json()) as { ok: boolean; environment: string };
      assert.deepEqual([hj.ok, hj.environment], [true, 'teste']);
      const product = ctx0.catalog.products.find((p) => p.productId === 'app-a');
      assert.ok(product);
      const hook = (token: string, tx: string) =>
        fetch(`${base}/webhooks/hotmart`, {
          method: 'POST',
          headers: { 'x-hotmart-hottok': token, 'content-type': 'application/json' },
          body: simulateHotmart({
            event: 'PURCHASE_APPROVED',
            product,
            email: 'ana@teste.local',
            transaction: tx,
          }),
        });
      assert.equal((await hook(local, 'HP-L')).status, 200);
      assert.equal(lastCheck(ctx0.db, 'teste', 'hotmart'), null, 'token local (simulador) não é evidência');
      assert.equal((await hook(real, 'HP-R')).status, 200);
      assert.equal(lastCheck(ctx0.db, 'teste', 'hotmart')?.outcome, 'validated_test');
      assert.equal((await hook('errado', 'HP-X')).status, 401);
      assert.ok(
        ctx0.db.get("SELECT 1 FROM conversion_jobs WHERE integration = 'ga4'"),
        'GA4 ativado enfileira a compra',
      );

      const adminValue = rotateAdminToken(dataDir);
      const r = await fetch(`${base}/admin/entrar`, {
        method: 'POST',
        body: new URLSearchParams([['token', adminValue]]),
        redirect: 'manual',
      });
      const cookie = (r.headers.get('set-cookie') ?? '').split(';')[0] as string;
      const pg = await fetch(`${base}/admin/integracoes`, { headers: { cookie } });
      assert.equal(pg.status, 200);
      const text = await pg.text();
      assert.ok(!text.includes(secretValue), 'valor de variável nunca aparece');
      assert.match(text, /GA4_API_SECRET<\/code>: definida/);
      assert.match(text, /Validado em ambiente de testes/);
      assert.match(text, /Não conectado/);
      const csrf = /name="csrf" value="([^"]+)"/.exec(text)?.[1] ?? '';
      const noCsrf = await fetch(`${base}/admin/integracoes/testar`, {
        method: 'POST',
        headers: { cookie },
        body: new URLSearchParams({ id: 'ga4', csrf: 'x' }),
        redirect: 'manual',
      });
      assert.equal(noCsrf.status, 403);
      const t = await fetch(`${base}/admin/integracoes/testar`, {
        method: 'POST',
        headers: { cookie },
        body: new URLSearchParams({ id: 'ga4', csrf }),
        redirect: 'manual',
      });
      assert.equal(t.status, 303);
      assert.deepEqual(probed, ['ga4']);
      assert.equal(lastCheck(ctx0.db, 'teste', 'ga4')?.ok, true);
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('produção sem token local: só o hottok real é aceito', async () => {
    const ctx0 = testContext();
    const { processWebhook } = createSalesServer({
      rootDir: os.tmpdir(),
      dataDir: os.tmpdir(),
      db: ctx0.db,
      catalog: ctx0.catalog,
      environment: 'producao',
      baseUrl: 'https://loja.exemplo.com.br',
      hotmartToken: null,
      hotmartRealToken: null,
      delivery: { licenseKey: () => null, fileExists: () => false },
    });
    await assert.rejects(processWebhook({ 'x-hotmart-hottok': 'qualquer' }, '{}'), /não configurado/);
  });
});
