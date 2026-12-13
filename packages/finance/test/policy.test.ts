import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { findRootDir, ValidationError } from '../../shared/src/index.ts';
import {
  checkSpend,
  type FinancePolicy,
  type LedgerEntry,
  maxCac,
  parseFinancePolicy,
  reconcile,
  type SpendCheckInput,
} from '../src/index.ts';

const approved: FinancePolicy = {
  status: 'approved',
  approvedBy: 'luis',
  approvedOn: '2026-12-13',
  currency: 'BRL',
  dailyAdBudgetCents: 5_000,
  monthlyAdBudgetCents: 100_000,
  maxLossCents: 30_000,
  maxCacCents: 4_000,
  cashReserveCents: 50_000,
  minWorkingCapitalCents: 20_000,
};
const spend: SpendCheckInput = {
  amountCents: 2_000,
  spentTodayCents: 0,
  spentMonthCents: 0,
  accumulatedProfitCents: 0,
  currentCacCents: null,
  cashBalanceCents: 200_000,
};

describe('Política financeira', () => {
  test('a política versionada é rascunho e bloqueia qualquer gasto', () => {
    const p = parseFinancePolicy(
      JSON.parse(fs.readFileSync(path.join(findRootDir(), 'configs', 'finance-policy.json'), 'utf8')),
    );
    assert.equal(p.status, 'draft');
    const v = checkSpend(p, spend);
    assert.equal(v.decision, 'blocked');
    assert.match(v.reasons.join(' '), /rascunho/);
  });
  test('aprovação exige o Luis e data; diário não passa do mensal', () => {
    assert.throws(() => parseFinancePolicy({ ...approved, approvedBy: 'orchestrator' }), ValidationError);
    assert.throws(() => parseFinancePolicy({ ...approved, approvedOn: null }), ValidationError);
    assert.throws(() => parseFinancePolicy({ ...approved, dailyAdBudgetCents: 200_000 }), ValidationError);
  });
  test('melhor resultado possível é pedir aprovação ao Luis', () => {
    assert.equal(checkSpend(approved, spend).decision, 'needs_approval');
  });
  test('orçamento diário, mensal, prejuízo, CAC, reserva e caixa desconhecido bloqueiam', () => {
    const blocked = (o: Partial<typeof spend>, re: RegExp) => {
      const v = checkSpend(approved, { ...spend, ...o });
      assert.equal(v.decision, 'blocked');
      assert.match(v.reasons.join(' | '), re);
    };
    blocked({ spentTodayCents: 4_000 }, /orçamento diário/);
    blocked({ spentMonthCents: 99_000 }, /orçamento mensal/);
    blocked({ accumulatedProfitCents: -30_000 }, /prejuízo/);
    blocked({ currentCacCents: 4_500 }, /CAC/);
    blocked({ cashBalanceCents: 71_000 }, /reserva de caixa/);
    blocked({ cashBalanceCents: null }, /caixa desconhecido/);
  });
});

describe('CAC máximo', () => {
  test('desconta taxas, impostos, reembolsos e custos por venda antes da margem', () => {
    const r = maxCac({
      priceCents: 9_700,
      platformFeeBps: 999,
      platformFixedFeeCents: 100,
      taxBps: 600,
      refundBps: 500,
      infraPerSaleCents: 50,
      supportPerSaleCents: 100,
      aiPerSaleCents: 30,
      targetMarginBps: 2_000,
    });
    // deduções: 969 + 100 + 582 + 485 = 2136; variáveis: 180; contribuição: 7384; margem: 1940
    assert.equal(r.deductionsCents, 2_136);
    assert.equal(r.contributionBeforeAdsCents, 7_384);
    assert.equal(r.maxCacCents, 5_444);
    assert.ok(r.viable);
  });
  test('oferta barata demais fica inviável para mídia paga', () => {
    const r = maxCac({
      priceCents: 1_000,
      platformFeeBps: 1_000,
      platformFixedFeeCents: 200,
      taxBps: 600,
      refundBps: 500,
      infraPerSaleCents: 100,
      supportPerSaleCents: 200,
      aiPerSaleCents: 0,
      targetMarginBps: 3_000,
    });
    assert.equal(r.viable, false);
    assert.throws(
      () =>
        maxCac({
          ...{ priceCents: 0 },
          platformFeeBps: 0,
          platformFixedFeeCents: 0,
          taxBps: 0,
          refundBps: 0,
          infraPerSaleCents: 0,
          supportPerSaleCents: 0,
          aiPerSaleCents: 0,
          targetMarginBps: 0,
        }),
      ValidationError,
    );
  });
});

describe('Reconciliação', () => {
  const entry = (id: string, amountCents: number): LedgerEntry => ({
    id,
    occurredOn: '2026-12-10',
    settledOn: null,
    category: 'gross_revenue',
    amountCents,
    currency: 'BRL',
    productId: 'teste',
    source: 'export TESTE',
  });
  test('confere por id e aponta divergências nos dois sentidos', () => {
    const r = reconcile(
      [entry('v1', 9_700), entry('v2', 9_700), entry('v3', 9_700)],
      [
        {
          id: 'v1',
          occurredOn: '2026-12-10',
          category: 'gross_revenue',
          amountCents: 9_700,
          currency: 'BRL',
        },
        {
          id: 'v2',
          occurredOn: '2026-12-10',
          category: 'gross_revenue',
          amountCents: 4_850,
          currency: 'BRL',
        },
        {
          id: 'v4',
          occurredOn: '2026-12-11',
          category: 'gross_revenue',
          amountCents: 9_700,
          currency: 'BRL',
        },
      ],
    );
    assert.equal(r.matched, 1);
    assert.deepEqual(
      r.amountMismatches.map((m) => m.id),
      ['v2'],
    );
    assert.deepEqual(
      r.missingInLedger.map((m) => m.id),
      ['v4'],
    );
    assert.deepEqual(
      r.missingInExternal.map((m) => m.id),
      ['v3'],
    );
    assert.equal(r.ok, false);
    assert.ok(
      reconcile(
        [entry('v1', 1)],
        [{ id: 'v1', occurredOn: '2026-12-10', category: 'gross_revenue', amountCents: 1, currency: 'BRL' }],
      ).ok,
    );
  });
});
