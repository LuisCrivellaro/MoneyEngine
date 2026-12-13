import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ValidationError } from '../../shared/src/index.ts';
import {
  adMetrics,
  breakEvenUnits,
  ltvProjected,
  paybackMonths,
  readAdSet,
  scenarios,
  type UnitEconomicsInput,
  unitEconomics,
  withUtm,
} from '../src/index.ts';

// Preço R$ 97; gateway 9,99% + R$ 1; imposto 6%; reembolso 5%; infra R$ 0,50; suporte R$ 1; IA R$ 0,50; CAC R$ 30.
const unit: UnitEconomicsInput = {
  priceCents: 9_700,
  platformFeeBps: 999,
  platformFixedFeeCents: 100,
  taxBps: 600,
  refundBps: 500,
  infraPerSaleCents: 50,
  supportPerSaleCents: 100,
  aiPerSaleCents: 50,
  cacCents: 3_000,
};

describe('economia unitária', () => {
  test('lucro por venda conferido à mão', () => {
    const u = unitEconomics(unit);
    // deduções: 969 + 100 + 582 + 485 = 2136; variáveis 200; margem antes do anúncio 7364
    assert.equal(u.deductionsCents, 2_136);
    assert.equal(u.variableCostsCents, 200);
    assert.equal(u.contributionBeforeAdsCents, 7_364);
    assert.equal(u.profitPerSaleCents, 4_364);
    assert.equal(u.profitMarginBps, 4_499);
    assert.equal(u.breakEvenRoas, 1.32);
  });

  test('CAC maior que a margem dá prejuízo por venda', () => {
    const u = unitEconomics({ ...unit, cacCents: 8_000 });
    assert.equal(u.profitPerSaleCents, -636);
    assert.equal(breakEvenUnits(100_000, u.profitPerSaleCents), null);
  });

  test('ponto de equilíbrio arredonda para cima', () => {
    assert.equal(breakEvenUnits(100_000, 4_364), 23);
    assert.equal(breakEvenUnits(0, 4_364), 0);
  });

  test('cenários são sempre hipótese e separam faturamento de lucro', () => {
    const [pess, base] = scenarios([
      { name: 'pessimista', sales: 10, unit, fixedCostsCents: 100_000 },
      { name: 'base', sales: 40, unit, fixedCostsCents: 100_000 },
    ]);
    assert.equal(pess?.grossRevenueCents, 97_000);
    assert.equal(pess?.operatingProfitCents, 43_640 - 100_000);
    assert.equal(base?.operatingProfitCents, 174_560 - 100_000);
    assert.equal(base?.hypothesis, true);
  });

  test('LTV projetado e payback', () => {
    assert.deepEqual(ltvProjected(7_364, 1.5), { ltvCents: 11_046, hypothesis: true });
    assert.equal(paybackMonths(3_000, 1_000), 3);
    assert.equal(paybackMonths(3_000, 0), null);
    assert.throws(() => ltvProjected(100, 0), ValidationError);
  });

  test('entradas inválidas são recusadas', () => {
    assert.throws(() => unitEconomics({ ...unit, cacCents: -1 }), ValidationError);
    assert.throws(() => unitEconomics({ ...unit, priceCents: 0 }), ValidationError);
  });
});

describe('métricas de mídia', () => {
  const stats = {
    spendCents: 50_000,
    impressions: 100_000,
    clicks: 1_500,
    conversions: 20,
    revenueCents: 194_000,
  };

  test('CTR, CPM, CPC, CPA, conversão e ROAS', () => {
    assert.deepEqual(adMetrics(stats), {
      ctrBps: 150,
      cpmCents: 500,
      cpcCents: 33,
      cpaCents: 2_500,
      conversionRateBps: 133,
      roas: 3.88,
    });
  });

  test('sem denominador vira null, nunca zero', () => {
    const m = adMetrics({ spendCents: 0, impressions: 0, clicks: 0, conversions: 0, revenueCents: 0 });
    assert.equal(m.ctrBps, null);
    assert.equal(m.cpaCents, null);
    assert.equal(m.roas, null);
  });

  test('leitura do conjunto contra o CAC máximo', () => {
    assert.equal(readAdSet(stats, 4_364).verdict, 'candidato_a_escala');
    assert.equal(readAdSet({ ...stats, conversions: 0, spendCents: 5_000 }, 4_364).verdict, 'cortar');
    assert.equal(readAdSet({ ...stats, conversions: 0, spendCents: 2_000 }, 4_364).verdict, 'observar');
    assert.equal(readAdSet({ ...stats, conversions: 2, spendCents: 10_000 }, 4_364).verdict, 'observar');
    // Teste prático da Etapa 04 (conjunto B): CPA acima do máximo e gasto > 3 CACs máximos = cortar mesmo com amostra pequena.
    assert.equal(readAdSet({ ...stats, conversions: 4, spendCents: 30_000 }, 2_673).verdict, 'cortar');
    assert.equal(readAdSet({ ...stats, conversions: 12, spendCents: 60_000 }, 4_364).verdict, 'cortar');
    assert.equal(readAdSet({ ...stats, spendCents: 0 }, 4_364).verdict, 'sem_dados');
    assert.equal(readAdSet({ ...stats, conversions: 12, spendCents: 48_000 }, 4_364).verdict, 'manter');
  });

  test('UTMs padronizadas sem sobrescrever as existentes', () => {
    const u = withUtm('https://exemplo.com/p?a=1&utm_source=manual', {
      source: 'Meta',
      medium: 'Paid Social',
      campaign: 'Lançamento - Dez',
    });
    const p = new URL(u).searchParams;
    assert.equal(p.get('utm_source'), 'manual');
    assert.equal(p.get('utm_medium'), 'paid-social');
    assert.equal(p.get('utm_campaign'), 'lancamento-dez');
    assert.equal(p.get('a'), '1');
  });
});
