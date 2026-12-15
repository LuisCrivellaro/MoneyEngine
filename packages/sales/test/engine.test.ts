import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateLicenseKeys, verifyLicense } from '../../factory/src/license.ts';
import { parseProductCommerce } from '../src/catalog.ts';
import { revokedList, runDeliveries, scheduleFeedback } from '../src/deliveries.ts';
import { setConsent } from '../src/emails.ts';
import { adminGrant, ingestSaleEvent, purgeOldFailures, recordFailure, shouldApply } from '../src/engine.ts';
import { parseHotmartSale } from '../src/hotmart-sales.ts';
import { financialReport, reconcile } from '../src/reports.ts';
import { productMaps, type SimInput, simulateHotmart } from '../src/simulator.ts';
import { testContext } from './helpers.ts';

function send(ctx: ReturnType<typeof testContext>, i: Omit<SimInput, 'product'> & { productId?: string }) {
  const product = ctx.catalog.products.find((p) => p.productId === (i.productId ?? 'app-a'));
  if (!product) throw new Error('produto');
  const body = simulateHotmart({ ...i, product });
  const ev = parseHotmartSale(body, productMaps(ctx.catalog.products));
  if ('ignored' in ev) throw new Error(ev.ignored);
  return ingestSaleEvent(ctx, ev, body);
}

const keys = await generateLicenseKeys();
const opts = {
  licenseKey: (id: string) => (id === 'app-a' ? keys.privateKey : null),
  fileExists: () => true,
};

