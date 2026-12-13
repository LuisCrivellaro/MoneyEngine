import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  diffRegistry,
  findDuplicates,
  independentSources,
  needsReview,
  type OpportunityRecord,
  opportunityGate,
  SCORE_CRITERIA,
  SCORE_KEYS,
  type ScoreCriterion,
  scoreOpportunity,
} from '../src/index.ts';

const just = Object.fromEntries(SCORE_KEYS.map((k) => [k, 'motivo'])) as Record<ScoreCriterion, string>;
const full = Object.fromEntries(SCORE_KEYS.map((k) => [k, SCORE_CRITERIA[k].max])) as Record<
  ScoreCriterion,
  number
>;

describe('Pontuação de oportunidades (0-100)', () => {
  test('pesos somam 100 e nota máxima é 100', () => {
    assert.equal(
      SCORE_KEYS.reduce((s, k) => s + SCORE_CRITERIA[k].max, 0),
      100,
    );
    assert.equal(scoreOpportunity({ parts: full, justifications: just, confidence: 'alta' }).total, 100);
  });
  test('recusa nota fora da faixa, não inteira ou sem justificativa', () => {
    assert.throws(() =>
      scoreOpportunity({ parts: { ...full, demanda: 21 }, justifications: just, confidence: 'alta' }),
    );
    assert.throws(() =>
      scoreOpportunity({ parts: { ...full, margem: 2.5 }, justifications: just, confidence: 'alta' }),
    );
    assert.throws(() =>
      scoreOpportunity({ parts: full, justifications: { ...just, escalabilidade: ' ' }, confidence: 'alta' }),
    );
    assert.throws(() =>
      scoreOpportunity({ parts: full, justifications: just, confidence: 'certa' as 'alta' }),
    );
  });
  test('fontes independentes contam domínios distintos e ignoram hipóteses', () => {
    assert.equal(
      independentSources([
        { url: 'https://www.reddit.com/r/a', kind: 'demanda_observada' },
        { url: 'https://reddit.com/r/b', kind: 'demanda_observada' },
        { url: 'https://g2.com/x', kind: 'intencao_de_compra' },
        { url: 'https://exemplo.com', kind: 'hipotese' },
        { url: 'não é url', kind: 'demanda_observada' },
      ]),
      2,
    );
  });
  test('nota alta com evidência fraca não vira finalista', () => {
    const s = scoreOpportunity({ parts: full, justifications: just, confidence: 'baixa' });
    const weak = opportunityGate(s, [{ url: 'https://a.com', kind: 'demanda_observada' }]);
    assert.equal(weak.decision, 'investigar');
    assert.ok(weak.reasons.some((r) => r.includes('confiança baixa')));
    assert.ok(weak.reasons.some((r) => r.includes('mínimo 3')));
    const ok = opportunityGate(scoreOpportunity({ parts: full, justifications: just, confidence: 'media' }), [
      { url: 'https://a.com', kind: 'demanda_observada' },
      { url: 'https://b.com', kind: 'intencao_de_compra' },
      { url: 'https://c.com', kind: 'compra_comprovada' },
    ]);
    assert.equal(ok.decision, 'finalista');
    const low = Object.fromEntries(SCORE_KEYS.map((k) => [k, 0])) as Record<ScoreCriterion, number>;
    assert.equal(
      opportunityGate(scoreOpportunity({ parts: low, justifications: just, confidence: 'alta' }), [])
        .decision,
      'rejeitar',
    );
  });
});

const rec = (id: string, name: string, extra: Partial<OpportunityRecord> = {}): OpportunityRecord => ({
  id,
  name,
  updatedAt: '2026-12-13T00:00:00.000Z',
  ...extra,
});

describe('Registro de oportunidades entre rodadas', () => {
  test('duplicatas por nome parecido (sem acento e conectivos) ou mesmo concorrente principal', () => {
    const groups = findDuplicates([
      rec('a', 'Gerador de orçamentos para prestadores de serviço'),
      rec('b', 'Gerador orcamentos prestadores servico'),
      rec('c', 'Agenda para salão', { competitors: ['Trinks'] }),
      rec('d', 'Sistema de agendamento de beleza', { competitors: ['trinks'] }),
      rec('e', 'Extensão para LinkedIn'),
      rec('f', 'Precificação para confeiteiras'),
      rec('g', 'Precificação de confeitaria'),
      rec('h', 'Kit de planilhas para pequeno negócio'),
      rec('i', 'Planilha de controle de estoque'),
    ]);
    assert.deepEqual(groups.map((g) => g.sort()).sort(), [
      ['a', 'b'],
      ['c', 'd'],
      ['f', 'g'],
    ]);
  });
  test('diff: novas, removidas, nota, preço e concorrente novo', () => {
    const prev = [
      rec('a', 'A', {
        score: 60,
        competitors: ['X'],
        prices: [
          { product: 'X Pro', url: 'u', amountCents: 1000, currency: 'USD', capturedAt: '2026-11-01' },
        ],
      }),
      rec('b', 'B'),
    ];
    const next = [
      rec('a', 'A', {
        score: 66,
        competitors: ['X', 'Y'],
        prices: [
          { product: 'X Pro', url: 'u', amountCents: 1000, currency: 'USD', capturedAt: '2026-11-01' },
          { product: 'x pro', url: 'u', amountCents: 1500, currency: 'USD', capturedAt: '2026-12-13' },
        ],
      }),
      rec('c', 'C'),
    ];
    const d = diffRegistry(prev, next);
    assert.deepEqual(d.added, ['c']);
    assert.deepEqual(d.removed, ['b']);
    assert.deepEqual(d.scoreChanges, [{ id: 'a', from: 60, to: 66 }]);
    assert.equal(d.priceChanges[0]?.changeBps, 5000);
    assert.deepEqual(d.newCompetitors, [{ id: 'a', competitors: ['Y'] }]);
    assert.deepEqual(needsReview(next, d, '2026-12-13T00:00:00.000Z'), ['a']);
    const old = [rec('z', 'Z', { updatedAt: '2026-10-01T00:00:00.000Z' })];
    const rejected = [rec('r', 'R', { updatedAt: '2026-01-01T00:00:00.000Z', status: 'rejeitada' })];
    assert.deepEqual(needsReview([...old, ...rejected], diffRegistry([], []), '2026-12-13T00:00:00.000Z'), [
      'z',
    ]);
  });
});
