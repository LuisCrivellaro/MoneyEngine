import { ValidationError } from '../../shared/src/index.ts';
import { formatMoney, type PeriodSummary } from './ledger.ts';

/**
 * Workflow 08: recomendação por produto a partir do resultado real do período (ledger).
 * A decisão olha lucro (margem de contribuição e lucro operacional), CAC contra o CAC máximo,
 * reembolsos e chargebacks. ROAS aparece só como informação: ROAS positivo não é lucro.
 * É recomendação para o Luis; nada aqui mexe em orçamento ou campanha.
 */

export const RECOMMENDATIONS = ['escalar', 'manter', 'otimizar', 'pausar', 'descontinuar'] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

export interface RecommendInput {
  current: PeriodSummary;
  /** Período anterior do mesmo produto (para tendência); null se não houver. */
  previous: PeriodSummary | null;
  /** Vendas aprovadas no período (número de pedidos). */
  sales: number;
  /** Novos clientes vindos de mídia paga (para o CAC); null mantém o CAC desconhecido. */
  newCustomers: number | null;
  /** CAC máximo aprovado para o produto (centavos); null se ainda não definido. */
  maxCacCents: number | null;
  /** Prejuízo máximo aceito no período (centavos, da política financeira); 0 = nenhum. */
  maxLossCents: number;
  /** Amostra mínima para decidir escalar (padrão 30 vendas). */
  minSample?: number;
  attributionClosed?: boolean;
  reconciled?: boolean;
}

export interface RecommendOutput {
  decision: Recommendation;
  reasons: string[];
  warnings: string[];
  metrics: {
    operatingProfitCents: number;
    contributionMarginCents: number;
    contributionMarginBps: number | null;
    cacCents: number | null;
    roas: number | null;
    refundRateBps: number | null;
    chargebackRateBps: number | null;
  };
}

const bps = (part: number, total: number) => (total > 0 ? Math.round((part * 10_000) / total) : null);
export function recommendProduct(i: RecommendInput): RecommendOutput {
  const c = i.current;
  const minSample = i.minSample ?? 30;
  const brl = (centavos: number) => formatMoney(centavos, c.currency);
  const customers = i.newCustomers ?? 0;
  if (
    ![customers, i.sales, i.maxLossCents, i.maxCacCents ?? 0, minSample].every(
      (x) => Number.isSafeInteger(x) && x >= 0,
    ) ||
    customers > i.sales ||
    minSample === 0
  )
    throw new ValidationError('Volume ou limite inválido');
  const cacCents = c.adSpend > 0 && customers > 0 ? Math.round(c.adSpend / customers) : null;
  const roas = c.adSpend > 0 ? Math.round((c.grossRevenue / c.adSpend) * 100) / 100 : null;
  const metrics = {
    operatingProfitCents: c.operatingProfit,
    contributionMarginCents: c.contributionMargin,
    contributionMarginBps: c.contributionMarginBps,
    cacCents,
    roas,
    refundRateBps: bps(c.refunds, c.grossRevenue),
    chargebackRateBps: bps(c.chargebacks, c.grossRevenue),
  };
  const reasons: string[] = [];
  const warnings: string[] = [];
  if (roas !== null && roas > 1 && c.contributionMargin < 0)
    warnings.push(`ROAS ${roas} parece bom, mas a margem de contribuição é negativa: ROAS não é lucro.`);
  if (i.sales < minSample)
    warnings.push(`Amostra pequena (${i.sales} vendas; mínimo ${minSample} para escalar).`);
  if (i.maxCacCents === null)
    warnings.push('CAC máximo não definido: rode `me finance max-cac` e registre na política.');

  if (c.adSpend > 0 && cacCents === null)
    warnings.push('CAC indisponível. Confirmar novos clientes pagos sem contar recompras.');
  if (i.attributionClosed !== true || i.reconciled !== true)
    warnings.push('Aguardar atribuição fechada e conciliação antes de escalar.');
  if (c.entries === 0) {
    reasons.push('Sem vendas e sem gasto no período: não há dado para decidir.');
    return { decision: 'manter', reasons, warnings, metrics };
  }
  if ((metrics.chargebackRateBps ?? 0) > 100) {
    reasons.push(
      `Chargebacks em ${(metrics.chargebackRateBps ?? 0) / 100}% da receita (limite 1%): risco de bloqueio na plataforma.`,
    );
    return { decision: 'pausar', reasons, warnings, metrics };
  }
  if ((metrics.refundRateBps ?? 0) > 1500) {
    reasons.push(
      `Reembolsos em ${(metrics.refundRateBps ?? 0) / 100}% da receita (limite 15%): revisar promessa e entrega antes de vender mais.`,
    );
    return { decision: 'pausar', reasons, warnings, metrics };
  }
  if (c.contributionMargin < 0) {
    const loss = -c.operatingProfit;
    if (
      i.previous &&
      i.previous.contributionMargin < 0 &&
      c.contributionMargin <= i.previous.contributionMargin
    ) {
      reasons.push(
        `Margem de contribuição negativa em dois períodos seguidos (${brl(i.previous.contributionMargin)} → ${brl(c.contributionMargin)}), sem melhora.`,
      );
      return { decision: 'descontinuar', reasons, warnings, metrics };
    }
    if (loss > i.maxLossCents) {
      reasons.push(`Prejuízo de ${brl(loss)} passou do limite aceito (${brl(i.maxLossCents)}).`);
      return { decision: 'pausar', reasons, warnings, metrics };
    }
    reasons.push(
      `Margem de contribuição negativa (${brl(c.contributionMargin)}) dentro do limite de prejuízo: corrigir oferta, CAC ou custos.`,
    );
    return { decision: 'otimizar', reasons, warnings, metrics };
  }
  if (c.operatingProfit <= 0) {
    const over = -c.operatingProfit > i.maxLossCents;
    reasons.push(
      `Resultado operacional ${brl(c.operatingProfit)} após custos fixos. Revisar antes de ampliar.`,
    );
    return { decision: over ? 'pausar' : 'otimizar', reasons, warnings, metrics };
  }
  if (cacCents !== null && i.maxCacCents !== null && cacCents > i.maxCacCents) {
    reasons.push(
      `CAC ${brl(cacCents)} acima do máximo ${brl(i.maxCacCents)}, embora a margem ainda seja positiva.`,
    );
    return { decision: 'otimizar', reasons, warnings, metrics };
  }
  const marginBps = c.contributionMarginBps ?? 0;
  const cacOk =
    i.reconciled === true &&
    i.attributionClosed === true &&
    cacCents !== null &&
    i.maxCacCents !== null &&
    cacCents <= i.maxCacCents * 0.8;
  if (marginBps >= 2000 && c.operatingProfit > 0 && cacOk && i.sales >= minSample && i.maxCacCents !== null) {
    reasons.push(
      `Lucro operacional ${brl(c.operatingProfit)}, margem ${marginBps / 100}%, CAC com folga de 20% ou mais e amostra de ${i.sales} vendas.`,
    );
    reasons.push(
      'Escalar aos poucos (ex.: +20% de orçamento por vez), com aprovação do Luis e nova leitura a cada degrau.',
    );
    return { decision: 'escalar', reasons, warnings, metrics };
  }
  if (marginBps < 1000) {
    reasons.push(`Margem de contribuição baixa (${marginBps / 100}%): pouca folga para custos e reembolsos.`);
    return { decision: 'otimizar', reasons, warnings, metrics };
  }
  reasons.push(`Lucro positivo (${brl(c.operatingProfit)}). Faltam evidências ou margem para escalar.`);
  return { decision: 'manter', reasons, warnings, metrics };
}
