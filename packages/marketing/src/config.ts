import fs from 'node:fs';
import path from 'node:path';
import { ValidationError } from '../../shared/src/index.ts';

/** Limites do sistema de anúncios (configs/marketing.json). Só o Luis muda. */
export interface MarketingConfig {
  quality: { minScore: number; maxAttemptsPerCreative: number; blockOnPolicyViolation: boolean };
  costs: { maxCostPerRunCents: number; maxPaidGenerationsPerRun: number };
  variations: { maxArmsPerTest: number; maxTestsPerCampaign: number; maxVariationsPerRun: number };
  optimization: {
    minImpressions: number;
    minClicks: number;
    minConversionsForVerdict: number;
    fatigueFrequency: number;
    fatigueCtrDropPct: number;
    underperformCtrBps: number;
    scaleCpaFractionOfMaxCac: number;
  };
}

export const DEFAULT_MARKETING_CONFIG: MarketingConfig = {
  quality: { minScore: 70, maxAttemptsPerCreative: 3, blockOnPolicyViolation: true },
  costs: { maxCostPerRunCents: 0, maxPaidGenerationsPerRun: 0 },
  variations: { maxArmsPerTest: 4, maxTestsPerCampaign: 3, maxVariationsPerRun: 40 },
  optimization: {
    minImpressions: 1000,
    minClicks: 50,
    minConversionsForVerdict: 10,
    fatigueFrequency: 3,
    fatigueCtrDropPct: 30,
    underperformCtrBps: 50,
    scaleCpaFractionOfMaxCac: 0.8,
  },
};

function num(v: unknown, label: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max)
    throw new ValidationError(`configs/marketing.json: ${label} deve ser número entre ${min} e ${max}`);
  return v;
}

export function parseMarketingConfig(raw: unknown): MarketingConfig {
  const c = structuredClone(DEFAULT_MARKETING_CONFIG);
  if (!raw || typeof raw !== 'object') return c;
  const r = raw as Record<string, Record<string, unknown>>;
  for (const key of Object.keys(r)) {
    if (key.startsWith('_')) continue;
    if (!(key in c)) throw new ValidationError(`configs/marketing.json: chave desconhecida ${key}`);
  }
  const sect = <K extends keyof MarketingConfig>(k: K) => (r[k] ?? {}) as Record<string, unknown>;
  const q = sect('quality');
  if (q.minScore !== undefined) c.quality.minScore = num(q.minScore, 'quality.minScore', 0, 100);
  if (q.maxAttemptsPerCreative !== undefined)
    c.quality.maxAttemptsPerCreative = num(q.maxAttemptsPerCreative, 'quality.maxAttemptsPerCreative', 1, 5);
  if (q.blockOnPolicyViolation !== undefined) {
    if (q.blockOnPolicyViolation !== true)
      throw new ValidationError('configs/marketing.json: blockOnPolicyViolation não pode ser desligado');
  }
  const co = sect('costs');
  if (co.maxCostPerRunCents !== undefined)
    c.costs.maxCostPerRunCents = num(co.maxCostPerRunCents, 'costs.maxCostPerRunCents', 0, 1_000_000);
  if (co.maxPaidGenerationsPerRun !== undefined)
    c.costs.maxPaidGenerationsPerRun = num(
      co.maxPaidGenerationsPerRun,
      'costs.maxPaidGenerationsPerRun',
      0,
      100,
    );
  const va = sect('variations');
  if (va.maxArmsPerTest !== undefined)
    c.variations.maxArmsPerTest = num(va.maxArmsPerTest, 'variations.maxArmsPerTest', 2, 6);
  if (va.maxTestsPerCampaign !== undefined)
    c.variations.maxTestsPerCampaign = num(va.maxTestsPerCampaign, 'variations.maxTestsPerCampaign', 1, 10);
  if (va.maxVariationsPerRun !== undefined)
    c.variations.maxVariationsPerRun = num(va.maxVariationsPerRun, 'variations.maxVariationsPerRun', 1, 200);
  const op = sect('optimization');
  for (const [k, [min, max]] of Object.entries({
    minImpressions: [0, 10_000_000],
    minClicks: [0, 1_000_000],
    minConversionsForVerdict: [1, 10_000],
    fatigueFrequency: [1, 50],
    fatigueCtrDropPct: [1, 100],
    underperformCtrBps: [0, 10_000],
    scaleCpaFractionOfMaxCac: [0.1, 1],
  }) as [keyof MarketingConfig['optimization'], [number, number]][]) {
    if (op[k] !== undefined) c.optimization[k] = num(op[k], `optimization.${k}`, min, max);
  }
  return c;
}

export function loadMarketingConfig(rootDir: string): MarketingConfig {
  const f = path.join(rootDir, 'configs', 'marketing.json');
  if (!fs.existsSync(f)) return structuredClone(DEFAULT_MARKETING_CONFIG);
  return parseMarketingConfig(JSON.parse(fs.readFileSync(f, 'utf8')));
}
