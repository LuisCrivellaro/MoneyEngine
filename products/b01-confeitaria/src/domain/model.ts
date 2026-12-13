import type { CollectionSpec, Doc } from '../../../../packages/factory/src/store.ts';
import { ValidationError } from '../../../../packages/shared/src/errors.ts';
import { compatible, parseQty, parseUnit, type Unit } from './units.ts';

/**
 * Modelo de dados do app. Valores em centavos inteiros, percentuais em pontos-base (100 = 1%).
 * Cada coleção valida e normaliza o que chega da interface, do armazenamento e do backup.
 */

export const APP_ID = 'b01-confeitaria';

export interface Ingredient extends Doc {
  name: string;
  unit: Unit;
  /** Quantidade da embalagem comprada, na unidade `unit`. */
  packageQty: number;
  packagePriceCents: number;
  /** Data do preço (AAAA-MM-DD). */
  priceDate: string;
  note: string;
}

export interface RecipeItem {
  ingredientId: string;
  qty: number;
  unit: Unit;
}

export interface Recipe extends Doc {
  name: string;
  items: RecipeItem[];
  /** Quantas porções a receita rende antes da perda. */
  yieldPortions: number;
  portionLabel: string;
  /** Perda (quebra, sobra, teste) em pontos-base sobre o rendimento. */
  lossBps: number;
  prepMinutes: number;
  /** Embalagem por porção, em centavos. */
  packagingCents: number;
}

export interface FixedCost extends Doc {
  name: string;
  monthlyCents: number;
}

export interface Channel extends Doc {
  name: string;
  /** Soma das taxas percentuais do canal (comissão + pagamento), em pontos-base. */
  percentBps: number;
  /** Taxa fixa por pedido, em centavos. */
  fixedCents: number;
  /** Data em que a cliente (ou o app, no padrão) conferiu a taxa: AAAA-MM-DD. */
  checkedAt: string;
  source: string;
  note: string;
  active: boolean;
  /** A cliente marcou "Conferi esta taxa". Sem isso o preço aparece como provisório. */
  confirmed: boolean;
}

export interface Settings extends Doc {
  businessName: string;
  hourRateCents: number;
  workHoursPerMonth: number;
  marginBps: number;
  /** Imposto sobre a venda (ex.: Simples), em pontos-base. MEI paga DAS fixo: lançar em custos fixos. */
  taxBps: number;
  onboarded: boolean;
  lastBackupAt: string;
  /** Até quando o lembrete de backup fica dispensado (ISO). */
  backupSnoozeUntil: string;
  installDismissals: number;
  theme: 'auto' | 'light' | 'dark';
  contact: string;
}

export const LIMITS = {
  name: 80,
  text: 300,
  itemsPerRecipe: 60,
  maxCents: 100_000_000, // R$ 1 milhão
  maxMinutes: 10_000,
  maxPortions: 10_000,
} as const;

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function rec(v: unknown, what: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new ValidationError(`${what}: formato inválido`);
  return v as Record<string, unknown>;
}

function id(v: unknown): string {
  if (typeof v !== 'string' || !ID_RE.test(v)) throw new ValidationError('Identificador inválido');
  return v;
}

function text(v: unknown, field: string, opts: { min?: number; max?: number } = {}): string {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') throw new ValidationError(`${field}: deve ser texto`, { field });
  const s = v.trim();
  const min = opts.min ?? 0;
  const max = opts.max ?? LIMITS.text;
  if (s.length < min)
    throw new ValidationError(min === 1 ? `${field}: obrigatório` : `${field}: mínimo ${min} caracteres`, {
      field,
    });
  if (s.length > max) throw new ValidationError(`${field}: máximo ${max} caracteres`, { field });
  return s;
}

/** Inteiro dentro da faixa. */
export function intIn(v: unknown, field: string, min: number, max: number): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n))
    throw new ValidationError(`${field}: deve ser um número inteiro`, { field });
  if (n < min) throw new ValidationError(`${field}: mínimo ${min}`, { field });
  if (n > max) throw new ValidationError(`${field}: máximo ${max}`, { field });
  return n;
}

function date(v: unknown, field: string): string {
  if (typeof v !== 'string' || !DATE_RE.test(v.trim()) || Number.isNaN(Date.parse(v.trim())))
    throw new ValidationError(`${field}: use uma data válida`, { field });
  return v.trim();
}

const cents = (v: unknown, field: string) => intIn(v, field, 0, LIMITS.maxCents);
const bps = (v: unknown, field: string, max = 9_900) => intIn(v, field, 0, max);

function stamp(r: Record<string, unknown>): string {
  return typeof r.updatedAt === 'string' ? r.updatedAt : new Date(0).toISOString();
}

export const ingredients: CollectionSpec<Ingredient> = {
  name: 'ingredients',
  validate(raw) {
    const r = rec(raw, 'Insumo');
    return {
      id: id(r.id),
      updatedAt: stamp(r),
      name: text(r.name, 'Nome do insumo', { min: 1, max: LIMITS.name }),
      unit: parseUnit(r.unit, 'Unidade'),
      packageQty: parseQty(r.packageQty, 'Quantidade da embalagem'),
      packagePriceCents: cents(r.packagePriceCents, 'Preço da embalagem'),
      priceDate: date(r.priceDate ?? '2026-01-01', 'Data do preço'),
      note: text(r.note, 'Observação', { max: LIMITS.text }),
    };
  },
};

