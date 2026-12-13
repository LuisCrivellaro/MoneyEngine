import { ValidationError } from './errors.ts';

/** Validadores pequenos e explícitos (sem dependências). Lançam ValidationError com o nome do campo. */

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function requireRecord(v: unknown, field: string): Record<string, unknown> {
  if (!isRecord(v)) throw new ValidationError(`${field}: deve ser um objeto`, { field });
  return v;
}

export interface StringRules {
  min?: number;
  max?: number;
  pattern?: RegExp;
  optional?: boolean;
}

export function str(v: unknown, field: string, rules: StringRules & { optional: true }): string | undefined;
export function str(v: unknown, field: string, rules?: StringRules): string;
export function str(v: unknown, field: string, rules: StringRules = {}): string | undefined {
  if (v === undefined || v === null || v === '') {
    if (rules.optional) return undefined;
    throw new ValidationError(`${field}: obrigatório`, { field });
  }
  if (typeof v !== 'string') throw new ValidationError(`${field}: deve ser texto`, { field });
  const s = v.trim();
  if (rules.min !== undefined && s.length < rules.min)
    throw new ValidationError(`${field}: mínimo ${rules.min} caracteres`, { field });
  if (rules.max !== undefined && s.length > rules.max)
    throw new ValidationError(`${field}: máximo ${rules.max} caracteres`, { field });
  if (rules.pattern && !rules.pattern.test(s))
    throw new ValidationError(`${field}: formato inválido`, { field, pattern: String(rules.pattern) });
  return s;
}

export function int(
  v: unknown,
  field: string,
  rules: { min?: number; max?: number; optional?: boolean } = {},
): number | undefined {
  if (v === undefined || v === null || v === '') {
    if (rules.optional) return undefined;
    throw new ValidationError(`${field}: obrigatório`, { field });
  }
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n))
    throw new ValidationError(`${field}: deve ser inteiro`, { field });
  if (rules.min !== undefined && n < rules.min)
    throw new ValidationError(`${field}: mínimo ${rules.min}`, { field });
  if (rules.max !== undefined && n > rules.max)
    throw new ValidationError(`${field}: máximo ${rules.max}`, { field });
  return n;
}

export function oneOf<T extends string>(v: unknown, field: string, allowed: readonly T[]): T {
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v))
    throw new ValidationError(`${field}: deve ser um de ${allowed.join(', ')}`, { field, value: v });
  return v as T;
}

export function strArray(
  v: unknown,
  field: string,
  opts: { min?: number; optional?: boolean } = {},
): string[] {
  if (v === undefined || v === null) {
    if (opts.optional) return [];
    throw new ValidationError(`${field}: obrigatório`, { field });
  }
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string'))
    throw new ValidationError(`${field}: deve ser lista de textos`, { field });
  if (opts.min !== undefined && v.length < opts.min)
    throw new ValidationError(`${field}: mínimo ${opts.min} itens`, { field });
  return v as string[];
}

/** Identificadores curtos e seguros (agentes, produtos, workflows): minúsculas, números e hífen. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slug = (v: unknown, field: string) => str(v, field, { min: 2, max: 64, pattern: SLUG });
