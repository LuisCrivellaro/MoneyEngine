import { ValidationError } from '../../shared/src/index.ts';
import type { Confidence, Evidence } from './scoring.ts';

/**
 * Registro de oportunidades entre rodadas de mineração (workflow recorrente `offer-intel`):
 * identifica duplicatas, compara rodadas e detecta mudanças de preço, nota e concorrentes.
 * Puro (sem rede e sem disco): a CLI lê e grava os arquivos.
 */

export interface PricePoint {
  product: string;
  url: string;
  /** Valor em centavos da moeda informada. */
  amountCents: number;
  currency: string;
  /** Ex.: "único", "mensal", "anual". */
  period?: string;
  capturedAt: string;
}

export interface OpportunityRecord {
  id: string;
  name: string;
  category?: string;
  markets?: string[];
  status?: 'minerada' | 'qualificada' | 'investigada' | 'finalista' | 'rejeitada' | 'recomendada';
  score?: number;
  confidence?: Confidence;
  competitors?: string[];
  prices?: PricePoint[];
  evidence?: Evidence[];
  rejectionReason?: string;
  updatedAt: string;
}

const STOP = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'para',
  'e',
  'com',
  'sem',
  'a',
  'o',
  'em',
  'the',
  'for',
  'and',
  'of',
  'to',
  'with',
]);

/**
 * Radicais significativos do nome: sem acento, sem conectivos e cortados em 5 letras, para que
 * flexões ("confeiteiras", "confeitaria"; "orçamento", "orçamentos") caiam no mesmo radical.
 */
export function nameTokens(name: string): Set<string> {
  return new Set(
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2 && !STOP.has(t))
      .map((t) => t.slice(0, 5)),
  );
}

/** Semelhança de Jaccard entre os radicais dos nomes (0 a 1). Conservadora: sinônimos não contam. */
export function similarity(a: string, b: string): number {
  const x = nameTokens(a);
  const y = nameTokens(b);
  if (!x.size || !y.size) return 0;
  let inter = 0;
  for (const t of x) if (y.has(t)) inter++;
  return inter / (x.size + y.size - inter);
}

/** Grupos de prováveis duplicatas: mesmo id, mesmo concorrente principal ou nome parecido (similarity >= limiar). */
export function findDuplicates(records: OpportunityRecord[], threshold = 0.6): string[][] {
  const parent = records.map((_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] as number;
    return r;
  };
  const join = (i: number, j: number) => {
    parent[find(i)] = find(j);
  };
  for (let i = 0; i < records.length; i++)
    for (let j = i + 1; j < records.length; j++) {
      const a = records[i] as OpportunityRecord;
      const b = records[j] as OpportunityRecord;
      const sameCompetitor =
        a.competitors?.[0] !== undefined &&
        a.competitors[0].toLowerCase() === b.competitors?.[0]?.toLowerCase();
      if (a.id === b.id || sameCompetitor || similarity(a.name, b.name) >= threshold) join(i, j);
    }
  const groups = new Map<number, string[]>();
  records.forEach((r, i) => {
    const g = groups.get(find(i)) ?? [];
    g.push(r.id);
    groups.set(find(i), g);
  });
  return [...groups.values()].filter((g) => g.length > 1);
}

export interface PriceChange {
  id: string;
  product: string;
  currency: string;
  fromCents: number;
  toCents: number;
  /** Variação em pontos-base (100 = 1%). */
  changeBps: number;
}

export interface RegistryDiff {
  added: string[];
  removed: string[];
  scoreChanges: { id: string; from: number; to: number }[];
  priceChanges: PriceChange[];
  newCompetitors: { id: string; competitors: string[] }[];
}

const latestPrices = (r: OpportunityRecord) => {
  const m = new Map<string, PricePoint>();
  for (const p of [...(r.prices ?? [])].sort((a, b) => a.capturedAt.localeCompare(b.capturedAt)))
    m.set(`${p.product.toLowerCase()}|${p.currency}|${p.period ?? ''}`, p);
  return m;
};

/** Compara duas rodadas do registro (antes e depois). */
export function diffRegistry(prev: OpportunityRecord[], next: OpportunityRecord[]): RegistryDiff {
  for (const r of [...prev, ...next]) if (!r.id) throw new ValidationError('registro sem id');
  const before = new Map(prev.map((r) => [r.id, r]));
  const after = new Map(next.map((r) => [r.id, r]));
  const diff: RegistryDiff = {
    added: [],
    removed: [],
    scoreChanges: [],
    priceChanges: [],
    newCompetitors: [],
  };
  for (const id of after.keys()) if (!before.has(id)) diff.added.push(id);
  for (const id of before.keys()) if (!after.has(id)) diff.removed.push(id);
  for (const [id, n] of after) {
    const o = before.get(id);
    if (!o) continue;
    if (o.score !== undefined && n.score !== undefined && o.score !== n.score)
      diff.scoreChanges.push({ id, from: o.score, to: n.score });
    const op = latestPrices(o);
    for (const [k, p] of latestPrices(n)) {
      const q = op.get(k);
      if (q && q.amountCents !== p.amountCents)
        diff.priceChanges.push({
          id,
          product: p.product,
          currency: p.currency,
          fromCents: q.amountCents,
          toCents: p.amountCents,
          changeBps: q.amountCents
            ? Math.round(((p.amountCents - q.amountCents) * 10_000) / q.amountCents)
            : 0,
        });
    }
    const known = new Set((o.competitors ?? []).map((c) => c.toLowerCase()));
    const fresh = (n.competitors ?? []).filter((c) => !known.has(c.toLowerCase()));
    if (fresh.length) diff.newCompetitors.push({ id, competitors: fresh });
  }
  return diff;
}

/**
 * Oportunidades que pedem reavaliação: sem atualização há `maxAgeDays`, ou com mudança de preço
 * acima de `priceAlertBps`, ou com concorrente novo.
 */
export function needsReview(
  records: OpportunityRecord[],
  diff: RegistryDiff,
  nowIso: string,
  maxAgeDays = 30,
  priceAlertBps = 1000,
): string[] {
  const now = Date.parse(nowIso);
  const ids = new Set<string>();
  for (const r of records) {
    if (r.status === 'rejeitada') continue;
    if (now - Date.parse(r.updatedAt) > maxAgeDays * 86_400_000) ids.add(r.id);
  }
  for (const p of diff.priceChanges) if (Math.abs(p.changeBps) >= priceAlertBps) ids.add(p.id);
  for (const c of diff.newCompetitors) ids.add(c.id);
  return [...ids].sort();
}
