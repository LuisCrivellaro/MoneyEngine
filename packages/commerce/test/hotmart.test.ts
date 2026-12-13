import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buyerRefFromEmail, hotmartProvider, parseHotmartWebhook, toCents } from '../src/hotmart.ts';

/** Payload no formato da documentação 2.0.0 (campos reduzidos; dados fictícios de teste). */
function payload(over: Record<string, unknown> = {}, purchase: Record<string, unknown> = {}) {
  return JSON.stringify({
    id: 'evt-1',
    creation_date: 1_765_584_000_000,
    event: 'PURCHASE_APPROVED',
    version: '2.0.0',
    data: {
      product: { id: 213344, ucode: 'uc-001', name: 'Produto' },
      buyer: { email: ' Comprador@Teste.local ', name: 'Nome', document: '123', checkout_phone: '999' },
      commissions: [
        { value: 4.43, currency_value: 'BRL', source: 'MARKETPLACE' },
        { value: 42.47, currency_value: 'BRL', source: 'PRODUCER' },
      ],
      purchase: {
        transaction: 'HP0001',
        status: 'APPROVED',
        price: { value: 47.9, currency_value: 'BRL' },
        offer: { code: 'n82b9jqz' },
        payment: { type: 'PIX' },
        order_bump: { is_order_bump: false },
        ...purchase,
      },
    },
    ...over,
  });
}

const opts = { products: { 'uc-001': 'precifica' } };

describe('webhook Hotmart 2.0.0', () => {
  it('normaliza compra aprovada sem guardar dado pessoal', () => {
    const r = parseHotmartWebhook(payload(), opts);
    assert.ok('event' in r);
    const e = r.event;
    assert.equal(e.provider, 'hotmart');
    assert.equal(e.type, 'purchase.approved');
    assert.equal(e.productId, 'precifica');
    assert.equal(e.orderId, 'HP0001');
    assert.equal(e.grossCents, 4790);
    assert.equal(e.platformFeeCents, 443);
    assert.equal(e.paymentMethod, 'pix');
    assert.equal(e.offerCode, 'n82b9jqz');
    assert.equal(e.occurredAt, '2025-12-13T00:00:00.000Z');
    assert.equal(e.buyerRef, buyerRefFromEmail('comprador@teste.local'));
    const s = JSON.stringify(e);
    for (const pii of ['@', 'Nome', '999']) assert.ok(!s.includes(pii), pii);
  });

  it('mapeia reembolso, chargeback e cancelamento; ignora eventos sem efeito', () => {
    const t = (event: string) => {
      const r = parseHotmartWebhook(payload({ event }), opts);
      return 'event' in r ? r.event.type : r.ignored;
    };
    assert.equal(t('PURCHASE_REFUNDED'), 'purchase.refunded');
    assert.equal(t('PURCHASE_CHARGEBACK'), 'purchase.chargeback');
    assert.equal(t('PURCHASE_CANCELED'), 'purchase.canceled');
    assert.match(t('PURCHASE_BILLET_PRINTED'), /sem efeito/);
    assert.match(t('PURCHASE_COMPLETE'), /sem efeito/);
    assert.match(t('ALGO_NOVO'), /não tratado/);
  });

  it('order bump: só é bump quando há transação pai diferente', () => {
    const bump = parseHotmartWebhook(
      payload({}, { order_bump: { is_order_bump: true, parent_purchase_transaction: 'HP0000' } }),
      opts,
    );
    assert.ok('event' in bump && bump.event.isOrderBump);
    const parent = parseHotmartWebhook(
      payload({}, { order_bump: { is_order_bump: true, parent_purchase_transaction: '' } }),
      opts,
    );
    assert.ok('event' in parent && !parent.event.isOrderBump);
  });

  it('recusa versão errada, produto não mapeado e corpo inválido', () => {
    assert.throws(() => parseHotmartWebhook(payload({ version: '1.0.0' }), opts), /versão/);
    assert.throws(() => parseHotmartWebhook(payload(), { products: {} }), /não mapeado/);
    assert.throws(() => parseHotmartWebhook('{', opts), /JSON/);
    assert.throws(() =>
      parseHotmartWebhook(payload({}, { price: { value: -1, currency_value: 'BRL' } }), opts),
    );
  });

  it('confere o token do cabeçalho X-HOTMART-HOTTOK', () => {
    const p = hotmartProvider({ ...opts, token: 'abc' });
    assert.equal(p.verifyWebhook({ 'X-HOTMART-HOTTOK': 'abc' }, ''), true);
    assert.equal(p.verifyWebhook({ 'x-hotmart-hottok': 'errado' }, ''), false);
    assert.equal(p.verifyWebhook({}, ''), false);
    assert.equal(hotmartProvider(opts).verifyWebhook({ 'x-hotmart-hottok': 'x' }, ''), false);
    assert.throws(() => p.parseWebhook(payload({ event: 'PURCHASE_EXPIRED' })), /sem efeito/);
  });

  it('converte decimais sem erro de ponto flutuante', () => {
    assert.equal(toCents(150.6, 'x'), 15060);
    assert.equal(toCents(0.07, 'x'), 7);
    assert.equal(toCents(19.99, 'x'), 1999);
  });
});
