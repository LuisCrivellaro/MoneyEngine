import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { generateLicenseKeys, verifyLicense } from '../../factory/src/license.ts';
import { addRevocation, fulfillLicense, licenseIdFor } from '../src/fulfillment.ts';
import { parseHotmartWebhook } from '../src/hotmart.ts';

/** Webhook de teste no formato 2.0.0 (dados fictícios). */
function webhook(event: string, over: Record<string, unknown> = {}) {
  return JSON.stringify({
    id: `evt-${event}`,
    creation_date: 1_765_584_000_000,
    event,
    version: '2.0.0',
    data: {
      product: { id: 1, ucode: 'uc-calda', name: 'Calda' },
      buyer: { email: 'compradora@teste.local', name: 'Teste' },
      purchase: {
        transaction: 'HP-TESTE-1',
        price: { value: 49, currency_value: 'BRL' },
        payment: { type: 'PIX' },
        order_bump: { is_order_bump: false },
        ...over,
      },
    },
  });
}

const products = { 'b01-confeitaria': { appId: 'b01-confeitaria', plan: 'vitalicia', days: null } };
const NOW = new Date('2026-12-13T12:00:00Z');
let keys: { publicKey: string; privateKey: string };

const eventOf = (raw: string) => {
  const r = parseHotmartWebhook(raw, { products: { 'uc-calda': 'b01-confeitaria' } });
  assert.ok('event' in r);
  return r.event;
};

describe('entrega por licença (ambiente de teste)', () => {
  before(async () => {
    keys = await generateLicenseKeys();
  });

  it('compra aprovada emite licença que o app aceita; reembolso revoga o mesmo id', async () => {
    const issued = await fulfillLicense(eventOf(webhook('PURCHASE_APPROVED')), {
      privateKey: keys.privateKey,
      products,
      now: NOW,
    });
    assert.equal(issued.action, 'issue');
    if (issued.action !== 'issue') return;
    assert.equal(issued.claims.product, 'b01-confeitaria');
    assert.equal(issued.claims.exp, null);
    assert.ok(!issued.token.includes('compradora'), 'sem e-mail no código');
    const ok = await verifyLicense(issued.token, keys.publicKey, { product: 'b01-confeitaria', now: NOW });
    assert.equal(ok.valid, true);

    const again = await fulfillLicense(eventOf(webhook('PURCHASE_APPROVED')), {
      privateKey: keys.privateKey,
      products,
      now: NOW,
    });
    assert.equal(again.action === 'issue' && again.lic, issued.lic, 'reenvio gera o mesmo id');

    for (const ev of ['PURCHASE_REFUNDED', 'PURCHASE_CHARGEBACK', 'PURCHASE_CANCELED']) {
      const r = await fulfillLicense(eventOf(webhook(ev)), {
        privateKey: keys.privateKey,
        products,
        now: NOW,
      });
      assert.equal(r.action, 'revoke', ev);
      assert.equal(r.action === 'revoke' && r.lic, issued.lic);
    }
    const revoked = addRevocation(addRevocation([], issued.lic), issued.lic);
    assert.deepEqual(revoked, [issued.lic]);
    const after = await verifyLicense(issued.token, keys.publicKey, {
      product: 'b01-confeitaria',
      now: NOW,
      revoked: new Set(revoked),
    });
    assert.equal(after.valid, false);
  });

  it('order bump, produto sem licença e id inválido não geram licença', async () => {
    const bump = eventOf(
      webhook('PURCHASE_APPROVED', {
        order_bump: { is_order_bump: true, parent_purchase_transaction: 'HP-0' },
      }),
    );
    assert.equal((await fulfillLicense(bump, { privateKey: keys.privateKey, products })).action, 'none');
    assert.equal(
      (
        await fulfillLicense(eventOf(webhook('PURCHASE_APPROVED')), {
          privateKey: keys.privateKey,
          products: {},
        })
      ).action,
      'none',
    );
    assert.throws(() => addRevocation([], 'x'), /id inválido/);
    assert.throws(() => licenseIdFor('hotmart', ''), /obrigatórios/);
    assert.equal(licenseIdFor('hotmart', 'A').length, 22);
  });
});
