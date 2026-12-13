import { ValidationError } from '../../shared/src/index.ts';

/**
 * Pontuação comercial de oportunidades (Etapa 06): 0 a 100, com confiança separada.
 * Pesos definidos pelo Luis; nota alta com evidência fraca NÃO aprova sozinha (ver `opportunityGate`).
 */

export const SCORE_CRITERIA = {
  demanda: { max: 20, label: 'Demanda e evidências comerciais' },
  margem: { max: 20, label: 'Potencial de margem e lucro' },
  desenvolvimento: { max: 10, label: 'Velocidade de desenvolvimento' },
  primeiraVenda: { max: 10, label: 'Velocidade para primeira venda' },
  aquisicao: { max: 10, label: 'Facilidade de aquisição de clientes' },
  investimento: { max: 10, label: 'Baixo investimento inicial' },
  diferenciacao: { max: 5, label: 'Diferenciação competitiva' },
  automacao: { max: 5, label: 'Potencial de automação' },
  escalabilidade: { max: 5, label: 'Escalabilidade' },
  internacional: { max: 5, label: 'Potencial internacional' },
} as const;

export type ScoreCriterion = keyof typeof SCORE_CRITERIA;
export const SCORE_KEYS = Object.keys(SCORE_CRITERIA) as ScoreCriterion[];
export type Confidence = 'baixa' | 'media' | 'alta';
export const CONFIDENCE_LEVELS: Confidence[] = ['baixa', 'media', 'alta'];

/** Tipos de sinal, do mais fraco ao mais forte. Só "compra_comprovada" é prova de pagamento. */
export const SIGNAL_KINDS = [
  'hipotese',
  'interesse_presumido',
  'demanda_observada',
  'intencao_de_compra',
  'compra_comprovada',
] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];

export interface ScoreInput {
  parts: Record<ScoreCriterion, number>;
  justifications: Record<ScoreCriterion, string>;
  confidence: Confidence;
}

export interface ScoreResult {
  total: number;
  parts: Record<ScoreCriterion, number>;
  confidence: Confidence;
}

/** Valida e soma. Cada nota é inteira entre 0 e o máximo do critério, com justificativa. */
export function scoreOpportunity(i: ScoreInput): ScoreResult {
  let total = 0;
  for (const k of SCORE_KEYS) {
    const v = i.parts?.[k];
    const max = SCORE_CRITERIA[k].max;
    if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > max)
      throw new ValidationError(`${k}: inteiro entre 0 e ${max}`);
    if (!i.justifications?.[k]?.trim()) throw new ValidationError(`${k}: justificativa obrigatória`);
    total += v as number;
  }
  if (!CONFIDENCE_LEVELS.includes(i.confidence))
    throw new ValidationError(`confiança: ${CONFIDENCE_LEVELS.join(', ')}`);
  return { total, parts: { ...i.parts }, confidence: i.confidence };
}

export interface Evidence {
  url: string;
  kind: SignalKind;
  /** Domínio ou nome da fonte; duas evidências do mesmo domínio contam como uma fonte. */
  source?: string;
}

/** Quantas fontes independentes (domínios distintos) sustentam a oportunidade, ignorando hipóteses. */
export function independentSources(evidence: Evidence[]): number {
  const hosts = new Set<string>();
  for (const e of evidence) {
    if (e.kind === 'hipotese') continue;
    let host = e.source?.trim().toLowerCase();
    if (!host) {
      try {
        host = new URL(e.url).hostname.replace(/^www\./, '').toLowerCase();
      } catch {
        continue;
      }
    }
    hosts.add(host);
  }
  return hosts.size;
}

export type GateDecision = 'finalista' | 'investigar' | 'rejeitar';

export interface GateResult {
  decision: GateDecision;
  reasons: string[];
}

/**
 * Regra de passagem: finalista exige nota >= 60, confiança média ou alta e pelo menos 3 fontes
 * independentes. Nota alta com evidência fraca vai para "investigar", nunca para aprovação automática.
 * Abaixo de 40 rejeita. Aprovação final é sempre do Luis.
 */
export function opportunityGate(score: ScoreResult, evidence: Evidence[]): GateResult {
  const sources = independentSources(evidence);
  const reasons: string[] = [];
  if (score.total < 40) return { decision: 'rejeitar', reasons: [`nota ${score.total} < 40`] };
  if (score.total < 60) reasons.push(`nota ${score.total} < 60`);
  if (score.confidence === 'baixa') reasons.push('confiança baixa');
  if (sources < 3) reasons.push(`${sources} fonte(s) independente(s); mínimo 3`);
  return reasons.length ? { decision: 'investigar', reasons } : { decision: 'finalista', reasons: [] };
}
