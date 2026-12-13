import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Lancamento, resumirAno } from '../src/resumo.ts';

const LIMITE = 100_000_00; // valor fictício de teste, não é o limite legal

test('agrupa por mês, calcula saldo e ignora outro ano', () => {
  const ls: Lancamento[] = [
    { data: '2026-02-10', tipo: 'receita', valorCentavos: 500_00 },
    { data: '2026-01-05', tipo: 'receita', valorCentavos: 1_000_00 },
    { data: '2026-01-20', tipo: 'despesa', valorCentavos: 300_00 },
    { data: '2025-12-31', tipo: 'receita', valorCentavos: 9_999_00 },
  ];
  const r = resumirAno(ls, '2026', LIMITE);
  assert.deepEqual(
    r.meses.map((m) => [m.mes, m.receitasCentavos, m.despesasCentavos, m.saldoCentavos]),
    [
      ['2026-01', 1_000_00, 300_00, 700_00],
      ['2026-02', 500_00, 0, 500_00],
    ],
  );
  assert.equal(r.faturamentoCentavos, 1_500_00);
  assert.equal(r.percentualDoLimite, 1.5);
  assert.equal(r.acimaDoLimite, false);
});

test('sinaliza faturamento acima do limite', () => {
  const r = resumirAno([{ data: '2026-03-01', tipo: 'receita', valorCentavos: LIMITE + 1 }], '2026', LIMITE);
  assert.equal(r.acimaDoLimite, true);
});

test('rejeita entradas inválidas', () => {
  assert.throws(() =>
    resumirAno([{ data: '2026-13-01', tipo: 'receita', valorCentavos: 1 }], '2026', LIMITE),
  );
  assert.throws(() =>
    resumirAno([{ data: '2026-01-01', tipo: 'receita', valorCentavos: -5 }], '2026', LIMITE),
  );
  assert.throws(() =>
    resumirAno([{ data: '2026-01-01', tipo: 'receita', valorCentavos: 1.5 }], '2026', LIMITE),
  );
  assert.throws(() => resumirAno([], '26', LIMITE));
  assert.throws(() => resumirAno([], '2026', 0));
});
