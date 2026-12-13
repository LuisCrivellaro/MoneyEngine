import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ValidationError } from '../../shared/src/index.ts';
import { cac, evaluateSpend, LedgerStore, roas, summarize } from '../src/index.ts';

const src = 'teste-unitario';

describe('Ledger e resumo', () => {
  test('faturamento não é lucro: deduções, custos variáveis e fixos', () => {
    const l = new LedgerStore(':memory:');
    const add = (
      category: Parameters<LedgerStore['add']>[0]['category'],
      amountCents: number,
      settledOn: string | null = null,
    ) =>
      l.add({
        occurredOn: '2026-12-10',
        settledOn,
        category,
        amountCents,
        currency: 'BRL',
        productId: 'p1',
        source: src,
      });
    add('gross_revenue', 100_000, '2026-12-11');
    add('platform_fee', 10_000);
    add('tax', 6_000);
    add('refund', 4_000, '2026-12-12');
    add('ad_spend', 50_000, '2026-12-10');
    add('ai_cost', 2_000, '2026-12-10');
    add('infrastructure', 5_000, '2026-12-10');
    l.add({
      occurredOn: '2026-12-10',
      settledOn: null,
      category: 'gross_revenue',
      amountCents: 999,
      currency: 'USD',
      productId: 'p1',
      source: src,
    });
    const s = summarize(l.list(), { from: '2026-12-01', to: '2026-12-31', currency: 'BRL' });
    assert.equal(s.grossRevenue, 100_000);
    assert.equal(s.netRevenue, 80_000);
    assert.equal(s.contributionMargin, 28_000);
    assert.equal(s.contributionMarginBps, 3500);
    assert.equal(s.operatingProfit, 23_000);
    assert.equal(s.cashIn, 100_000);
    assert.equal(s.cashOut, 61_000);
    assert.equal(s.netCashFlow, 39_000);
    assert.equal(summarize(l.list(), { from: '2026-11-01', to: '2026-11-30', currency: 'BRL' }).entries, 0);
    l.close();
  });
  test('lançamentos são imutáveis e exigem fonte', () => {
    const l = new LedgerStore(':memory:');
    const e = l.add({
      occurredOn: '2026-12-10',
      settledOn: null,
      category: 'tax',
      amountCents: 1,
      currency: 'BRL',
      productId: null,
      source: src,
    });
    assert.throws(
      () => l.db.prepare('UPDATE ledger_entries SET amount_cents = 2 WHERE id = ?').run(e.id),
      /imutáveis/,
    );
    assert.throws(() => l.db.prepare('DELETE FROM ledger_entries').run(), /imutáveis/);
    assert.throws(
      () =>
        l.add({
          occurredOn: '2026-12-10',
          settledOn: null,
          category: 'tax',
          amountCents: 1,
          currency: 'BRL',
          productId: null,
          source: '',
        }),
      ValidationError,
    );
    assert.throws(
      () =>
        l.add({
          occurredOn: '2026-12-10',
          settledOn: null,
          category: 'tax',
          amountCents: -5,
          currency: 'BRL',
          productId: null,
          source: src,
        }),
      ValidationError,
    );
    l.close();
  });
  test('indicadores', () => {
    assert.equal(roas(30_000, 10_000), 3);
    assert.equal(roas(1, 0), null);
    assert.equal(cac(10_000, 4), 2500);
    assert.equal(cac(10_000, 0), null);
  });
});

describe('Guarda de orçamento', () => {
  const policy = { dailyAdBudgetCents: 5_000, maxLossCents: 20_000, maxCacCents: 3_000 };
  const base = { amountCents: 1_000, spentTodayCents: 0, accumulatedProfitCents: 0, currentCacCents: null };
  test('sem orçamento aprovado, tudo bloqueado (padrão do projeto)', () => {
    const v = evaluateSpend({ dailyAdBudgetCents: 0, maxLossCents: 0, maxCacCents: 0 }, base);
    assert.equal(v.decision, 'blocked');
    assert.equal(v.reasons.length, 3);
  });
  test('dentro dos limites: ainda assim requer aprovação humana (nunca aprova sozinha)', () => {
    assert.equal(evaluateSpend(policy, base).decision, 'needs_approval');
  });
  test('bloqueia por orçamento diário, prejuízo máximo e CAC', () => {
    assert.equal(evaluateSpend(policy, { ...base, spentTodayCents: 4_500 }).decision, 'blocked');
    assert.equal(evaluateSpend(policy, { ...base, accumulatedProfitCents: -20_000 }).decision, 'blocked');
    assert.equal(evaluateSpend(policy, { ...base, currentCacCents: 3_001 }).decision, 'blocked');
  });
});
