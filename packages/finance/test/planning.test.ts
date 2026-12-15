import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allocateProfit, caldaScenarios, convertCents, distributions, reviewSpend } from '../src/planning.ts';

test('Calda simulada: volumes, degraus, margem e giro antes da liquidação', () => {
  const rows = caldaScenarios();
  assert.equal(rows.length, 18);
  for (const row of rows) {
    assert.equal(row.hypothesis, true);
    assert.equal(row.grossRevenueCents, 4900 * row.sales);
    assert.equal(row.operatingProfitCents, row.contributionCents - row.adSpendCents - row.fixedCostsCents);
    assert.ok(row.breakEvenRoas * row.breakEvenCacCents >= 4900);
    assert.ok(row.targetRoas * row.maxCacCents >= 4900);
    assert.equal(row.breakEvenCacCents - row.maxCacCents, 980);
  }
  const mid = rows.slice(6, 12);
  assert.deepEqual(
    mid.map((r) => r.sales),
    [10, 50, 100, 500, 1000, 10000],
  );
  assert.deepEqual(
    mid.map((r) => r.fixedCostsCents),
    [4600, 8500, 8500, 23500, 23500, 128500],
  );
  assert.deepEqual(
    rows.filter((r) => r.sales === 10).map((r) => r.breakEvenCacCents),
    [2416, 3279, 3625],
  );
  assert.equal(mid[0]?.operatingProfitCents, -6810);
  assert.equal(mid[0]?.workingCapitalCents, 48470);
});

test('Simulação de risco: limites isolados, atraso, reserva e autorização', () => {
  const policy = {
    status: 'approved',
    approvedBy: 'luis',
    approvedOn: '2026-01-01',
    currency: 'BRL',
    dailyAdBudgetCents: 100,
    monthlyAdBudgetCents: 500,
    maxLossCents: 100,
    maxCacCents: 100,
    cashReserveCents: 100,
    minWorkingCapitalCents: 100,
  } as const;
  const input = {
    amountCents: 100,
    spentTodayCents: 0,
    spentMonthCents: 0,
    spentWeekCents: 0,
    productMonthCents: 0,
    campaignMonthCents: 0,
    aiTodayCents: 0,
    dailyProfitCents: 0,
    accumulatedProfitCents: 0,
    cashBalanceCents: 370,
    refundableGrossCents: 1000,
    currentCacCents: 100,
    marginBps: 2000,
    reconciled: true,
    attributionClosed: true,
  };
  const limits = {
    weeklyCents: 100,
    productCents: 100,
    campaignCents: 100,
    dailyAiCents: 1,
    dailyLossCents: 100,
    minimumMarginBps: 2000,
    refundReserveBps: 700,
  };
  assert.equal(reviewSpend(policy, input).decision, 'blocked');
  assert.equal(reviewSpend(policy, input, limits).decision, 'needs_approval');
  assert.equal(reviewSpend({ ...policy, status: 'draft' }, input, limits).decision, 'blocked');
  for (const change of [
    { spentWeekCents: 1 },
    { productMonthCents: 1 },
    { campaignMonthCents: 1 },
    { aiTodayCents: 2 },
    { cashBalanceCents: 369 },
    { dailyProfitCents: -1 },
    { accumulatedProfitCents: -1 },
    { marginBps: 1999 },
    { currentCacCents: 101 },
    { currentCacCents: null },
    { reconciled: false },
    { attributionClosed: false },
  ]) {
    assert.equal(
      reviewSpend(policy, { ...input, ...change }, limits).decision,
      'blocked',
      JSON.stringify(change),
    );
  }
  assert.throws(() => reviewSpend(policy, { ...input, spentWeekCents: -1 }, limits));
  assert.throws(() => reviewSpend(policy, input, { ...limits, weeklyCents: Number.NaN }));
});

test('Reinvestimento hipotético preserva giro, impostos e centavos residuais', () => {
  for (const w of Object.values(distributions)) {
    const result = allocateProfit(1000, 1001, 500, 400, w);
    assert.equal(
      Object.values(result).reduce((a, b) => a + b, 0),
      101,
    );
    assert.equal(allocateProfit(-1, 500, 0, 0, w).owners, 0);
    assert.equal(allocateProfit(500, 0, 0, 0, w).ads, 0);
    assert.throws(() => allocateProfit(500, 500, 0, 0, { ...w, ads: 0 }));
  }
});

test('Câmbio hipotético em milionésimos, meio centavo arredonda para cima', () => {
  assert.equal(convertCents(101, 'USD', 'BRL', 5500000), 556);
  assert.equal(convertCents(100, 'EUR', 'USD', 1031250), 103);
  assert.throws(() => convertCents(100, 'EUR', 'EUR', 2000000));
  assert.throws(() => convertCents(100, 'BRL', 'USD', 0));
  assert.throws(() => convertCents(Number.MAX_SAFE_INTEGER, 'USD', 'BRL', 5500000));
});
