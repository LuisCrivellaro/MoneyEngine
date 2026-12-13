import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';
import { ConflictError, PermissionDeniedError, ValidationError } from '../../shared/src/index.ts';
import {
  CommerceEventStore,
  parseCommerceEvent,
  planCommerceEvent,
  verifyWebhookToken,
} from '../src/index.ts';

const buyer = crypto.createHash('sha256').update('comprador-teste').digest('hex');
const ev = (o: Record<string, unknown> = {}) => ({
  provider: 'hotmart',
  providerEventId: 'evt-1',
  type: 'purchase.approved',
  occurredAt: '2026-12-14T10:00:00Z',
  productId: 'produto-teste',
  offerCode: 'principal',
  orderId: 'HP-1',
  buyerRef: buyer,
  grossCents: 4700,
  platformFeeCents: 470,
  currency: 'BRL',
  paymentMethod: 'pix',
  ...o,
});

describe('Eventos de pagamento', () => {
  test('recusa e-mail em claro e buyerRef fora do formato', () => {
    assert.throws(() => parseCommerceEvent(ev({ buyerRef: 'fulano@exemplo.com' })), ValidationError);
    assert.throws(() => parseCommerceEvent(ev({ buyerRef: 'abc' })), ValidationError);
    assert.throws(() => parseCommerceEvent(ev({ type: 'purchase.maybe' })), ValidationError);
  });

  test('compra aprovada: receita, taxa, acesso e e-mail que exige aprovação', () => {
    const p = planCommerceEvent(parseCommerceEvent(ev()), true);
    assert.deepEqual(
      p.ledger.map((l) => [l.category, l.amountCents]),
      [
        ['gross_revenue', 4700],
        ['platform_fee', 470],
      ],
    );
    assert.ok(p.ledger.every((l) => l.source.startsWith('sandbox:')));
    assert.deepEqual(
      p.actions.map((a) => a.kind),
      ['grant_access', 'send_email', 'support_task'],
    );
    assert.equal(p.actions.find((a) => a.kind === 'send_email')?.requiresApproval, true);
  });

  test('reembolso e chargeback revogam acesso; carrinho abandonado exige consentimento e aprovação', () => {
    const r = planCommerceEvent(parseCommerceEvent(ev({ type: 'purchase.refunded' })), true);
    assert.equal(r.ledger[0]?.category, 'refund');
    assert.ok(r.actions.some((a) => a.kind === 'revoke_access'));
    const c = planCommerceEvent(parseCommerceEvent(ev({ type: 'purchase.chargeback' })), true);
    assert.ok(c.actions.some((a) => a.kind === 'notify_luis'));
    const cart = planCommerceEvent(parseCommerceEvent(ev({ type: 'cart.abandoned', grossCents: 0 })), true);
    assert.equal(cart.ledger.length, 0);
    assert.equal(cart.actions[0]?.requiresApproval, true);
    assert.match(cart.actions[0]?.detail ?? '', /LGPD/);
  });

  test('duplicidade: mesmo id ou mesmo pedido e tipo não é processado de novo', () => {
    const store = new CommerceEventStore(new DatabaseSync(':memory:'));
    const first = store.process(ev(), { sandbox: true, connected: false });
    assert.equal(first.duplicate, false);
    assert.equal(store.process(ev(), { sandbox: true, connected: false }).duplicate, true);
    const resent = store.process(ev({ providerEventId: 'evt-reenviado' }), {
      sandbox: true,
      connected: false,
    });
    assert.equal(resent.duplicate, true, 'reenvio com outro id, mesmo pedido');
    assert.equal(resent.actions.length, 0);
    assert.throws(
      () => store.process(ev({ grossCents: 9900 }), { sandbox: true, connected: false }),
      ConflictError,
    );
    const refund = store.process(ev({ providerEventId: 'evt-2', type: 'purchase.refunded' }), {
      sandbox: true,
      connected: false,
    });
    assert.equal(refund.duplicate, false, 'outro tipo do mesmo pedido é outro evento');
    assert.equal(store.list().length, 2);
  });

  test('evento real é recusado enquanto a integração não estiver conectada', () => {
    const store = new CommerceEventStore(new DatabaseSync(':memory:'));
    assert.throws(() => store.process(ev(), { sandbox: false, connected: false }), PermissionDeniedError);
    assert.equal(store.list().length, 0);
  });

  test('token do webhook comparado em tempo constante', () => {
    assert.equal(verifyWebhookToken('abc', 'abc'), true);
    assert.equal(verifyWebhookToken('abd', 'abc'), false);
    assert.equal(verifyWebhookToken(undefined, 'abc'), false);
    assert.equal(verifyWebhookToken('abc', undefined), false);
  });
});
