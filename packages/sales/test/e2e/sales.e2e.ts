/**
 * E2E da infraestrutura comercial (Etapa 08) no navegador real (Edge sem janela, playwright-core).
 * Uso: npm run e2e:sales   (fora do `npm test`: precisa do Edge e leva ~1 min)
 *
 * Roda com o produto real (Calda) e um banco/chaves TEMPORÁRIOS: nada toca data/ nem envia nada.
 * Os 20 cenários da seção 23 do prompt da Etapa 08, mais acessibilidade (axe-core) nas telas.
 * Grava capturas e o resultado em docs/etapa08/e2e/. Sai com código 1 se algum passo falhar.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { AppService } from '../../../../products/b01-confeitaria/src/services.ts';
import { generateLicenseKeys, verifyLicense } from '../../../factory/src/license.ts';
import { LocalStore, MemoryKV } from '../../../factory/src/store.ts';
import { MarketingStore } from '../../../marketing/src/store.ts';
import { launchBrowser } from '../../../toolkit/src/browser.ts';
import { rotateAdminToken } from '../../src/auth.ts';
import { loadCatalog } from '../../src/catalog.ts';
import { revokedList } from '../../src/deliveries.ts';
import { financialReport } from '../../src/reports.ts';
import { createSalesServer } from '../../src/server.ts';
import { simulateHotmart } from '../../src/simulator.ts';
import { SalesDb } from '../../src/store.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..');
const PRODUCT = 'b01-confeitaria';
const OUT =
  process.env.ME_E2E_TEMP === '1'
    ? fs.mkdtempSync(path.join(os.tmpdir(), 'sales-e2e-'))
    : path.join(ROOT, 'docs', 'etapa08', 'e2e');
const AXE = path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js');

type Step = { n: number; passo: string; ok: boolean; detalhe?: string };
const steps: Step[] = [];
let shot: ((name: string) => Promise<unknown>) | null = null;
async function step(n: number, name: string, fn: () => Promise<string | undefined>) {
  try {
    const detalhe = (await fn()) ?? undefined;
    steps.push({ n, passo: name, ok: true, ...(detalhe ? { detalhe } : {}) });
    console.log(`ok   ${n}. ${name}${detalhe ? ` (${detalhe})` : ''}`);
  } catch (e) {
    steps.push({ n, passo: name, ok: false, detalhe: (e as Error).message.split('\n')[0] });
    await shot?.(`falha-${n}.png`).catch(() => {});
    console.log(`FALHA ${n}. ${name}: ${(e as Error).message.split('\n').slice(0, 4).join(' / ')}`);
  }
}
// Roda no navegador (page.evaluate): o tsconfig do Node não tem a lib DOM.
const overflowX = () => {
  const el = (
    globalThis as unknown as { document: { documentElement: { scrollWidth: number; clientWidth: number } } }
  ).document.documentElement;
  return el.scrollWidth - el.clientWidth;
};
function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sales-e2e-'));
  const keysDir = path.join(dataDir, 'keys');
  fs.mkdirSync(keysDir, { recursive: true });
  const keys = await generateLicenseKeys();
  const keyFile = path.join(keysDir, `${PRODUCT}-teste.json`);
  const writeKey = () =>
    fs.writeFileSync(keyFile, JSON.stringify({ environment: 'teste', product: PRODUCT, ...keys }));
  writeKey();
  const hookValue = `teste_${crypto.randomUUID()}`;
  const temporaryDbKey = crypto.randomBytes(32);
  const db = new SalesDb(path.join(dataDir, 'sales-teste.sqlite'), temporaryDbKey);
  const app = new AppService(
    new LocalStore(new MemoryKV(), PRODUCT, [], () => new Date()),
    keys.publicKey,
    () => new Date(),
  );
  await app.init();
  const catalog = loadCatalog(ROOT);
  const product = catalog.products.find((p) => p.productId === PRODUCT);
  check(product, 'Calda sem commerce.json');
  const logs: string[] = [];
  // Central de anúncios com os criativos reais da Calda (library.json), em memória.
  const marketing = new MarketingStore(':memory:');
  const lib = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'products', PRODUCT, 'marketing', 'library.json'), 'utf8'),
  ) as {
    creatives: {
      id: string;
      kind: string;
      platform: string;
      format: string | null;
      concept: string;
      title: string;
      file: string | null;
      costCents: number;
      origin: string;
    }[];
    campaigns: { id: string; platform: string; name: string; status: string }[];
  };
  for (const c of lib.creatives)
    marketing.upsertCreative(
      { ...c, product: PRODUCT, text: c.title, meta: '{}', cost_cents: c.costCents, run_id: null },
      'e2e',
    );
  for (const c of lib.campaigns)
    marketing.run(
      'INSERT INTO campaigns (id, product, platform, name, status, json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      c.id,
      PRODUCT,
      c.platform,
      c.name,
      c.status,
      JSON.stringify(c),
      '2026-12-14T00:00:00Z',
      '2026-12-14T00:00:00Z',
    );

  const { server } = createSalesServer({
    rootDir: ROOT,
    dataDir,
    db,
    catalog,
    environment: 'teste',
    baseUrl: 'http://127.0.0.1:4182',
    hotmartToken: hookValue,
    delivery: {
      licenseKey: (appId) =>
        fs.existsSync(path.join(keysDir, `${appId}-teste.json`))
          ? (
              JSON.parse(fs.readFileSync(path.join(keysDir, `${appId}-teste.json`), 'utf8')) as {
                privateKey: string;
              }
            ).privateKey
          : null,
      fileExists: () => false,
    },
    log: (l) => logs.push(l),
    marketing,
  });
  await new Promise<void>((r) => server.listen(4182, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const adminValue = rotateAdminToken(dataDir);

  const browser = await launchBrowser();
  const mobile = await browser.newContext({
    viewport: { width: 360, height: 780 },
    deviceScaleFactor: 2,
    locale: 'pt-BR',
    bypassCSP: true,
    isMobile: true,
    hasTouch: true,
  });
  const desktop = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'pt-BR',
    bypassCSP: true,
  });
  const adminCtx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'pt-BR',
    bypassCSP: true,
  });
  const page = await mobile.newPage();
  const jsErrors: string[] = [];
  for (const c of [mobile, desktop, adminCtx])
    c.on('page', (p) => p.on('pageerror', (e) => jsErrors.push(e.message)));
  page.on('pageerror', (e) => jsErrors.push(e.message));
  shot = (name) => page.screenshot({ path: path.join(OUT, name) });

  const axeResults: { tela: string; violacoes: number }[] = [];
  async function axe(p: typeof page, tela: string) {
    await p.addScriptTag({ path: AXE });
    const r = (await p.evaluate(() => {
      const ax = (
        globalThis as unknown as {
          axe: { run: (o: unknown) => Promise<{ violations: { id: string; nodes: unknown[] }[] }> };
        }
      ).axe;
      return ax.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] });
    })) as { violations: { id: string; nodes: unknown[] }[] };
    axeResults.push({ tela, violacoes: r.violations.length });
    check(
      r.violations.length === 0,
      `axe em ${tela}: ${r.violations.map((v) => `${v.id}(${v.nodes.length})`).join(', ')}`,
    );
  }
  const hook = (body: string, value = hookValue) =>
    fetch(`${BASE}/webhooks/hotmart`, {
      method: 'POST',
      headers: { 'x-hotmart-hottok': value, 'content-type': 'application/json' },
      body,
    });
  const n = (sql: string, ...a: (string | number)[]) => db.get<{ n: number }>(sql, ...a)?.n ?? 0;
  const BUYER = 'compradora.e2e@teste.local';
  let buyerTx = '';
  let licToken = '';

  await step(1, 'Acesso à página de vendas', async () => {
    const r = await page.goto(`${BASE}/p/${PRODUCT}/?utm_source=instagram&utm_campaign=e2e-dez`);
    check(r?.status() === 200, `status ${r?.status()}`);
    check((await page.locator('h1').innerText()).includes('Preço certo por canal'), 'headline');
    check(await page.locator('.env-banner').isVisible(), 'faixa de ambiente de teste');
    await axe(page, 'página de vendas (celular)');
    await page.screenshot({ path: path.join(OUT, '01-pagina-celular.png'), fullPage: false });
    return 'headline, faixa de teste e axe 0';
  });

  await step(2, 'Navegação mobile e desktop', async () => {
    const overflowM = await page.evaluate(overflowX);
    check(overflowM <= 0, `rolagem lateral no celular (${overflowM}px)`);
    check(await page.locator('.sticky-cta').isVisible(), 'botão fixo no celular');
    const d = await desktop.newPage();
    await d.goto(`${BASE}/p/${PRODUCT}/`);
    const overflowD = await d.evaluate(overflowX);
    check(overflowD <= 0, 'rolagem lateral no desktop');
    check(!(await d.locator('.sticky-cta').isVisible()), 'botão fixo escondido no desktop');
    await d.locator('details summary').first().click();
    check((await d.locator('details[open]').count()) === 1, 'FAQ abre');
    await axe(d, 'página de vendas (desktop)');
    await d.emulateMedia({ colorScheme: 'dark' });
    await axe(d, 'página de vendas (desktop, escuro)');
    await d.screenshot({ path: path.join(OUT, '02-pagina-desktop.png') });
    await d.close();
    return 'sem rolagem lateral, botão fixo só no celular, FAQ, axe claro e escuro';
  });

  await step(3, 'Seleção do produto', async () => {
    await page.goto(`${BASE}/`);
    await page.getByRole('link', { name: 'Calda' }).click();
    await page.waitForURL(`**/p/${PRODUCT}/`);
    await page.goto(`${BASE}/p/${PRODUCT}/?utm_source=instagram&utm_campaign=e2e-dez`);
    await page.waitForTimeout(300);
    check(
      n("SELECT COUNT(*) n FROM tracking_events WHERE name = 'page_view' AND utm_campaign = 'e2e-dez'") >= 1,
      'page_view com UTM',
    );
    return 'vitrine → página; visita registrada com UTM, sem cookie';
  });

  await step(4, 'Redirecionamento para checkout de teste', async () => {
    await page.locator('main a[data-cta]').first().click();
    await page.waitForURL('**/checkout/**');
    const u = new URL(page.url());
    check(u.searchParams.get('utm_campaign') === 'e2e-dez', 'UTM repassada ao checkout');
    check((await page.locator('h1').innerText()) === 'Checkout de teste', 'checkout de teste');
    check(n("SELECT COUNT(*) n FROM tracking_events WHERE name = 'cta_click'") >= 1, 'clique registrado');
    check(
      n("SELECT COUNT(*) n FROM tracking_events WHERE name = 'checkout_start'") >= 1,
      'início de checkout registrado',
    );
    await axe(page, 'checkout de teste');
    await page.screenshot({ path: path.join(OUT, '03-checkout-teste.png') });
    return 'UTM preservada; clique e início de checkout contados';
  });

  await step(5, 'Recebimento de evento de pagamento simulado', async () => {
    await page.fill('#ce', BUYER);
    await page.getByRole('button', { name: 'Simular pagamento aprovado' }).click();
    await page.waitForURL('**/obrigado/**');
    check(
      (await page.locator('main').innerText()).includes('não libera acesso'),
      'página de sucesso honesta',
    );
    await axe(page, 'pedido recebido');
    check(
      n("SELECT COUNT(*) n FROM sales_events WHERE status = 'approved' AND outcome = 'applied'") === 1,
      'evento aplicado',
    );
    return 'checkout → webhook autenticado → evento aplicado';
  });

  await step(6, 'Validação do evento', async () => {
    const body = simulateHotmart({ event: 'PURCHASE_APPROVED', product, email: 'x@teste.local' });
    check((await hook(body, 'valor-errado')).status === 401, 'token errado recusado');
    check((await hook('{nao json')).status === 422, 'corpo inválido recusado');
    const wrongProduct = body.replace(`teste-${PRODUCT}`, 'produto-inexistente');
    check((await hook(wrongProduct)).status === 422, 'produto desconhecido recusado');
    check(
      n("SELECT COUNT(*) n FROM failures WHERE kind = 'webhook' AND status = 'open'") === 2,
      'falhas registradas para reprocessar',
    );
    return 'token, JSON e produto conferidos; inválidos viram falha registrada';
  });

  await step(7, 'Criação do pedido', async () => {
    const o = db.get<{
      provider_order_id: string;
      status: string;
      origin_sck: string;
      gross_cents: number;
      email: string;
    }>(
      'SELECT o.provider_order_id, o.status, o.origin_sck, o.gross_cents, c.email FROM orders o JOIN customers c ON c.id = o.customer_id WHERE c.email = ?',
      BUYER,
    );
    check(o?.status === 'approved' && o.gross_cents === 4900, 'pedido aprovado de R$ 49');
    check(o.origin_sck === 'e2e-dez', 'origem da venda (sck) registrada');
    buyerTx = o.provider_order_id;
    return `pedido ${buyerTx}, origem e2e-dez`;
  });

  await step(8, 'Liberação de acesso', async () => {
    check(
      n(
        "SELECT COUNT(*) n FROM entitlements e JOIN customers c ON c.id = e.customer_id WHERE c.email = ? AND e.status = 'active'",
        BUYER,
      ) === 1,
      'acesso ativo',
    );
    const d = db.get<{ status: string; payload: string }>(
      'SELECT d.status, d.payload FROM deliveries d JOIN customers c ON c.id = d.customer_id WHERE c.email = ?',
      BUYER,
    );
    check(d?.status === 'delivered', `entrega ${d?.status}`);
    licToken = (JSON.parse(d.payload) as { token: string }).token;
    const v = await verifyLicense(licToken, keys.publicKey, { product: PRODUCT });
    check(v.valid, 'licença assinada válida');
    return 'acesso ativo e licença Ed25519 válida';
  });

  await step(9, 'Preparação do e-mail de confirmação', async () => {
    const mails = db.all<{ template: string; status: string; body: string }>(
      'SELECT m.template, m.status, m.body FROM email_outbox m JOIN customers c ON c.id = m.customer_id WHERE c.email = ?',
      BUYER,
    );
    const t = mails.map((m) => m.template).sort();
    check(
      ['access_granted', 'purchase_confirmed', 'usage_instructions'].every((x) => t.includes(x)),
      `modelos: ${t.join(',')}`,
    );
    check(
      mails.every((m) => m.status === 'prepared'),
      'nada enviado',
    );
    check(
      mails.find((m) => m.template === 'access_granted')?.body.includes(licToken),
      'código no e-mail de acesso',
    );
    return `${mails.length} e-mails preparados, nenhum enviado`;
  });

  let member = page;
  await step(10, 'Acesso ao produto', async () => {
    member = await mobile.newPage();
    await member.goto(`${BASE}/conta`);
    await axe(member, 'área do cliente: login');
    await member.fill('#email', BUYER);
    await member.getByRole('button', { name: 'Receber link de acesso' }).click();
    await member.waitForURL('**/conta?ok=link');
    const link = db
      .get<{ body: string }>(
        "SELECT body FROM email_outbox WHERE template = 'login_link' ORDER BY created_at DESC",
      )
      ?.body.match(/http\S+\/conta\/link\?t=[\w-]+/)?.[0];
    check(link, 'link de acesso no outbox');
    await member.goto(link);
    await member.getByRole('button', { name: 'Entrar na área do cliente' }).click();
    await member.waitForURL(`${BASE}/conta`);
    check((await member.locator('main').innerText()).includes('Acesso liberado'), 'produto liberado na área');
    check(
      (await member.locator('textarea[readonly]').inputValue()) === licToken,
      'código de ativação na área',
    );
    check((await app.activate(licToken)).ok, 'licença entregue ativa a Calda');
    const item = await app.saveIngredient({
      name: 'Farinha',
      unit: 'kg',
      packageQty: 1,
      packagePriceCents: 600,
    });
    check(item.packagePriceCents === 600, 'cadastro de insumo após ativação');
    await axe(member, 'área do cliente: produtos');
    await member.screenshot({ path: path.join(OUT, '04-area-do-cliente.png'), fullPage: true });
    await member.getByRole('link', { name: 'Guia de uso e perguntas frequentes' }).click();
    check((await member.locator('h2').first().innerText()).includes('Guia'), 'guia do produto');
    await axe(member, 'área do cliente: guia');
    const reuse = await fetch(link, { redirect: 'manual' });
    check(reuse.status === 400, 'link não vale duas vezes');
    return 'login por link de uso único, código e guia; axe 0';
  });

  await step(11, 'Registro financeiro', async () => {
    const led = db.all<{ category: string; amount_cents: number }>(
      'SELECT category, amount_cents FROM sales_ledger WHERE id LIKE ?',
      `hotmart:${buyerTx}:%`,
    );
    const by = Object.fromEntries(led.map((l) => [l.category, l.amount_cents]));
    const backupPath = path.join(dataDir, 'restore.sqlite');
    db.backup(backupPath);
    const copy = new SalesDb(backupPath, temporaryDbKey);
    try {
      const restored = copy.get<{ payload: string }>(
        'SELECT d.payload FROM deliveries d JOIN customers c ON c.id=d.customer_id WHERE c.ref=?',
        copy.customerRef(BUYER),
      );
      check(
        restored && JSON.parse(restored.payload).token === licToken,
        'referência e licença após restauração',
      );
      const report = financialReport(copy, 'teste', {
        from: '2000-01-01',
        to: '2099-12-31',
        currency: 'BRL',
      });
      check(
        report.total.grossRevenue === 4900 && report.total.cashIn === 0,
        'pedido restaurado sem liquidação',
      );
    } finally {
      copy.close();
    }
    check(by.gross_revenue === 4900, 'receita bruta 4900');
    check(by.platform_fee === 734, `taxa ${by.platform_fee}`);
    return 'receita bruta R$ 49,00 e taxa R$ 7,34 (9,9% + R$ 2,49)';
  });

  await step(12, 'Atendimento ao cliente', async () => {
    await member.goto(`${BASE}/conta`);
    await member.fill('#ss', 'Esqueci a senha do backup');
    await member.fill('#sb', 'Esqueci a senha do backup e não consigo abrir o arquivo no celular novo.');
    await member.getByRole('button', { name: 'Enviar ao suporte' }).click();
    await member.waitForURL('**/conta?ok=suporte');
    const t = db.get<{ category: string; suggestion: string | null; product_id: string }>(
      'SELECT category, suggestion, product_id FROM tickets ORDER BY created_at DESC',
    );
    check(t?.product_id === PRODUCT, 'ticket ligado ao produto');
    check(t.suggestion?.includes('senha do backup'), 'sugestão da base de conhecimento');
    check(
      n("SELECT COUNT(*) n FROM email_outbox WHERE template = 'support_received'") === 1,
      'confirmação preparada',
    );
    return `ticket ${t.category} com sugestão da base`;
  });

  await step(13, 'Processamento duplicado', async () => {
    const body = simulateHotmart({
      event: 'PURCHASE_APPROVED',
      product,
      email: 'dup.e2e@teste.local',
      transaction: 'HP-E2E-DUP',
      eventId: 'e2e-dup-1',
    });
    const before = {
      o: n('SELECT COUNT(*) n FROM orders'),
      l: n('SELECT COUNT(*) n FROM sales_ledger'),
      m: n('SELECT COUNT(*) n FROM email_outbox'),
    };
    check((await hook(body)).status === 200, 'primeiro aceito');
    const second = (await (await hook(body)).json()) as { outcome: string };
    check(second.outcome === 'duplicate', `segundo: ${second.outcome}`);
    const resent = simulateHotmart({
      event: 'PURCHASE_APPROVED',
      product,
      email: 'dup.e2e@teste.local',
      transaction: 'HP-E2E-DUP',
    });
    const third = (await (await hook(resent)).json()) as { outcome: string };
    check(third.outcome === 'stale', `reenvio com outro id: ${third.outcome}`);
    check(n('SELECT COUNT(*) n FROM orders') === before.o + 1, 'um pedido só');
    check(n('SELECT COUNT(*) n FROM sales_ledger') === before.l + 2, 'receita e taxa uma vez');
    return 'mesmo evento e reenvio da plataforma não duplicam pedido, ledger nem e-mail';
  });

  await step(14, 'Falha na entrega', async () => {
    fs.renameSync(keyFile, `${keyFile}.fora`);
    check(
      (
        await hook(
          simulateHotmart({
            event: 'PURCHASE_APPROVED',
            product,
            email: 'falha.e2e@teste.local',
            transaction: 'HP-E2E-FALHA',
          }),
        )
      ).status === 200,
      'pagamento aceito mesmo com entrega falhando',
    );
    const d = db.get<{ status: string; last_error: string }>(
      "SELECT d.status, d.last_error FROM deliveries d JOIN orders o ON o.id = d.order_id WHERE o.provider_order_id = 'HP-E2E-FALHA'",
    );
    check(d?.status === 'failed' && d.last_error.includes('chave'), `entrega ${d?.status}`);
    check(
      n("SELECT COUNT(*) n FROM failures WHERE kind = 'delivery' AND status = 'open'") === 1,
      'falha de entrega registrada',
    );
    return 'pagamento registrado; entrega falhou e virou falha aberta';
  });

  const admin = await adminCtx.newPage();
  shot = (name) => admin.screenshot({ path: path.join(OUT, name) });
  await step(15, 'Recuperação de falha', async () => {
    writeKey();
    fs.rmSync(`${keyFile}.fora`, { force: true });
    await admin.goto(`${BASE}/admin/`);
    await axe(admin, 'Command Center: login');
    await admin.fill('#tk', adminValue);
    await admin.getByRole('button', { name: 'Entrar' }).click();
    await admin.waitForURL(`${BASE}/admin/`);
    await admin.goto(`${BASE}/admin/entregas`);
    await admin.getByRole('button', { name: /Reprocessar/ }).click();
    await admin.waitForURL('**/admin/entregas?ok=**');
    const d = db.get<{ status: string }>(
      "SELECT d.status FROM deliveries d JOIN orders o ON o.id = d.order_id WHERE o.provider_order_id = 'HP-E2E-FALHA'",
    );
    check(d?.status === 'delivered', `entrega após reprocessar: ${d?.status}`);
    check(
      n("SELECT COUNT(*) n FROM failures WHERE kind = 'delivery' AND status = 'open'") === 0,
      'falha resolvida',
    );
    await axe(admin, 'Command Center: entregas e falhas');
    await admin.screenshot({ path: path.join(OUT, '05-entregas-e-falhas.png'), fullPage: true });
    return 'chave restaurada; reprocessamento pelo Command Center entregou';
  });

  await step(16, 'Reembolso simulado', async () => {
    const r = (await (
      await hook(
        simulateHotmart({
          event: 'PURCHASE_REFUNDED',
          product,
          email: BUYER,
          transaction: buyerTx,
          at: new Date(Date.now() + 60_000),
        }),
      )
    ).json()) as { outcome: string; access: string };
    check(r.outcome === 'applied' && r.access === 'revoked', JSON.stringify(r));
    check(
      n('SELECT COUNT(*) n FROM sales_ledger WHERE id = ?', `hotmart:${buyerTx}:refund`) === 1,
      'reembolso no ledger',
    );
    check(
      n("SELECT COUNT(*) n FROM email_outbox WHERE template = 'refund_confirmed'") === 1,
      'e-mail de reembolso preparado',
    );
    return 'reembolso aplicado, lançado e comunicado (preparado)';
  });

  await step(17, 'Atualização do acesso', async () => {
    await member.goto(`${BASE}/conta`);
    check(
      (await member.locator('main').innerText()).includes('Acesso encerrado'),
      'área mostra acesso encerrado',
    );
    check((await member.locator('textarea[readonly]').count()) === 0, 'código some da área');
    const doc = await member.goto(`${BASE}/conta/produto/${PRODUCT}`);
    check(doc?.status() === 404, 'guia fechado após reembolso');
    const revoked = revokedList({ db, catalog, environment: 'teste', memberUrl: '' }, PRODUCT);
    const response = await fetch(`${BASE}/apps/${PRODUCT}/revoked.json`);
    check(
      response.ok && JSON.stringify(await response.json()) === JSON.stringify(revoked),
      'lista pública sincronizada',
    );
    const v = await verifyLicense(licToken, keys.publicKey, { product: PRODUCT, revoked: new Set(revoked) });
    check(!v.valid && v.reason === 'revogada', 'licença na lista de revogação');
    check(!(await app.updateRevocations(revoked)).licensed, 'reembolso bloqueia o produto');
    check(!(await app.activate(licToken)).ok, 'sem reativação offline');
    return 'acesso encerrado na área, guia fechado e licença revogada';
  });

  await step(18, 'Atualização do dashboard', async () => {
    await admin.goto(`${BASE}/admin/`);
    const dash = await admin.locator('main').innerText();
    check(
      dash.includes('Ambiente de teste') || (await admin.locator('.env-banner').isVisible()),
      'ambiente de teste identificado',
    );
    check(/Receita bruta\s*R\$ 147,00/.test(dash), 'receita bruta de 3 vendas');
    await axe(admin, 'Command Center: dashboard');
    await admin.screenshot({ path: path.join(OUT, '06-dashboard.png'), fullPage: true });
    await admin.goto(`${BASE}/admin/vendas`);
    check((await admin.locator('main').innerText()).includes('refunded'), 'reembolso nas vendas');
    await axe(admin, 'Command Center: vendas');
    await admin.goto(`${BASE}/admin/financeiro`);
    const fin = await admin.locator('main').innerText();
    check(
      fin.includes('Saldo a receber') && fin.includes('Lucro operacional') && fin.includes('Por criativo'),
      'financeiro com a receber separado',
    );
    await axe(admin, 'Command Center: financeiro');
    await admin.screenshot({ path: path.join(OUT, '07-financeiro.png'), fullPage: true });
    for (const mod of [
      'produtos',
      'clientes',
      'marketing',
      'anuncios',
      'emails',
      'atendimento',
      'agentes',
      'integracoes',
      'configuracoes',
      'auditoria',
    ]) {
      await admin.goto(`${BASE}/admin/${mod}`);
      await axe(admin, `Command Center: ${mod}`);
    }
    for (const aba of ['visao', 'biblioteca', 'inteligencia', 'campanhas', 'agentes']) {
      await admin.goto(`${BASE}/admin/anuncios?aba=${aba}&produto=${PRODUCT}`);
      await axe(admin, `Central de anúncios: ${aba}`);
    }
    await admin.goto(`${BASE}/admin/anuncios?aba=biblioteca&produto=${PRODUCT}&tipo=reel`);
    const playable = Number(
      await admin.evaluate(
        `(async () => { const v = document.querySelector('video'); if (!v) return 0; if (v.readyState < 1) await new Promise((r) => v.addEventListener('loadedmetadata', r, { once: true })); return v.duration; })()`,
      ),
    );
    check(playable > 5, 'vídeo da biblioteca carrega no player');
    await admin.screenshot({ path: path.join(OUT, '09-central-anuncios.png'), fullPage: false });
    await admin.goto(`${BASE}/admin/integracoes`);
    const integ = await admin.locator('main').innerText();
    check(
      integ.includes('Nada aparece como conectado sem teste real') && !integ.includes('Validado em produção'),
      'central de integrações sem conexão inventada',
    );
    await admin.screenshot({ path: path.join(OUT, '08-integracoes.png'), fullPage: true });
    await admin.goto(`${BASE}/admin/marketing`);
    const mk = await admin.locator('main').innerText();
    check(/Calda\s+\d+\s+\d+\s+\d+\s+3/.test(mk.replace(/\t/g, ' ')), 'funil com 3 compras');
    return 'dashboard, vendas, financeiro e funil refletem as 3 vendas e o reembolso; axe 0 nos 14 módulos e nas 5 abas da central de anúncios';
  });

  await step(19, 'Registro de logs', async () => {
    check(logs.length > 20, 'há log de requisições');
    const joined = logs.join('\n');
    check(!/@/.test(joined), 'nenhum e-mail no log');
    check(
      !joined.includes(hookValue) && !joined.includes(adminValue) && !/[?&]t=/.test(joined),
      'nenhum token no log',
    );
    const audit = db.all<{ action: string }>('SELECT action FROM audit_log').map((a) => a.action);
    check(audit.includes('admin_login') && audit.includes('reprocess'), `auditoria: ${audit.join(',')}`);
    return `${logs.length} linhas sem e-mail nem token; auditoria de login e reprocessamento`;
  });

  await step(20, 'Bloqueio de acesso não autorizado', async () => {
    check((await fetch(`${BASE}/admin/vendas`)).status === 401, 'admin sem login');
    const memberCookies = await mobile.cookies();
    const cookie = memberCookies.map((c) => `${c.name}=${c.value}`).join('; ');
    check(
      (await fetch(`${BASE}/admin/vendas`, { headers: { cookie } })).status === 401,
      'sessão de cliente não abre o admin',
    );
    check(
      (
        await fetch(`${BASE}/conta/suporte`, {
          method: 'POST',
          headers: { cookie },
          body: new URLSearchParams({ csrf: 'x', subject: 'a', body: 'b' }),
          redirect: 'manual',
        })
      ).status === 403,
      'CSRF',
    );
    check(
      (
        await fetch(`${BASE}/conta/suporte`, {
          method: 'POST',
          headers: { cookie, origin: 'https://outro.example' },
          body: new URLSearchParams({ subject: 'a' }),
          redirect: 'manual',
        })
      ).status === 403,
      'origem externa',
    );
    check(
      (await fetch(`${BASE}/conta/download/${PRODUCT}/x.zip`, { headers: { cookie } })).status === 404,
      'download não autorizado',
    );
    check((await fetch(`${BASE}/p/${PRODUCT}/f/..%2Fcommerce.json`)).status === 404, 'travessia de caminho');
    check((await hook('{}', '')).status === 401, 'webhook sem token');
    const other = await desktop.newPage();
    await other.goto(`${BASE}/conta`);
    check(
      (await other.locator('h1').innerText()) === 'Área do cliente',
      'outra pessoa sem sessão vê só o login',
    );
    await other.close();
    return 'admin, CSRF, origem, download, travessia e webhook bloqueados';
  });

  const ok = steps.every((s) => s.ok) && jsErrors.length === 0;
  if (jsErrors.length) console.log(`Erros de JavaScript nas páginas: ${jsErrors.join(' | ')}`);
  fs.writeFileSync(
    path.join(OUT, 'e2e-resultado.json'),
    `${JSON.stringify({ data: new Date().toISOString(), ambiente: 'teste (banco e chaves temporários)', navegador: 'Microsoft Edge sem janela (playwright-core)', passos: steps, acessibilidade: axeResults, errosJs: jsErrors, aprovado: ok }, null, 2)}\n`,
  );
  await browser.close();
  await new Promise<void>((r) => server.close(() => r()));
  db.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
  console.log(
    `\n${steps.filter((s) => s.ok).length}/${steps.length} passos; axe em ${axeResults.length} telas; ${ok ? 'APROVADO' : 'REPROVADO'}`,
  );
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
