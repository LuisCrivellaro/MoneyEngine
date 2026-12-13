import { formatMoney, parseMoney } from '../../../../packages/factory/src/money.ts';
import { ValidationError } from '../../../../packages/shared/src/errors.ts';

/** Conversões entre o que a pessoa digita e o que o app guarda (centavos e pontos-base). */

export const money = (cents: number) => formatMoney(Math.max(0, Math.round(cents)));

/** "12,50" -> 1250. Vazio vira 0 quando `emptyIsZero`. */
export function readMoney(v: string, field: string, emptyIsZero = false): number {
  if (!v.trim()) {
    if (emptyIsZero) return 0;
    throw new ValidationError(`${field}: obrigatório`);
  }
  let c: number;
  try {
    c = parseMoney(v);
  } catch {
    throw new ValidationError(`${field}: digite um valor como 12,50`);
  }
  if (c < 0) throw new ValidationError(`${field}: não pode ser negativo`);
  return c;
}

/** Centavos para o campo de texto: 1250 -> "12,50". */
export const moneyInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/** "12,5" (%) -> 1250 pontos-base. Até 2 casas decimais. */
export function readPercent(v: string, field: string, max = 99): number {
  const s = v.trim().replace('%', '').replace(',', '.');
  if (!s) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new ValidationError(`${field}: digite um percentual como 12,5`);
  const n = Math.round(Number(s) * 100);
  if (n > max * 100) throw new ValidationError(`${field}: máximo ${max}%`);
  return n;
}

/** 1250 -> "12,5". */
export const percentInput = (bps: number) => String(bps / 100).replace('.', ',');
export const percent = (bps: number) => `${percentInput(bps)}%`;

export function readInt(v: string, field: string, min: number, max: number): number {
  const s = v.trim();
  if (!/^\d+$/.test(s)) throw new ValidationError(`${field}: digite um número inteiro`);
  const n = Number(s);
  if (n < min) throw new ValidationError(`${field}: mínimo ${min}`);
  if (n > max) throw new ValidationError(`${field}: máximo ${max}`);
  return n;
}

export const qtyText = (n: number) => String(n).replace('.', ',');

const PLURALS: Record<string, string> = {
  porção: 'porções',
  fatia: 'fatias',
  unidade: 'unidades',
  pote: 'potes',
  cento: 'centos',
};
/** "30 unidades", "1 fatia". Nome de porção criado pela cliente fica como ela escreveu. */
export function yieldText(n: number, label: string): string {
  return `${qtyText(n)} ${n === 1 ? label : (PLURALS[label] ?? label)}`;
}

export function dateBr(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('pt-BR').format(d);
}
