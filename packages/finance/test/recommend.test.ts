import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { type LedgerEntry, recommendProduct, summarize } from '../src/index.ts';

let n = 0;
const e = (category: LedgerEntry['category'], amountCents: number, day = '2026-12-10'): LedgerEntry => ({
  id: `e${n++}`,
  occurredOn: day,
  settledOn: day,
  category,
  amountCents,
  currency: 'BRL',
  productId: 'p',
  source: 'teste',
});
const sum = (entries: LedgerEntry[]) =>
  summarize(entries, { from: '2026-12-01', to: '2026-12-31', currency: 'BRL', productId: 'p' });
const base = { previous: null, newCustomers: null, maxCacCents: 2673, maxLossCents: 0 };

describe('Recomendação por produto', () => {
  test('custos fixos podem consumir a contribuição e superar o prejuízo máximo', () => {
    const current = sum([e('gross_revenue', 1000), e('infrastructure', 1500)]);
    assert.equal(recommendProduct({ ...base, current, sales: 1 }).decision, 'pausar');
  });
  test('sem dados: manter em observação', () => {
    assert.equal(recommendProduct({ ...base, current: sum([]), sales: 0 }).decision, 'manter');
  });

  test('ROAS acima de 1 com margem negativa: aviso explícito e otimizar ou pausar', () => {
    const cur = sum([
      e('gross_revenue', 100_000),
      e('platform_fee', 10_000),
      e('tax', 6_000),
      e('ad_spend', 90_000),
    ]);
    const r = recommendProduct({ ...base, current: cur, sales: 20, maxLossCents: 5_000 });
    assert.equal(r.metrics.roas, 1.11);
    assert.ok(r.warnings.some((w) => /ROAS não é lucro/.test(w)));
    assert.equal(r.decision, 'pausar', 'prejuízo passou do limite');
    assert.equal(
      recommendProduct({ ...base, current: cur, sales: 20, maxLossCents: 50_000 }).decision,
      'otimizar',
    );
  });

  test('dois períodos negativos sem melhora: descontinuar', () => {
    const prev = sum([e('gross_revenue', 50_000), e('ad_spend', 60_000)]);
    const cur = sum([e('gross_revenue', 40_000), e('ad_spend', 70_000)]);
    assert.equal(
      recommendProduct({ ...base, current: cur, previous: prev, sales: 10, maxLossCents: 999_999 }).decision,
      'descontinuar',
    );
  });

  test('reembolso alto ou chargeback acima de 1%: pausar', () => {
    const refunds = sum([e('gross_revenue', 100_000), e('refund', 20_000)]);
    assert.equal(recommendProduct({ ...base, current: refunds, sales: 40 }).decision, 'pausar');
    const cb = sum([e('gross_revenue', 100_000), e('chargeback', 2_000)]);
    assert.equal(recommendProduct({ ...base, current: cb, sales: 40 }).decision, 'pausar');
  });

  test('lucro com folga, CAC 20% abaixo do máximo e amostra suficiente: escalar aos poucos', () => {
    const cur = sum([
      e('gross_revenue', 141_000),
      e('platform_fee', 14_100),
      e('tax', 8_460),
      e('ad_spend', 60_000),
    ]);
    const input = {
      ...base,
      current: cur,
      sales: 30,
      newCustomers: 30,
      reconciled: true,
      attributionClosed: true,
    };
    assert.notEqual(recommendProduct({ ...input, attributionClosed: false }).decision, 'escalar');
    assert.notEqual(recommendProduct({ ...input, reconciled: false }).decision, 'escalar');
    const unknown = recommendProduct({ ...input, newCustomers: null });
    assert.equal(unknown.metrics.cacCents, null);
    assert.notEqual(unknown.decision, 'escalar');
    const r = recommendProduct(input);
    assert.equal(r.metrics.cacCents, 2000);
    assert.equal(r.decision, 'escalar');
    assert.ok(r.reasons.some((x) => /aprovação do Luis/.test(x)));
  });

  test('CAC acima do máximo com margem positiva: otimizar; amostra pequena impede escalar', () => {
    const cur = sum([e('gross_revenue', 141_000), e('ad_spend', 90_000)]);
    assert.equal(
      recommendProduct({ ...base, current: cur, sales: 30, newCustomers: 30 }).decision,
      'otimizar',
    );
    const small = sum([e('gross_revenue', 141_000), e('ad_spend', 20_000)]);
    const r = recommendProduct({ ...base, current: small, sales: 10 });
    assert.equal(r.decision, 'manter');
    assert.ok(r.warnings.some((w) => /Amostra pequena/.test(w)));
  });
});
