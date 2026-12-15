import crypto from 'node:crypto';
import { ValidationError } from '../../shared/src/index.ts';
import type { MarketingConfig } from './config.ts';
import type { Platform, TestVariable, Variation } from './types.ts';

/**
 * Testes A/B estruturados: um teste muda UMA variável; o braço A é o controle. Número de braços
 * limitado por configs/marketing.json para não multiplicar custo. Vencedor só com amostra mínima
 * em todos os braços e diferença estatística (teste de duas proporções, 95%).
 */

export interface AbTest {
  id: string;
  product: string;
  platform: Platform;
  variable: TestVariable;
  hypothesis: string;
  objective: string;
  audience: string;
  primaryMetric: 'ctr' | 'taxa_conversao' | 'cpa';
  minSamplePerArm: { impressions: number; clicks: number; conversions: number };
  decisionRule: string;
  stopRule: string;
  arms: Variation[];
  status: 'planejado';
}

const METRIC: Record<TestVariable, AbTest['primaryMetric']> = {
  headline: 'ctr',
  hook: 'ctr',
  cta: 'ctr',
  imagem: 'ctr',
  video: 'ctr',
  estilo: 'ctr',
  formato: 'ctr',
  angulo: 'ctr',
  argumento: 'taxa_conversao',
  oferta: 'taxa_conversao',
  publico: 'cpa',
};

export const variationId = (product: string, testId: string, arm: string, value: string) =>
  `var_${crypto.createHash('sha256').update(`${product}|${testId}|${arm}|${value}`).digest('hex').slice(0, 12)}`;

export function planAbTest(
  input: {
    product: string;
    platform: Platform;
    variable: TestVariable;
    control: { creativeId: string; value: string };
    challengers: { creativeId: string; value: string }[];
    hypothesis: string;
    objective: string;
    audience: string;
    now?: Date;
    costCents?: number;
  },
  cfg: MarketingConfig,
): AbTest {
  const arms = 1 + input.challengers.length;
  if (input.challengers.length < 1) throw new ValidationError('teste A/B: pelo menos 1 desafiante');
  if (arms > cfg.variations.maxArmsPerTest)
    throw new ValidationError(
      `teste A/B: ${arms} braços passam do limite de ${cfg.variations.maxArmsPerTest} (configs/marketing.json)`,
    );
  if (input.hypothesis.trim().length < 20)
    throw new ValidationError('teste A/B: hipótese precisa dizer o que se espera e por quê');
  const values = [input.control.value, ...input.challengers.map((c) => c.value)];
  if (new Set(values.map((v) => v.trim().toLowerCase())).size !== values.length)
    throw new ValidationError('teste A/B: valores repetidos entre braços');
  const testId = `ab_${crypto
    .createHash('sha256')
    .update(`${input.product}|${input.platform}|${input.variable}|${values.join('|')}`)
    .digest('hex')
    .slice(0, 10)}`;
  const createdAt = (input.now ?? new Date()).toISOString();
  const mk = (arm: string, c: { creativeId: string; value: string }): Variation => ({
    id: variationId(input.product, testId, arm, c.value),
    product: input.product,
    platform: input.platform,
    testId,
    arm,
    variable: input.variable,
    value: c.value,
    hypothesis: input.hypothesis,
    objective: input.objective,
    audience: input.audience,
    createdAt,
    version: 1,
    status: 'planejada',
    baseCreative: c.creativeId,
    costCents: input.costCents ?? 0,
    metrics: null,
  });
  const o = cfg.optimization;
  return {
    id: testId,
    product: input.product,
    platform: input.platform,
    variable: input.variable,
    hypothesis: input.hypothesis,
    objective: input.objective,
    audience: input.audience,
    primaryMetric: METRIC[input.variable],
    minSamplePerArm: {
      impressions: o.minImpressions,
      clicks: o.minClicks,
      conversions: o.minConversionsForVerdict,
    },
    decisionRule: `Só declarar vencedor com a amostra mínima em todos os braços e diferença significativa a 95% (duas proporções) na métrica ${METRIC[input.variable]}. Abaixo disso: inconclusivo.`,
    stopRule:
      'Parar o braço que gastar 1 CAC máximo sem conversão ou 3 CACs máximos com CPA acima do teto (finance readAdSet). Gasto só com orçamento aprovado (Etapa 11).',
    arms: [mk('A', input.control), ...input.challengers.map((c, i) => mk(String.fromCharCode(66 + i), c))],
    status: 'planejado',
  };
}

export interface ArmResult {
  arm: string;
  impressions: number;
  clicks: number;
  conversions: number;
}

/** Teste de duas proporções (z) entre o controle e cada desafiante. */
export function evaluateAbTest(
  test: Pick<AbTest, 'primaryMetric' | 'minSamplePerArm'>,
  results: ArmResult[],
): { verdict: 'sem_dados' | 'inconclusivo' | 'vencedor'; winner: string | null; reason: string } {
  if (results.length < 2)
    return { verdict: 'sem_dados', winner: null, reason: 'Menos de 2 braços com dados.' };
  const min = test.minSamplePerArm;
  const short = results.filter(
    (r) =>
      r.impressions < min.impressions ||
      (test.primaryMetric !== 'ctr' && r.clicks < min.clicks) ||
      (test.primaryMetric === 'cpa' && r.conversions < min.conversions),
  );
  if (short.length)
    return {
      verdict: 'sem_dados',
      winner: null,
      reason: `Amostra mínima não atingida em: ${short.map((r) => r.arm).join(', ')}.`,
    };
  const rate = (r: ArmResult) =>
    test.primaryMetric === 'ctr' ? [r.clicks, r.impressions] : [r.conversions, r.clicks];
  const [control, ...rest] = results as [ArmResult, ...ArmResult[]];
  let best: { arm: string; z: number; up: boolean } | null = null;
  for (const r of rest) {
    const [x1, n1] = rate(control) as [number, number];
    const [x2, n2] = rate(r) as [number, number];
    if (!n1 || !n2) continue;
    const p = (x1 + x2) / (n1 + n2);
    const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
    if (!se) continue;
    const z = (x2 / n2 - x1 / n1) / se;
    if (Math.abs(z) >= 1.96 && (!best || Math.abs(z) > Math.abs(best.z))) best = { arm: r.arm, z, up: z > 0 };
  }
  if (!best) return { verdict: 'inconclusivo', winner: null, reason: 'Sem diferença significativa a 95%.' };
  return best.up
    ? {
        verdict: 'vencedor',
        winner: best.arm,
        reason: `Braço ${best.arm} acima do controle (z = ${best.z.toFixed(2)}).`,
      }
    : {
        verdict: 'vencedor',
        winner: control.arm,
        reason: `Controle acima do braço ${best.arm} (z = ${best.z.toFixed(2)}).`,
      };
}
