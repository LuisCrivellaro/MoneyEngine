import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { CART_SEQUENCE, cartRecovery } from '../src/cart.ts';
import { setConsent } from '../src/emails.ts';
import { ingestSaleEvent } from '../src/engine.ts';
import { parseHotmartSale } from '../src/hotmart-sales.ts';
import { productMaps, type SimInput, simulateHotmart } from '../src/simulator.ts';
import { testContext } from './helpers.ts';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cart-'));
fs.mkdirSync(path.join(root, 'products', 'app-a', 'sales'), { recursive: true });
fs.writeFileSync(
  path.join(root, 'products', 'app-a', 'sales', 'page.json'),
  JSON.stringify({
    title: 'App A',
    description: 'Descrição.',
    headline: 'Headline',
    subheadline: 'Sub',
    cta: 'Comprar',
    benefits: [{ title: 'Calcula o preço por canal', text: 'x' }],
    faq: [
      { q: 'Precisa instalar?', a: 'Não.' },
      { q: 'E se não funcionar no meu celular?', a: 'Você tem a garantia de 7 dias.' },
    ],
  }),
);

function send(ctx: ReturnType<typeof testContext>, i: Omit<SimInput, 'product'>) {
  const product = ctx.catalog.products.find((p) => p.productId === 'app-a');
  if (!product) throw new Error('produto');
  const body = simulateHotmart({ ...i, product, at: ctx.now?.() });
  const ev = parseHotmartSale(body, productMaps(ctx.catalog.products));
  if ('ignored' in ev) throw new Error(ev.ignored);
  return ingestSaleEvent(ctx, ev, body);
}
const H = 3_600_000;
const mails = (ctx: ReturnType<typeof testContext>) =>
  ctx.db.all<{ subject: string; body: string; status: string }>(
    "SELECT subject, body, status FROM email_outbox WHERE template = 'cart_recovery' ORDER BY created_at",
  );
const cartStatus = (ctx: ReturnType<typeof testContext>) =>
  ctx.db.get<{ status: string; messages: number }>('SELECT status, messages FROM carts');

describe('recuperação de carrinho', () => {
  it('com consentimento: no máximo 2 mensagens espaçadas, depois encerra', () => {
    const ctx = testContext();
    setConsent(ctx.db, ctx.db.customerRef('c@teste.local'), 'marketing', true, 'teste');
    send(ctx, { event: 'PURCHASE_OUT_OF_SHOPPING_CART', email: 'c@teste.local' });
    assert.deepEqual(cartRecovery(ctx, { rootDir: root }), {
      prepared: 0,
      blocked: 0,
      closed: 0,
      waiting: 1,
    });
    ctx.tick(CART_SEQUENCE[0].afterHours * H);
    assert.equal(cartRecovery(ctx, { rootDir: root }).prepared, 1);
    assert.equal(cartRecovery(ctx, { rootDir: root }).prepared, 0, 'não repete a mesma mensagem');
    ctx.tick(CART_SEQUENCE[1].afterHours * H);
    assert.equal(cartRecovery(ctx, { rootDir: root }).prepared, 1);
    ctx.tick(48 * H);
    assert.equal(cartRecovery(ctx, { rootDir: root }).closed, 1);
    const m = mails(ctx);
    assert.equal(m.length, 2);
    assert.match(m[0]?.body ?? '', /Calcula o preço por canal/);
    assert.match(m[0]?.body ?? '', /http:\/\/127\.0\.0\.1:4180\/checkout\/app-a/);
    assert.match(m[1]?.body ?? '', /E se não funcionar no meu celular\?/);
    assert.match(m[1]?.body ?? '', /7 dias de garantia/);
    assert.ok(m.every((x) => x.status === 'prepared' && /descadastro/.test(x.body)));
    assert.deepEqual({ ...cartStatus(ctx) }, { status: 'exhausted', messages: 2 });
  });
  it('sem consentimento nada é preparado, o e-mail não é guardado e a sequência nem começa', () => {
    const ctx = testContext();
    send(ctx, { event: 'PURCHASE_OUT_OF_SHOPPING_CART', email: 'sem@teste.local' });
    ctx.tick(2 * H);
    assert.deepEqual(cartRecovery(ctx, { rootDir: root }), {
      prepared: 0,
      blocked: 0,
      closed: 0,
      waiting: 0,
    });
    assert.equal(mails(ctx).length, 0);
    assert.equal(cartStatus(ctx)?.status, 'no_consent');
    assert.equal(ctx.db.get<{ n: number }>('SELECT COUNT(*) n FROM customers')?.n, 0);
    ctx.tick(30 * H);
    assert.equal(cartRecovery(ctx, { rootDir: root }).prepared, 0);
  });
  it('para na compra e no descadastro', () => {
    const ctx = testContext();
    for (const e of ['a@teste.local', 'b@teste.local'])
      setConsent(ctx.db, ctx.db.customerRef(e), 'marketing', true, 'teste');
    send(ctx, { event: 'PURCHASE_OUT_OF_SHOPPING_CART', email: 'a@teste.local' });
    send(ctx, { event: 'PURCHASE_OUT_OF_SHOPPING_CART', email: 'b@teste.local' });
    ctx.tick(2 * H);
    assert.equal(cartRecovery(ctx, { rootDir: root }).prepared, 2);
    send(ctx, { event: 'PURCHASE_APPROVED', email: 'a@teste.local', transaction: 'HP-CART-A' });
    setConsent(ctx.db, ctx.db.customerRef('b@teste.local'), 'marketing', false, 'descadastro');
    ctx.tick(30 * H);
    assert.deepEqual(cartRecovery(ctx, { rootDir: root }), {
      prepared: 0,
      blocked: 0,
      closed: 1,
      waiting: 0,
    });
    const st = ctx.db
      .all<{ status: string }>('SELECT status FROM carts ORDER BY status')
      .map((r) => r.status);
    assert.deepEqual(st, ['converted', 'opted_out']);
    assert.equal(mails(ctx).length, 2);
  });
});

describe('backup do banco de vendas', () => {
  it('recusa destino no cofre ou no repositório fora de data/ (S08)', async () => {
    const { backupTargetProblem } = await import('../src/store.ts');
    const o = { rootDir: path.join(root, 'repo'), brainPath: path.join(root, 'cofre') };
    assert.match(backupTargetProblem(path.join(root, 'cofre', 'b.sqlite'), o) ?? '', /cofre/);
    assert.match(backupTargetProblem(path.join(root, 'repo', 'docs', 'b.sqlite'), o) ?? '', /Git/);
    assert.equal(backupTargetProblem(path.join(root, 'repo', 'data', 'backups', 'b.sqlite'), o), null);
    assert.equal(backupTargetProblem(path.join(root, 'fora', 'b.sqlite'), o), null);
  });
  it('copia o banco inteiro e não sobrescreve um backup existente', async () => {
    const { SalesDb } = await import('../src/store.ts');
    const crypto = await import('node:crypto');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bkp-'));
    const key = crypto.randomBytes(32);
    const db = new SalesDb(path.join(dir, 'a.sqlite'), key);
    const ref = db.customerRef('restore@teste.local');
    db.audit('teste', 'backup', null, 'linha de teste');
    const dest = path.join(dir, 'backups', 'b.sqlite');
    db.backup(dest);
    assert.throws(() => db.backup(dest), /já existe/);
    db.close();
    const copy = new SalesDb(dest, key);
    assert.equal(copy.customerRef('restore@teste.local'), ref);
    assert.equal(copy.get<{ n: number }>('SELECT COUNT(*) n FROM audit_log')?.n, 1);
    copy.close();
  });
});
