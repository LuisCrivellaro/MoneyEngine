import { ValidationError } from '../../../../packages/shared/src/errors.ts';

/** Unidades aceitas. Massa e volume convertem entre si dentro da mesma grandeza; "un" é contagem. */
export type Unit = 'kg' | 'g' | 'l' | 'ml' | 'un' | 'duzia';
export const UNITS: readonly Unit[] = ['kg', 'g', 'l', 'ml', 'un', 'duzia'];

export const UNIT_LABEL: Record<Unit, string> = {
  kg: 'quilo (kg)',
  g: 'grama (g)',
  l: 'litro (L)',
  ml: 'mililitro (ml)',
  un: 'unidade',
  duzia: 'dúzia',
};

type Dimension = 'massa' | 'volume' | 'unidade';
const BASE: Record<Unit, { dim: Dimension; factor: number }> = {
  kg: { dim: 'massa', factor: 1000 },
  g: { dim: 'massa', factor: 1 },
  l: { dim: 'volume', factor: 1000 },
  ml: { dim: 'volume', factor: 1 },
  un: { dim: 'unidade', factor: 1 },
  duzia: { dim: 'unidade', factor: 12 },
};

export function dimension(u: Unit): Dimension {
  return BASE[u].dim;
}

export function compatible(a: Unit, b: Unit): boolean {
  return BASE[a].dim === BASE[b].dim;
}

/** Unidades em que um insumo comprado em `u` pode ser usado numa receita. */
export function compatibleUnits(u: Unit): Unit[] {
  return UNITS.filter((x) => compatible(u, x));
}

/** Converte para a unidade base da grandeza (g, ml ou un). */
export function toBase(qty: number, u: Unit): number {
  return qty * BASE[u].factor;
}

/**
 * Quantidade positiva com até 3 casas decimais (ex.: 0,25 kg; 1,5 un). Aceita número ou texto com
 * vírgula ou ponto decimal. Recusa separador de milhar para não confundir "1.000" com 1.
 */
export function parseQty(
  v: unknown,
  field: string,
  opts: { allowZero?: boolean; max?: number } = {},
): number {
  let n: number;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string') {
    const s = v.trim().replace(',', '.');
    if (!/^\d+(\.\d{1,3})?$/.test(s))
      throw new ValidationError(`${field}: use um número com até 3 casas decimais`, { field });
    n = Number(s);
  } else throw new ValidationError(`${field}: obrigatório`, { field });
  if (!Number.isFinite(n)) throw new ValidationError(`${field}: número inválido`, { field });
  if (Math.abs(Math.round(n * 1000) - n * 1000) > 1e-6)
    throw new ValidationError(`${field}: no máximo 3 casas decimais`, { field });
  const max = opts.max ?? 1_000_000;
  if (n < 0 || (!opts.allowZero && n === 0))
    throw new ValidationError(`${field}: deve ser maior que zero`, { field });
  if (n > max) throw new ValidationError(`${field}: máximo ${max}`, { field });
  return Math.round(n * 1000) / 1000;
}

export function parseUnit(v: unknown, field: string): Unit {
  if (typeof v !== 'string' || !(UNITS as readonly string[]).includes(v))
    throw new ValidationError(`${field}: unidade inválida`, { field });
  return v as Unit;
}
