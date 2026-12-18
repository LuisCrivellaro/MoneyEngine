import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { generateLicenseKeys } from '../../factory/src/license.ts';
import { DEFAULT_SETTINGS } from '../../integrations/src/settings.ts';
import { createSalesServer } from '../../sales/src/server.ts';
import { simulateHotmart } from '../../sales/src/simulator.ts';
import { SalesDb } from '../../sales/src/store.ts';
import { testCatalog } from '../../sales/test/helpers.ts';
import {
  licenseKeyEnvName,
  licensePrivateKey,
  productionAppConfigProblems,
  productionServeSettings,
  startOutboxLoop,
} from '../src/sales-prod.ts';

// Valores gerados no teste; não são credenciais de nenhum serviço.
const HOOK = `teste_${crypto.randomUUID()}`;
const ok = {
  SALES_PRODUCTION_APPROVED: 'sim',
  SALES_PUBLIC_URL: 'https://loja.exemplo.test',
  HOTMART_WEBHOOK_HOTTOK: HOOK,
  SALES_HOST: '0.0.0.0',
  PORT: '8080',
  SALES_CLIENT_IP_HEADER: 'Fly-Client-IP',
};

describe('modo de produção do servidor de vendas', () => {
  test('libera só com aprovação, HTTPS e token do webhook', () => {
    const p = productionServeSettings(ok);
    assert.deepEqual(p, {
      publicUrl: 'https://loja.exemplo.test',
      host: '0.0.0.0',
      port: 8080,
      clientIpHeader: 'fly-client-ip',
      hottok: HOOK,
    });
    assert.throws(() => productionServeSettings({}), /SALES_PRODUCTION_APPROVED.*SALES_PUBLIC_URL.*HOTMART/);
    assert.throws(
      () => productionServeSettings({ ...ok, SALES_PRODUCTION_APPROVED: 'yes' }),
      /SALES_PRODUCTION_APPROVED/,
    );
    assert.throws(
      () => productionServeSettings({ ...ok, SALES_PUBLIC_URL: 'http://loja.exemplo.test' }),
      /https/,
    );
    assert.throws(
      () => productionServeSettings({ ...ok, SALES_PUBLIC_URL: 'https://x.test/loja' }),
      /sem caminho/,
    );
    assert.throws(() => productionServeSettings({ ...ok, PORT: '80' }), /PORT/);
    assert.equal(productionServeSettings({ ...ok, SALES_CLIENT_IP_HEADER: '' }).clientIpHeader, undefined);
    assert.throws(
      () => productionServeSettings({ ...ok, SALES_CLIENT_IP_HEADER: 'x-forwarded-for' }),
      /SALES_CLIENT_IP_HEADER/,
    );
    assert.equal(productionServeSettings({ ...ok, SALES_HOST: '' }).host, '127.0.0.1');
  });

  test('chave de licença: produção vem do segredo da hospedagem; teste nunca lê o segredo', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'me-prodkey-'));
    try {
      fs.mkdirSync(path.join(dir, 'keys'));
      fs.writeFileSync(
        path.join(dir, 'keys', 'app-a-teste.json'),
        JSON.stringify({ privateKey: 'chave-teste' }),
      );
      const env = { [licenseKeyEnvName('app-a')]: 'chave-prod' };
      assert.equal(licenseKeyEnvName('b01-confeitaria'), 'LICENSE_PRIVATE_KEY_B01_CONFEITARIA');
      assert.equal(licensePrivateKey(dir, 'app-a', 'producao', env), 'chave-prod');
      assert.equal(licensePrivateKey(dir, 'app-a', 'teste', env), 'chave-teste');
      assert.equal(licensePrivateKey(dir, 'app-a', 'producao', {}), null, 'sem cair na chave de teste');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('config de produção do app: recusa PENDENTE, chave de teste e e-mail vazio', () => {
    const testKey = 'A'.repeat(43);
    const cfg = (key: string, mail: string, envName = 'producao') =>
      `export const ENVIRONMENT: 'teste' | 'producao' = '${envName}';\nexport const LICENSE_PUBLIC_KEY = '${key}';\nexport const SUPPORT_EMAIL = '${mail}';`;
    assert.deepEqual(productionAppConfigProblems(cfg('B'.repeat(43), 'suporte@exemplo.test'), testKey), []);
    assert.match(productionAppConfigProblems(cfg(testKey, 'suporte@exemplo.test'), testKey).join(), /TESTE/);
    assert.match(productionAppConfigProblems(cfg('PENDENTE', 'PENDENTE'), testKey).join(), /PENDENTE/);
    assert.match(productionAppConfigProblems(cfg('B'.repeat(43), ''), testKey).join(), /SUPPORT_EMAIL/);
    assert.match(
      productionAppConfigProblems(cfg('B'.repeat(43), 'a@b.test', 'teste'), testKey).join(),
      /ENVIRONMENT/,
    );
    // O arquivo do repositório continua bloqueado até o titular preencher.
    const real = fs.readFileSync(
      path.join(
        import.meta.dirname,
        '..',
        '..',
        '..',
        'products',
        'b01-confeitaria',
        'src',
        'config.producao.ts',
      ),
      'utf8',
    );
    assert.ok(productionAppConfigProblems(real, testKey).length > 0);
  });

  test('envio automático de e-mails só liga com e-mail ativado e chave presente', () => {
    const db = new SalesDb(':memory:', crypto.randomBytes(32));
    try {
      const off = { ...DEFAULT_SETTINGS, email: { ...DEFAULT_SETTINGS.email, enabled: false } };
      const on = { ...DEFAULT_SETTINGS, email: { ...DEFAULT_SETTINGS.email, enabled: true } };
      assert.equal(
        startOutboxLoop(db, off, () => {}, { env: { EMAIL_PROVIDER_API_KEY: 'x', EMAIL_FROM: 'a@b.test' } }),
        null,
      );
      assert.equal(
        startOutboxLoop(db, on, () => {}, { env: {} }),
        null,
      );
      const t = startOutboxLoop(db, on, () => {}, {
        env: { EMAIL_PROVIDER_API_KEY: 'x', EMAIL_FROM: 'a@b.test' },
        everyMs: 3_600_000,
      });
      assert.ok(t);
      clearInterval(t);
    } finally {
      db.close();
    }
  });

  test('compra em produção: licença entregue e e-mails enviados pelo laço automático', async () => {
    const db = new SalesDb(':memory:', crypto.randomBytes(32));
    const keys = await generateLicenseKeys();
    const catalog = testCatalog();
    const sent: { to: string; subject: string; key?: string }[] = [];
    const settings = { ...DEFAULT_SETTINGS, email: { ...DEFAULT_SETTINGS.email, enabled: true } };
    const { processWebhook } = createSalesServer({
      rootDir: os.tmpdir(),
      dataDir: os.tmpdir(),
      db,
      catalog,
      environment: 'producao',
      baseUrl: 'https://loja.exemplo.test',
      hotmartToken: null,
      hotmartRealToken: HOOK,
      integrationSettings: settings,
      delivery: { licenseKey: (id) => (id === 'app-a' ? keys.privateKey : null), fileExists: () => false },
    });
    const product = catalog.products.find(
      (p) => p.productId === 'app-a',
    ) as (typeof catalog.products)[number];
    const body = simulateHotmart({
      event: 'PURCHASE_APPROVED',
      product,
      email: 'compra@exemplo.test',
      transaction: 'HP-PROD-1',
    });
    await processWebhook({ 'x-hotmart-hottok': HOOK }, body);
    const timer = startOutboxLoop(db, settings, () => {}, {
      everyMs: 10,
      sender: {
        name: 'falso',
        async send(m, c) {
          sent.push({ to: m.to, subject: m.subject, key: c.idempotencyKey });
          return { messageId: `msg-${sent.length}` };
        },
      },
    });
    try {
      for (let i = 0; i < 100 && sent.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
    } finally {
      if (timer) clearInterval(timer);
    }
    assert.ok(sent.length >= 3, `esperava 3 e-mails, vieram ${sent.length}`);
    assert.ok(sent.every((m) => m.to === 'compra@exemplo.test' && m.key));
    const left = db.get<{ n: number }>("SELECT COUNT(*) n FROM email_outbox WHERE status = 'prepared'")?.n;
    assert.equal(left, 0);
    db.close();
  });
});
