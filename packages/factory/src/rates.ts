import { ValidationError } from '../../shared/src/errors.ts';

/**
 * Tabela de taxas versionada (comissões de marketplace, taxa de cartão, tarifa de delivery...).
 * Cada versão tem início de vigência, fonte e data da coleta: a calculadora mostra de onde veio
 * o número e até quando ele vale. Taxa sem fonte não entra.
 */

export interface RateVersion {
  /** Início da vigência (AAAA-MM-DD), inclusive. */
  validFrom: string;
  /** Percentual sobre o preço, em pontos-base. */
  percentBps: number;
  /** Valor fixo por venda, em centavos. */
  fixedCents: number;
  /** Faixa de preço em que a versão vale (centavos), opcional. Ex.: tarifa fixa só abaixo de R$ 79. */
  minPriceCents?: number;
  maxPriceCents?: number;
  sourceUrl: string;
  capturedAt: string;
  note?: string;
}

export interface RateEntry {
  /** Identificador estável, ex.: "mercadolivre.classico". */
  key: string;
  label: string;
  versions: RateVersion[];
}

export interface RateTable {
  id: string;
  currency: string;
  entries: RateEntry[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Valida a tabela inteira: datas, fontes, faixas e sobreposição de vigências na mesma faixa. */
export function validateRateTable(t: RateTable): RateTable {
  if (!t.id || !t.currency) throw new ValidationError('tabela: id e currency obrigatórios');
  const keys = new Set<string>();
  for (const e of t.entries) {
    if (!e.key || keys.has(e.key)) throw new ValidationError(`tabela: chave vazia ou repetida "${e.key}"`);
    keys.add(e.key);
    if (e.versions.length === 0) throw new ValidationError(`${e.key}: sem versões`);
    const seen = new Set<string>();
    for (const v of e.versions) {
      const where = `${e.key}@${v.validFrom}`;
      if (!DATE.test(v.validFrom) || !DATE.test(v.capturedAt))
        throw new ValidationError(`${where}: datas no formato AAAA-MM-DD`);
      if (!/^https:\/\/\S+$/.test(v.sourceUrl))
        throw new ValidationError(`${where}: fonte https obrigatória`);
      if (!Number.isInteger(v.percentBps) || v.percentBps < 0 || v.percentBps >= 10_000)
        throw new ValidationError(`${where}: percentBps entre 0 e 9999`);
      if (!Number.isInteger(v.fixedCents) || v.fixedCents < 0)
        throw new ValidationError(`${where}: fixedCents inteiro >= 0`);
      const lo = v.minPriceCents ?? 0;
      const hi = v.maxPriceCents ?? Number.MAX_SAFE_INTEGER;
      if (lo > hi) throw new ValidationError(`${where}: faixa de preço invertida`);
      const band = `${v.validFrom}|${lo}|${hi}`;
      if (seen.has(band)) throw new ValidationError(`${where}: versão repetida para a mesma faixa`);
      seen.add(band);
    }
  }
  return t;
}

export interface ResolvedRate extends RateVersion {
  key: string;
  label: string;
}

/**
 * Versão vigente de uma taxa numa data e (opcional) num preço. Entre as versões que valem para o
 * preço, ganha a de início mais recente que não seja posterior à data. null se nenhuma vale.
 */
export function rateAt(t: RateTable, key: string, date: string, priceCents?: number): ResolvedRate | null {
  if (!DATE.test(date)) throw new ValidationError('date: AAAA-MM-DD');
  const entry = t.entries.find((e) => e.key === key);
  if (!entry) throw new ValidationError(`taxa desconhecida: ${key}`);
  const fits = (v: RateVersion) =>
    priceCents === undefined ||
    (priceCents >= (v.minPriceCents ?? 0) && priceCents <= (v.maxPriceCents ?? Number.MAX_SAFE_INTEGER));
  const best = entry.versions
    .filter((v) => v.validFrom <= date && fits(v))
    .sort((a, b) => (a.validFrom < b.validFrom ? 1 : -1))[0];
  return best ? { ...best, key: entry.key, label: entry.label } : null;
}

/** Dias desde a coleta da taxa: a interface avisa quando passar do limite (taxa possivelmente velha). */
export function rateAgeDays(rate: Pick<RateVersion, 'capturedAt'>, today: string): number {
  if (!DATE.test(today)) throw new ValidationError('today: AAAA-MM-DD');
  const ms = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${rate.capturedAt}T00:00:00Z`);
  return Math.floor(ms / 86_400_000);
}