export const recipes: CollectionSpec<Recipe> = {
  name: 'recipes',
  validate(raw) {
    const r = rec(raw, 'Receita');
    if (!Array.isArray(r.items)) throw new ValidationError('Itens da receita: formato inválido');
    if (r.items.length > LIMITS.itemsPerRecipe)
      throw new ValidationError(`Itens da receita: máximo ${LIMITS.itemsPerRecipe}`);
    const items = r.items.map((it, i) => {
      const x = rec(it, `Item ${i + 1}`);
      return {
        ingredientId: id(x.ingredientId),
        qty: parseQty(x.qty, `Quantidade do item ${i + 1}`),
        unit: parseUnit(x.unit, `Unidade do item ${i + 1}`),
      };
    });
    return {
      id: id(r.id),
      updatedAt: stamp(r),
      name: text(r.name, 'Nome da receita', { min: 1, max: LIMITS.name }),
      items,
      yieldPortions: intIn(r.yieldPortions, 'Rendimento', 1, LIMITS.maxPortions),
      portionLabel: text(r.portionLabel ?? 'porção', 'Nome da porção', { max: 30 }) || 'porção',
      lossBps: bps(r.lossBps ?? 0, 'Perda', 9_000),
      prepMinutes: intIn(r.prepMinutes ?? 0, 'Tempo de preparo', 0, LIMITS.maxMinutes),
      packagingCents: cents(r.packagingCents ?? 0, 'Embalagem por porção'),
    };
  },
};

export const fixedCosts: CollectionSpec<FixedCost> = {
  name: 'fixedCosts',
  validate(raw) {
    const r = rec(raw, 'Custo fixo');
    return {
      id: id(r.id),
      updatedAt: stamp(r),
      name: text(r.name, 'Nome do custo', { min: 1, max: LIMITS.name }),
      monthlyCents: cents(r.monthlyCents, 'Valor mensal'),
    };
  },
};

export const channels: CollectionSpec<Channel> = {
  name: 'channels',
  validate(raw) {
    const r = rec(raw, 'Canal');
    const checkedAt = date(r.checkedAt, 'Data da conferência');
    return {
      id: id(r.id),
      updatedAt: stamp(r),
      name: text(r.name, 'Nome do canal', { min: 1, max: LIMITS.name }),
      percentBps: bps(r.percentBps, 'Taxa percentual'),
      fixedCents: cents(r.fixedCents ?? 0, 'Taxa fixa'),
      checkedAt,
      source: text(r.source, 'Fonte', { max: LIMITS.text }),
      note: text(r.note, 'Observação', { max: LIMITS.text }),
      active: r.active !== false,
      confirmed: r.confirmed === true,
    };
  },
};

export const SETTINGS_ID = 'main';

export const settings: CollectionSpec<Settings> = {
  name: 'settings',
  validate(raw) {
    const r = rec(raw, 'Configurações');
    return {
      id: id(r.id),
      updatedAt: stamp(r),
      businessName: text(r.businessName, 'Nome do negócio', { max: LIMITS.name }),
      hourRateCents: cents(r.hourRateCents ?? 0, 'Valor da sua hora'),
      workHoursPerMonth: intIn(r.workHoursPerMonth ?? 160, 'Horas de produção por mês', 1, 744),
      marginBps: bps(r.marginBps ?? 2_000, 'Margem desejada', 8_000),
      taxBps: bps(r.taxBps ?? 0, 'Imposto sobre a venda', 5_000),
      onboarded: r.onboarded === true,
      lastBackupAt: typeof r.lastBackupAt === 'string' ? r.lastBackupAt : '',
      backupSnoozeUntil: typeof r.backupSnoozeUntil === 'string' ? r.backupSnoozeUntil : '',
      installDismissals: intIn(r.installDismissals ?? 0, 'Instalação', 0, 1_000),
      theme: r.theme === 'light' || r.theme === 'dark' ? r.theme : 'auto',
      contact: text(r.contact, 'Contato', { max: LIMITS.name }),
    };
  },
};

export function defaultSettings(): Settings {
  return settings.validate({ id: SETTINGS_ID });
}

/** Confere se cada item da receita usa unidade compatível com a do insumo cadastrado. */
export function checkRecipeUnits(recipe: Recipe, byId: Map<string, Ingredient>): string[] {
  const problems: string[] = [];
  recipe.items.forEach((it, i) => {
    const ing = byId.get(it.ingredientId);
    if (!ing) problems.push(`Item ${i + 1}: insumo não encontrado (foi apagado?)`);
    else if (!compatible(ing.unit, it.unit))
      problems.push(`${ing.name}: comprado em ${ing.unit}, usado em ${it.unit} (grandezas diferentes)`);
  });
  return problems;
}

/** Identificador novo, curto e seguro para o armazenamento. */
export function newId(): string {
  const b = new Uint8Array(9);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}
