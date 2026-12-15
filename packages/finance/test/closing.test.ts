import assert from 'node:assert/strict';
import { it } from 'node:test';
import { closedPeriod, closePosition } from '../src/closing.ts';
import { summarize } from '../src/ledger.ts';

it('fechamentos no fuso de São Paulo, virada do ano e fevereiro bissexto', () => {
  const d = new Date('2025-01-01T02:00:00Z');
  assert.deepEqual(closedPeriod('daily', d), { from: '2024-12-30', to: '2024-12-30' });
  assert.deepEqual(closedPeriod('weekly', d), { from: '2024-12-23', to: '2024-12-29' });
  assert.deepEqual(closedPeriod('monthly', new Date('2024-03-01T12:00Z')), {
    from: '2024-02-01',
    to: '2024-02-29',
  });
  assert.throws(() => closedPeriod('ano'));
});
it('simulação de fechamento limita distribuição ao caixa livre documentado', () => {
  const t = summarize([], { from: '2026-10-01', to: '2026-10-31', currency: 'BRL' });
  const p = {
    asOf: t.to,
    currency: 'BRL',
    source: 'teste',
    settledBalance: 1000,
    obligations: 400,
    operatingReserve: 500,
    currentAssets: 5000,
    currentLiabilities: 2000,
    profitTax: 50,
    financialExpense: 10,
  };
  const result = closePosition({ ...t, operatingProfit: 2000 }, p);
  assert.equal(result.netEstimate, 1940);
  assert.equal(result.freeBalance, 100);
  assert.equal(result.workingCapital, 3000);
  assert.equal(
    Object.values(result.hypothetical.conservadora).reduce((a, b) => a + b),
    100,
  );
  assert.throws(() => closePosition(t, { ...p, currency: 'EUR' }));
  assert.throws(() => closePosition(t, { ...p, asOf: t.from }));
});