describe('motor de pedidos', () => {
  it('aprovação cria cliente, pedido, acesso, lançamentos e e-mail preparado', async () => {
    const ctx = testContext();
    const r = send(ctx, {
      event: 'PURCHASE_APPROVED',
      email: 'Ana@Teste.local',
      transaction: 'HP-1',
      sck: 'lancamento-dez',
    });
    assert.deepEqual(
      { ...r, orderId: undefined },
      { outcome: 'applied', status: 'approved', access: 'granted', orderId: undefined },
    );
    const c = ctx.db.get<{ email: string; ref: string }>('SELECT email, ref FROM customers');
    assert.equal(c?.email, 'ana@teste.local');
    assert.match(c?.ref ?? '', /^[0-9a-f]{64}$/);
    assert.equal(
      ctx.db.get<{ n: number }>("SELECT COUNT(*) n FROM entitlements WHERE status='active'")?.n,
      1,
    );
    const led = ctx.db.all<{ category: string; amount_cents: number; campaign: string }>(
      'SELECT category, amount_cents, campaign FROM sales_ledger ORDER BY category',
    );
    assert.deepEqual(
      led.map((l) => [l.category, l.amount_cents, l.campaign]),
      [
        ['gross_revenue', 4900, 'lancamento-dez'],
        ['platform_fee', 734, 'lancamento-dez'],
      ],
    );
    const mails = ctx.db.all<{ template: string; status: string }>(
      'SELECT template, status FROM email_outbox',
    );
    assert.deepEqual(
      mails.map((m) => ({ ...m })),
      [{ template: 'purchase_confirmed', status: 'prepared' }],
    );
    assert.equal(
      ctx.db.get<{ n: number }>("SELECT COUNT(*) n FROM tracking_events WHERE name='purchase'")?.n,
      1,
    );
  });

  it('evento repetido não duplica nada', () => {
    const ctx = testContext();
    const product = ctx.catalog.products[0] as (typeof ctx.catalog.products)[number];
    const body = simulateHotmart({
      event: 'PURCHASE_APPROVED',
      product,
      email: 'b@teste.local',
      transaction: 'HP-2',
      eventId: 'evt-x',
    });
    const ev = parseHotmartSale(body, productMaps(ctx.catalog.products));
    assert.ok(!('ignored' in ev));
    ingestSaleEvent(ctx, ev, body);
    assert.deepEqual(ingestSaleEvent(ctx, ev, body), { outcome: 'duplicate' });
    // Mesmo status com outro id de evento (reenvio da plataforma): não reaplica.
    const again = send(ctx, { event: 'PURCHASE_APPROVED', email: 'b@teste.local', transaction: 'HP-2' });
    assert.equal(again.outcome, 'stale');
    for (const t of [
      'orders',
      'entitlements',
      'deliveries',
      "sales_ledger WHERE category = 'gross_revenue'",
      'email_outbox',
    ])
      assert.equal(ctx.db.get<{ n: number }>(`SELECT COUNT(*) n FROM ${t}`)?.n, 1, t);
  });

  it('reembolso antes da aprovação: aprovação atrasada não libera acesso', () => {
    const ctx = testContext();
    const t0 = new Date('2026-12-10T10:00:00Z');
    send(ctx, {
      event: 'PURCHASE_REFUNDED',
      email: 'c@teste.local',
      transaction: 'HP-3',
      at: new Date(t0.getTime() + 3_600_000),
    });
    const late = send(ctx, {
      event: 'PURCHASE_APPROVED',
      email: 'c@teste.local',
      transaction: 'HP-3',
      at: t0,
    });
    assert.deepEqual(
      { ...late, orderId: undefined },
      { outcome: 'stale', kept: 'refunded', orderId: undefined },
    );
    assert.equal(ctx.db.get<{ n: number }>('SELECT COUNT(*) n FROM entitlements')?.n, 0);
    const led = ctx.db
      .all<{ category: string }>('SELECT category FROM sales_ledger ORDER BY category')
      .map((l) => l.category);
    assert.deepEqual(led, ['gross_revenue', 'platform_fee', 'refund']);
  });

  it('regras de ordem: final, nunca volta a pendente, o mais novo vence', () => {
    assert.equal(shouldApply('refunded', '2', 'approved', '3'), false);
    assert.equal(shouldApply('refunded', '2', 'chargeback', '1'), true);
    assert.equal(shouldApply('approved', '2', 'pending', '3'), false);
    assert.equal(shouldApply('pending', '2', 'approved', '1'), true);
    assert.equal(shouldApply('canceled', '2', 'approved', '1'), false);
    assert.equal(shouldApply('canceled', '2', 'approved', '3'), true);
    assert.equal(shouldApply('complete', '2', 'approved', '3'), false);
  });

  it('pendente → aprovado; recusado prepara e-mail de pagamento não aprovado', () => {
    const ctx = testContext();
    send(ctx, { event: 'PURCHASE_BILLET_PRINTED', email: 'd@teste.local', transaction: 'HP-4' });
    assert.equal(ctx.db.get<{ n: number }>('SELECT COUNT(*) n FROM entitlements')?.n, 0);
    ctx.tick(1000);
    send(ctx, {
      event: 'PURCHASE_APPROVED',
      email: 'd@teste.local',
      transaction: 'HP-4',
      at: new Date(Date.now() + 1000),
    });
    assert.equal(
      ctx.db.get<{ n: number }>("SELECT COUNT(*) n FROM entitlements WHERE status='active'")?.n,
      1,
    );
    send(ctx, { event: 'PURCHASE_CANCELED', email: 'e@teste.local', transaction: 'HP-5' });
    const t = ctx.db
      .all<{ template: string }>('SELECT template FROM email_outbox ORDER BY created_at, template')
      .map((m) => m.template);
    assert.deepEqual(t.sort(), ['payment_pending', 'payment_refused', 'purchase_confirmed']);
  });

  it('entrega de licença: falha sem chave, recupera, e reembolso revoga', async () => {
    const ctx = testContext();
    const r = send(ctx, { event: 'PURCHASE_APPROVED', email: 'f@teste.local', transaction: 'HP-6' });
    assert.equal(r.outcome, 'applied');
    const fail = await runDeliveries(ctx, { ...opts, licenseKey: () => null });
    assert.deepEqual(fail, { delivered: 0, failed: 1, waiting: 0 });
    assert.equal(ctx.db.get<{ n: number }>("SELECT COUNT(*) n FROM failures WHERE status='open'")?.n, 1);
    const ok = await runDeliveries(ctx, opts);
    assert.deepEqual(ok, { delivered: 1, failed: 0, waiting: 0 });
    assert.equal(ctx.db.get<{ n: number }>("SELECT COUNT(*) n FROM failures WHERE status='open'")?.n, 0);
    const d = ctx.db.get<{ payload: string }>('SELECT payload FROM deliveries');
    const { lic, token } = JSON.parse(d?.payload ?? '{}') as { lic: string; token: string };
    const check = await verifyLicense(token, keys.publicKey, { product: 'app-a' });
    assert.equal(check.valid, true);
    // buyerRef na licença é o HMAC (não o sha256 do e-mail).
    const ref = ctx.db.get<{ ref: string }>('SELECT ref FROM customers')?.ref;
    assert.ok(check.valid && check.claims.buyerRef === ref);
    const mails = ctx.db.all<{ template: string; body: string }>(
      "SELECT template, body FROM email_outbox WHERE template = 'access_granted'",
    );
    assert.ok(mails[0]?.body.includes(token));
    ctx.tick(60_000);
    send(ctx, {
      event: 'PURCHASE_REFUNDED',
      email: 'f@teste.local',
      transaction: 'HP-6',
      at: new Date(Date.now() + 60_000),
    });
    assert.deepEqual(revokedList(ctx, 'app-a'), [lic]);
    assert.equal(ctx.db.get<{ status: string }>('SELECT status FROM entitlements')?.status, 'revoked');
  });

  it('reembolso antes da entrega cancela a entrega pendente', async () => {
    const ctx = testContext();
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'g@teste.local', transaction: 'HP-7' });
    ctx.tick(1000);
    send(ctx, {
      event: 'PURCHASE_REFUNDED',
      email: 'g@teste.local',
      transaction: 'HP-7',
      at: new Date(Date.now() + 1000),
    });
    assert.deepEqual(await runDeliveries(ctx, opts), { delivered: 0, failed: 0, waiting: 0 });
    assert.equal(ctx.db.get<{ status: string }>('SELECT status FROM deliveries')?.status, 'canceled');
  });

  it('chargeback depois de reembolso não desconta duas vezes', () => {
    const ctx = testContext();
    const t = Date.parse('2026-12-10T10:00:00Z');
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'h@teste.local', transaction: 'HP-8', at: new Date(t) });
    send(ctx, {
      event: 'PURCHASE_REFUNDED',
      email: 'h@teste.local',
      transaction: 'HP-8',
      at: new Date(t + 1000),
    });
    send(ctx, {
      event: 'PURCHASE_CHARGEBACK',
      email: 'h@teste.local',
      transaction: 'HP-8',
      at: new Date(t + 2000),
    });
    const r = financialReport(ctx.db, 'teste', { from: '2026-12-01', to: '2026-12-31', currency: 'BRL' });
    assert.equal(r.total.refunds + r.total.chargebacks, 4900);
    assert.equal(r.total.netRevenue, 4900 - 734 - 4900);
  });

  it('download com order bump: cada produto recebe sua entrega; relatório por oferta', async () => {
    const ctx = testContext();
    send(ctx, {
      productId: 'kit-b',
      event: 'PURCHASE_APPROVED',
      email: 'i@teste.local',
      transaction: 'HP-9',
      at: new Date('2026-12-12T12:00Z'),
    });
    send(ctx, {
      productId: 'kit-b',
      event: 'PURCHASE_APPROVED',
      email: 'i@teste.local',
      transaction: 'HP-10',
      at: new Date('2026-12-12T12:00Z'),
      offerCode: 'extra',
      valueCents: 900,
      orderBumpParent: 'HP-9',
    });
    assert.deepEqual(await runDeliveries(ctx, opts), { delivered: 2, failed: 0, waiting: 0 });
    const r = financialReport(ctx.db, 'teste', { from: '2026-12-01', to: '2026-12-31', currency: 'BRL' });
    assert.deepEqual(
      r.byOffer.map((b) => [b.key, b.summary.grossRevenue]),
      [
        ['kit-b/extra', 900],
        ['kit-b/principal', 2900],
      ],
    );
    assert.equal(r.receivables.inWarranty.orders, 2);
  });

  it('arquivo de entrega ausente vira falha registrada', async () => {
    const ctx = testContext();
    send(ctx, {
      productId: 'kit-b',
      event: 'PURCHASE_APPROVED',
      email: 'j@teste.local',
      transaction: 'HP-11',
    });
    const r = await runDeliveries(ctx, { ...opts, fileExists: () => false });
    assert.equal(r.failed, 1);
    assert.match(
      ctx.db.get<{ last_error: string }>('SELECT last_error FROM deliveries')?.last_error ?? '',
      /kit\.zip/,
    );
  });

  it('autorização administrativa exige motivo e fica na auditoria', () => {
    const ctx = testContext();
    assert.throws(() =>
      adminGrant(ctx, { email: 'k@teste.local', productId: 'app-a', reason: 'curto', actor: 'luis' }),
    );
    const { orderId } = adminGrant(ctx, {
      email: 'k@teste.local',
      productId: 'app-a',
      reason: 'cortesia para teste de suporte',
      actor: 'luis',
    });
    assert.equal(
      ctx.db.get<{ approval_source: string }>('SELECT approval_source FROM orders WHERE id = ?', orderId)
        ?.approval_source,
      'admin:luis',
    );
    assert.equal(ctx.db.get<{ action: string }>('SELECT action FROM audit_log')?.action, 'admin_grant');
    assert.equal(ctx.db.get<{ n: number }>('SELECT COUNT(*) n FROM sales_ledger')?.n, 0);
  });

  it('abandono de carrinho: dedup por pessoa, sem contato e conversão', () => {
    const ctx = testContext();
    setConsent(ctx.db, ctx.db.customerRef('l@teste.local'), 'marketing', true, 'teste');
    const a = send(ctx, { event: 'PURCHASE_OUT_OF_SHOPPING_CART', email: 'l@teste.local' });
    const b = send(ctx, { event: 'PURCHASE_OUT_OF_SHOPPING_CART', email: 'l@teste.local' });
    assert.equal(a.outcome === 'cart' && a.status, 'open');
    assert.equal(b.outcome === 'cart' && b.status, 'repeat');
    const none = send(ctx, { event: 'PURCHASE_OUT_OF_SHOPPING_CART', email: 'sem-email' });
    assert.equal(none.outcome === 'cart' && none.status, 'no_contact');
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'l@teste.local', transaction: 'HP-12' });
    assert.equal(
      ctx.db.get<{ status: string }>('SELECT status FROM carts WHERE customer_ref IS NOT NULL')?.status,
      'converted',
    );
    const again = send(ctx, { event: 'PURCHASE_OUT_OF_SHOPPING_CART', email: 'l@teste.local' });
    assert.equal(again.outcome === 'cart' && again.status, 'already_customer');
  });

  it('abandono sem consentimento não guarda o e-mail (S04)', () => {
    const ctx = testContext();
    const r = send(ctx, { event: 'PURCHASE_OUT_OF_SHOPPING_CART', email: 'anonimo@teste.local' });
    assert.equal(r.outcome === 'cart' && r.status, 'no_consent');
    assert.equal(ctx.db.get<{ n: number }>('SELECT COUNT(*) n FROM customers')?.n, 0);
    assert.doesNotMatch(JSON.stringify(ctx.db.all('SELECT * FROM carts')), /anonimo@/);
  });

  it('falha antiga perde o corpo do webhook e vira descartada (S03)', () => {
    const ctx = testContext();
    recordFailure(
      ctx.db,
      'webhook',
      'x1',
      'produto desconhecido',
      '{"buyer":{"email":"x@teste.local"}}',
      new Date('2026-10-01T00:00:00Z'),
    );
    recordFailure(
      ctx.db,
      'webhook',
      'x2',
      'produto desconhecido',
      '{"recente":true}',
      new Date('2026-12-10T00:00:00Z'),
    );
    assert.equal(purgeOldFailures(ctx.db, new Date('2026-12-13T00:00:00Z')), 1);
    const rows = ctx.db.all<{ ref: string; status: string; body: string | null }>(
      'SELECT ref, status, body FROM failures ORDER BY ref',
    );
    assert.deepEqual(
      rows.map((r) => [r.ref, r.status, r.body === null]),
      [
        ['x1', 'discarded', true],
        ['x2', 'open', false],
      ],
    );
  });

  it('conciliação aponta faltas e divergências', () => {
    const ctx = testContext();
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'm@teste.local', transaction: 'HP-13' });
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'm@teste.local', transaction: 'HP-14' });
    const r = reconcile(ctx.db, 'teste', 'hotmart', [
      { orderId: 'HP-13', status: 'APPROVED', grossCents: 4900, currency: 'BRL' },
      { orderId: 'HP-14', status: 'REFUNDED', grossCents: 4900, currency: 'BRL' },
      { orderId: 'HP-99', status: 'APPROVED', grossCents: 4900, currency: 'BRL' },
    ]);
    assert.equal(r.ok, false);
    assert.deepEqual(r.missingLocally, ['HP-99']);
    assert.deepEqual(r.statusMismatch, [{ orderId: 'HP-14', ours: 'approved', provider: 'REFUNDED' }]);
  });

  it('feedback pós-compra: uma vez, 7 dias depois da entrega', async () => {
    const ctx = testContext();
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'n@teste.local', transaction: 'HP-15' });
    await runDeliveries(ctx, opts);
    assert.equal(scheduleFeedback(ctx, new Date('2026-12-12T12:00:00Z')), 0);
    assert.equal(scheduleFeedback(ctx, new Date('2026-12-18T12:00:00Z')), 1);
    assert.equal(scheduleFeedback(ctx, new Date('2026-12-19T12:00:00Z')), 0);
  });
});

