import { ValidationError } from '../../shared/src/errors.ts';

/**
 * Dinheiro em centavos (inteiros) e taxas em pontos-base (1% = 100), como no resto do MoneyEngine.
 * Roda no navegador e no Node: sem dependências de plataforma.
 */

const assertCents = (v: number, field: string) => {
  if (!Number.isSafeInteger(v)) throw new ValidationError(`${field}: centavos inteiros`, { field, value: v });
  return v;
};

const assertBps = (v: number, field: string) => {
  if (!Number.isInteger(v) || v < 0 || v > 10_000)
    throw new ValidationError(`${field}: pontos-base entre 0 e 10000`, { field, value: v });
  return v;
};

/** Arredondamento bancário seria surpresa para o usuário; aqui é meio para cima, como na calculadora. */
const roundHalfUp = (v: number) => (v < 0 ? -Math.round(-v) : Math.round(v));

/** Formata centavos como moeda (padrão R$ no pt-BR). */
export function formatMoney(cents: number, currency = 'BRL', locale = 'pt-BR'): string {
  assertCents(cents, 'cents');
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
}

/**
 * Lê um valor digitado ("12,50", "R$ 1.234,56", "1234.5", "-3") e devolve centavos.
 * Aceita vírgula ou ponto decimal; com os dois, o último é o decimal. Recusa texto ambíguo.
 */
export function parseMoney(input: string): number {
  const raw = input
    .trim()
    .replace(/^R\$\s*/i, '')
    .replace(/\s/g, '');
  if (!/^-?[\d.,]+$/.test(raw)) throw new ValidationError(`valor inválido: "${input}"`);
  const negative = raw.startsWith('-');
  const body = negative ? raw.slice(1) : raw;
  const commas = body.split(',').length - 1;
  const dots = body.split('.').length - 1;
  let decimalSep: ',' | '.' | null = null;
  if (commas > 0 && dots > 0) decimalSep = body.lastIndexOf(',') > body.lastIndexOf('.') ? ',' : '.';
  else if (commas === 1) decimalSep = ',';
  // Ponto único seguido de 3 dígitos é milhar no pt-BR ("1.234"); com 1 ou 2 dígitos é decimal ("12.5").
  else if (dots === 1 && !/\.\d{3}$/.test(body)) decimalSep = '.';
  let intPart = body;
  let decPart = '';
  if (decimalSep) {
    const at = body.lastIndexOf(decimalSep);
    intPart = body.slice(0, at);
    decPart = body.slice(at + 1);
    if (intPart.includes(decimalSep)) throw new ValidationError(`valor ambíguo: "${input}"`);
  }
  if (!/^(\d+|\d{1,3}([.,]\d{3})+)?$/.test(intPart)) throw new ValidationError(`valor ambíguo: "${input}"`);
  intPart = intPart.replace(/[.,]/g, '');
  if (!/^\d*$/.test(decPart)) throw new ValidationError(`valor inválido: "${input}"`);
  if (decPart.length > 2) throw new ValidationError(`valor com mais de 2 casas decimais: "${input}"`);
  if (intPart === '' && decPart === '') throw new ValidationError(`valor inválido: "${input}"`);
  const cents = Number(intPart || '0') * 100 + Number(decPart.padEnd(2, '0') || '0');
  if (!Number.isSafeInteger(cents)) throw new ValidationError(`valor grande demais: "${input}"`);
  return negative ? -cents : cents;
}

/** Aplica pontos-base a um valor em centavos (meio para cima). */
export function applyBps(cents: number, bps: number): number {
  assertCents(cents, 'cents');
  assertBps(bps, 'bps');
  return roundHalfUp((cents * bps) / 10_000);
}

/** Divide um valor em `parts` partes inteiras que somam exatamente o total (sobra nas primeiras). */
export function splitCents(total: number, parts: number): number[] {
  assertCents(total, 'total');
  if (!Number.isInteger(parts) || parts < 1) throw new ValidationError('parts: inteiro >= 1');
  const base = Math.trunc(total / parts);
  let rest = total - base * parts;
  const step = rest >= 0 ? 1 : -1;
  return Array.from({ length: parts }, () => {
    if (rest === 0) return base;
    rest -= step;
    return base + step;
  });
}

export interface PriceInput {
  /** Custo direto por unidade (ingredientes, embalagem, mão de obra rateada). */
  costCents: number;
  /** Taxas fixas por venda (ex.: tarifa por pedido). */
  fixedFeeCents?: number;
  /** Taxas percentuais sobre o preço (comissão do marketplace, cartão, imposto), em pontos-base. */
  percentFeesBps?: number[];
  /** Margem de lucro desejada sobre o preço de venda, em pontos-base. */
  targetMarginBps: number;
}

export interface PriceResult {
  priceCents: number;
  feesCents: number;
  profitCents: number;
  /** Lucro / preço, em pontos-base, depois do arredondamento do preço. */
  marginBps: number;
}

/**
 * Preço de venda que cobre custo, taxas fixas e taxas percentuais e deixa a margem desejada:
 * preço = (custo + taxas fixas) / (1 − taxas % − margem). Arredonda o preço para cima (centavo).
 * Recusa a combinação impossível (taxas + margem >= 100%).
 */
export function priceFor(i: PriceInput): PriceResult {
  assertCents(i.costCents, 'costCents');
  const fixed = assertCents(i.fixedFeeCents ?? 0, 'fixedFeeCents');
  const pct = (i.percentFeesBps ?? []).reduce((s, b) => s + assertBps(b, 'percentFeesBps'), 0);
  assertBps(i.targetMarginBps, 'targetMarginBps');
  const denom = 10_000 - pct - i.targetMarginBps;
  if (denom <= 0) throw new ValidationError('taxas + margem chegam a 100% do preço: impossível precificar');
  const priceCents = Math.ceil(((i.costCents + fixed) * 10_000) / denom);
  const feesCents = fixed + (i.percentFeesBps ?? []).reduce((s, b) => s + applyBps(priceCents, b), 0);
  const profitCents = priceCents - i.costCents - feesCents;
  return {
    priceCents,
    feesCents,
    profitCents,
    marginBps: priceCents === 0 ? 0 : Math.round((profitCents * 10_000) / priceCents),
  };
}

/** Lucro e margem de um preço já definido (o caminho inverso de `priceFor`). */
export function marginAt(
  priceCents: number,
  costCents: number,
  fees: { fixedFeeCents?: number; percentFeesBps?: number[] } = {},
): PriceResult {
  assertCents(priceCents, 'priceCents');
  assertCents(costCents, 'costCents');
  const fixed = assertCents(fees.fixedFeeCents ?? 0, 'fixedFeeCents');
  const feesCents = fixed + (fees.percentFeesBps ?? []).reduce((s, b) => s + applyBps(priceCents, b), 0);
  const profitCents = priceCents - costCents - feesCents;
  return {
    priceCents,
    feesCents,
    profitCents,
    marginBps: priceCents === 0 ? 0 : Math.round((profitCents * 10_000) / priceCents),
  };
}
