import { ValidationError } from '../../shared/src/errors.ts';

/**
 * Traduções simples para os produtos (pt-BR primeiro; es e en quando houver mercado validado).
 * Chave ausente cai no idioma base e é registrada, para o teste acusar tradução faltando.
 * Plural com Intl.PluralRules; números, moeda e datas com Intl do idioma escolhido.
 */

export type Dictionary = Record<string, string | { one: string; other: string }>;

export interface I18nOptions {
  base: string;
  dictionaries: Record<string, Dictionary>;
}

export class I18n {
  readonly missing = new Set<string>();
  private locale: string;
  private readonly opts: I18nOptions;

  constructor(opts: I18nOptions) {
    this.opts = opts;
    if (!opts.dictionaries[opts.base])
      throw new ValidationError(`i18n: idioma base sem dicionário (${opts.base})`);
    this.locale = opts.base;
  }

  get current() {
    return this.locale;
  }

  get locales() {
    return Object.keys(this.opts.dictionaries);
  }

  /** Escolhe o idioma: exato ("es-MX"), depois só a língua ("es"), depois o base. */
  use(preferred: readonly string[]): string {
    this.locale = this.pick(preferred);
    return this.locale;
  }

  private pick(preferred: readonly string[]): string {
    const available = this.locales;
    for (const p of preferred) {
      if (available.includes(p)) return p;
      const lang = p.split('-')[0];
      const match = available.find((a) => a === lang || a.split('-')[0] === lang);
      if (match) return match;
    }
    return this.opts.base;
  }

  t(key: string, vars: Record<string, string | number> = {}): string {
    const entry = this.opts.dictionaries[this.locale]?.[key] ?? this.opts.dictionaries[this.opts.base]?.[key];
    if (this.opts.dictionaries[this.locale]?.[key] === undefined) this.missing.add(`${this.locale}:${key}`);
    if (entry === undefined) return key;
    let text: string;
    if (typeof entry === 'string') text = entry;
    else {
      const n = Number(vars.count ?? 0);
      text = new Intl.PluralRules(this.locale).select(n) === 'one' ? entry.one : entry.other;
    }
    return text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
  }

  money(cents: number, currency: string): string {
    return new Intl.NumberFormat(this.locale, { style: 'currency', currency }).format(cents / 100);
  }

  date(d: Date, style: 'short' | 'medium' | 'long' = 'short'): string {
    return new Intl.DateTimeFormat(this.locale, { dateStyle: style, timeZone: 'UTC' }).format(d);
  }
}

/** Chaves que existem no idioma base e faltam nos outros (para o teste de cada produto). */
export function missingTranslations(dictionaries: Record<string, Dictionary>, base: string): string[] {
  const baseKeys = Object.keys(dictionaries[base] ?? {});
  const out: string[] = [];
  for (const [locale, dict] of Object.entries(dictionaries)) {
    if (locale === base) continue;
    for (const k of baseKeys) if (dict[k] === undefined) out.push(`${locale}:${k}`);
  }
  return out;
}