describe('catálogo', () => {
  const base = {
    productId: 'x-1',
    name: 'X',
    brandId: 'marca-a',
    monetization: 'one_time',
    funnel: 'direct',
    delivery: { kind: 'web_app' },
    guarantee: { days: 7, text: 'Sete dias.' },
    support: { kbPath: 'kb.md' },
    legal: { termsPath: 't', privacyPath: 'p' },
  };
  const main = { id: 'principal', kind: 'main', name: 'X', prices: { BRL: 1000 } };
  it('recusa order bump marcado, assinatura sem cancelamento e garantia abaixo de 7 dias', () => {
    const bump = {
      id: 'bump',
      kind: 'order_bump',
      name: 'B',
      prices: { BRL: 500 },
      benefit: 'Benefício real aqui.',
      conditions: 'Cobrança única.',
      moment: 'checkout, marcado',
      status: 'active',
    };
    assert.throws(() => parseProductCommerce({ ...base, offers: [main, bump] }), /desmarcad/);
    const sub = {
      id: 'sub',
      kind: 'subscription',
      name: 'S',
      prices: { BRL: 500 },
      benefit: 'Atualizações mensais.',
      conditions: 'Cobrança mensal.',
      moment: 'pós-compra',
      status: 'active',
    };
    assert.throws(() => parseProductCommerce({ ...base, offers: [main, sub] }), /cancelar/);
    assert.throws(
      () => parseProductCommerce({ ...base, offers: [main], guarantee: { days: 3, text: 'x' } }),
      /mínimo 7/,
    );
    assert.throws(() => parseProductCommerce({ ...base, offers: [] }), /oferta principal/);
    assert.throws(
      () => parseProductCommerce({ ...base, offers: [main], environment: 'producao' }),
      /checkout real/,
    );
  });
});

