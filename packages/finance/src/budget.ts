/**
 * Guarda financeira. Nunca aprova gasto sozinha: o melhor resultado possível é
 * "needs_approval" (vai para o Luis). Limites vêm de configs/operation.json ou da decisão do Luis.
 */

export interface BudgetPolicy {
  /** Orçamento diário de anúncios aprovado pelo Luis (centavos). 0 = nenhum gasto autorizado. */
  dailyAdBudgetCents: number;
  /** Prejuízo máximo acumulado aceito para o produto/campanha (centavos). 0 = nenhum. */
  maxLossCents: number;
  /** CAC máximo aceito (centavos). 0 = não definido (bloqueia). */
  maxCacCents: number;
}

export interface SpendProposal {
  amountCents: number;
  /** Gasto já realizado hoje na mesma conta/campanha. */
  spentTodayCents: number;
  /** Resultado acumulado (lucro operacional) do produto/campanha; negativo = prejuízo. */
  accumulatedProfitCents: number;
  /** CAC atual observado, se houver vendas. */
  currentCacCents: number | null;
}

export type SpendVerdict =
  { decision: 'blocked'; reasons: string[] } | { decision: 'needs_approval'; reasons: string[] };

export function evaluateSpend(policy: BudgetPolicy, p: SpendProposal): SpendVerdict {
  const blocked: string[] = [];
  if (!Number.isInteger(p.amountCents) || p.amountCents <= 0) blocked.push('Valor do gasto inválido');
  if (policy.dailyAdBudgetCents <= 0) blocked.push('Nenhum orçamento diário aprovado (defina com o Luis)');
  else if (p.spentTodayCents + p.amountCents > policy.dailyAdBudgetCents)
    blocked.push(
      `Ultrapassa o orçamento diário (${p.spentTodayCents + p.amountCents} > ${policy.dailyAdBudgetCents})`,
    );
  if (policy.maxLossCents <= 0) blocked.push('Limite de prejuízo não definido');
  else if (-p.accumulatedProfitCents >= policy.maxLossCents)
    blocked.push(
      `Limite de prejuízo atingido (${-p.accumulatedProfitCents} >= ${policy.maxLossCents}): pausar`,
    );
  if (policy.maxCacCents <= 0) blocked.push('CAC máximo não definido');
  else if (p.currentCacCents !== null && p.currentCacCents > policy.maxCacCents)
    blocked.push(`CAC atual ${p.currentCacCents} acima do máximo ${policy.maxCacCents}`);
  if (blocked.length) return { decision: 'blocked', reasons: blocked };
  return {
    decision: 'needs_approval',
    reasons: ['Gasto dentro dos limites; requer aprovação humana explícita'],
  };
}
