// Demonstração isolada (drill e2e): resumo de controle financeiro para MEI.
// Não é produto aprovado; serve só para validar o fluxo feature -> teste.

export interface Lancamento {
  data: string; // AAAA-MM-DD
  tipo: 'receita' | 'despesa';
  valorCentavos: number; // inteiro positivo, evita erro de ponto flutuante
  descricao?: string;
}

export interface ResumoMensal {
  mes: string; // AAAA-MM
  receitasCentavos: number;
  despesasCentavos: number;
  saldoCentavos: number;
}

export interface ResumoAnual {
  ano: string;
  meses: ResumoMensal[];
  faturamentoCentavos: number;
  limiteCentavos: number;
  percentualDoLimite: number; // 0..n, com 2 casas
  acimaDoLimite: boolean;
}

const DATA_RE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function validarLancamento(l: Lancamento): void {
  if (!DATA_RE.test(l.data)) throw new Error(`data inválida: ${l.data}`);
  if (l.tipo !== 'receita' && l.tipo !== 'despesa') throw new Error(`tipo inválido: ${String(l.tipo)}`);
  if (!Number.isInteger(l.valorCentavos) || l.valorCentavos <= 0) {
    throw new Error(`valor inválido: ${l.valorCentavos}`);
  }
}

/**
 * Agrupa lançamentos de um ano por mês e compara o faturamento com o limite anual informado.
 * O limite é parâmetro obrigatório: o valor legal vigente deve ser conferido na fonte oficial.
 */
export function resumirAno(lancamentos: Lancamento[], ano: string, limiteCentavos: number): ResumoAnual {
  if (!/^\d{4}$/.test(ano)) throw new Error(`ano inválido: ${ano}`);
  if (!Number.isInteger(limiteCentavos) || limiteCentavos <= 0) throw new Error('limite inválido');

  const porMes = new Map<string, ResumoMensal>();
  for (const l of lancamentos) {
    validarLancamento(l);
    if (!l.data.startsWith(`${ano}-`)) continue;
    const mes = l.data.slice(0, 7);
    const r = porMes.get(mes) ?? { mes, receitasCentavos: 0, despesasCentavos: 0, saldoCentavos: 0 };
    if (l.tipo === 'receita') r.receitasCentavos += l.valorCentavos;
    else r.despesasCentavos += l.valorCentavos;
    r.saldoCentavos = r.receitasCentavos - r.despesasCentavos;
    porMes.set(mes, r);
  }

  const meses = [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes));
  const faturamentoCentavos = meses.reduce((s, m) => s + m.receitasCentavos, 0);
  const percentualDoLimite = Math.round((faturamentoCentavos / limiteCentavos) * 10000) / 100;
  return {
    ano,
    meses,
    faturamentoCentavos,
    limiteCentavos,
    percentualDoLimite,
    acimaDoLimite: faturamentoCentavos > limiteCentavos,
  };
}