it('eventos sem aprovação não liberam nem faturam; reenvio após aprovação funciona', () => {
  const ctx = testContext();
  const order = { transaction: 'HP-TEST-10', email: 'check@teste.local' };
  for (const event of ['PURCHASE_COMPLETE', 'PURCHASE_PROTEST'] as const)
    assert.throws(() => send(ctx, { ...order, event }), /aprovação anterior/);
  assert.equal(ctx.db.all('SELECT * FROM entitlements').length, 0);
  assert.equal(ctx.db.all('SELECT * FROM sales_ledger').length, 0);
  send(ctx, { ...order, event: 'PURCHASE_APPROVED' });
  send(ctx, { ...order, event: 'PURCHASE_COMPLETE' });
  assert.equal(ctx.db.all('SELECT * FROM entitlements').length, 1);
});
it('reembolso durante a assinatura impede a entrega e o envio', async () => {
  const ctx = testContext();
  const order = { transaction: 'HP-TEST-11', email: 'check@teste.local' };
  send(ctx, { ...order, event: 'PURCHASE_APPROVED' });
  const pending = runDeliveries(ctx, opts);
  send(ctx, { ...order, event: 'PURCHASE_REFUNDED' });
  assert.equal((await pending).delivered, 0);
  assert.equal(ctx.db.all("SELECT * FROM email_outbox WHERE template='access_granted'").length, 0);
  assert.equal(ctx.db.all("SELECT * FROM deliveries WHERE status='delivered'").length, 0);
});
