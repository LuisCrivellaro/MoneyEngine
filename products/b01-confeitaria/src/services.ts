import { decryptBackup, encryptBackup } from '../../../packages/factory/src/backup.ts';
import { type LicenseCheck, verifyLicense } from '../../../packages/factory/src/license.ts';
import { formatMoney } from '../../../packages/factory/src/money.ts';
import { simpleReport } from '../../../packages/factory/src/pdf.ts';
import type { CollectionSpec, Doc, LocalStore, Snapshot } from '../../../packages/factory/src/store.ts';
import { ValidationError } from '../../../packages/shared/src/errors.ts';
import { channelPrices, DEMO_RECIPE_LIMIT, defaultChannels, recipeCost } from './domain/calc.ts';
import {
  APP_ID,
  type Channel,
  channels,
  defaultSettings,
  type FixedCost,
  fixedCosts,
  type Ingredient,
  ingredients,
  newId,
  type Recipe,
  recipes,
  SETTINGS_ID,
  type Settings,
  settings,
} from './domain/model.ts';

/**
 * Regras do app sobre o armazenamento local: carregar, salvar, apagar com segurança, limite do
 * modo demonstração, licença, backup e PDF. Não toca no DOM (testável no Node).
 */

export interface LicenseDoc extends Doc {
  token: string;
  /** Ids revogados vistos na última conferência online. */
  revoked: string[];
  checkedOnlineAt: string;
}

export const licenses: CollectionSpec<LicenseDoc> = {
  name: 'license',
  validate(raw) {
    const r = (raw ?? {}) as Record<string, unknown>;
    if (typeof r.token !== 'string' || r.token.length > 4_000)
      throw new ValidationError('Código de licença inválido');
    const revoked = Array.isArray(r.revoked)
      ? r.revoked.filter((x): x is string => typeof x === 'string')
      : [];
    const code = r.token.trim();
    return {
      id: 'main',
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date(0).toISOString(),
      token: code,
      revoked,
      checkedOnlineAt: typeof r.checkedOnlineAt === 'string' ? r.checkedOnlineAt : '',
    };
  },
};

export const ALL_SPECS = [
  ingredients,
  recipes,
  fixedCosts,
  channels,
  settings,
  licenses,
] as unknown as CollectionSpec<Doc>[];

export interface AppData {
  ingredients: Ingredient[];
  recipes: Recipe[];
  fixedCosts: FixedCost[];
  channels: Channel[];
  settings: Settings;
}

export interface LicenseState {
  licensed: boolean;
  reason?: 'formato' | 'assinatura' | 'produto' | 'expirada' | 'revogada';
  plan?: string;
  /** Id da licença e referência da compra (hash, sem dado pessoal), para o suporte. */
  licId?: string;
  buyerRef?: string;
  /** O navegador não confere assinatura Ed25519. */
  unsupported?: boolean;
}

export const LICENSE_MESSAGES: Record<string, string> = {
  formato: 'Este código não parece completo. Confira se copiou tudo.',
  assinatura: 'Este código não é válido para o Calda.',
  produto: 'Este código não é válido para o Calda.',
  expirada: 'Este código expirou.',
  revogada: 'Este código foi cancelado (reembolso ou contestação). Fale com o suporte do site onde comprou.',
  navegador:
    'Este navegador não consegue conferir o código. Atualize o navegador ou tente em outro; seus dados continuam intactos.',
};

export const BACKUP_MIN_PASSWORD = 10;
const BACKUP_MAX_BYTES = 20 * 1024 * 1024;
const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, 'pt-BR');

export class AppService {
  readonly store: LocalStore;
  private readonly publicKey: string;
  private readonly now: () => Date;

  constructor(store: LocalStore, publicKey: string, now: () => Date = () => new Date()) {
    this.store = store;
    this.publicKey = publicKey;
    this.now = now;
  }

  today(): string {
    return this.now().toISOString().slice(0, 10);
  }

  /** Abre o armazenamento e cria configurações e canais iniciais na primeira vez. */
  async init(): Promise<void> {
    await this.store.open();
    if (!(await this.store.get(settings, SETTINGS_ID))) {
      await this.store.put(settings, defaultSettings());
      for (const c of defaultChannels(this.today())) await this.store.put(channels, c);
    }
  }

  async load(): Promise<AppData> {
    const [ing, rec, fix, chan, set] = await Promise.all([
      this.store.list(ingredients),
      this.store.list(recipes),
      this.store.list(fixedCosts),
      this.store.list(channels),
      this.store.get(settings, SETTINGS_ID),
    ]);
    return {
      ingredients: ing.sort(byName),
      recipes: rec.sort(byName),
      fixedCosts: fix.sort(byName),
      channels: chan,
      settings: set ?? defaultSettings(),
    };
  }

  async saveSettings(patch: Partial<Settings>): Promise<Settings> {
    const cur = (await this.store.get(settings, SETTINGS_ID)) ?? defaultSettings();
    return this.store.put(settings, { ...cur, ...patch, id: SETTINGS_ID });
  }

  async saveIngredient(raw: Partial<Ingredient>): Promise<Ingredient> {
    return this.store.put(ingredients, { ...raw, id: raw.id || newId() });
  }

  async saveFixedCost(raw: Partial<FixedCost>): Promise<FixedCost> {
    return this.store.put(fixedCosts, { ...raw, id: raw.id || newId() });
  }

  async saveChannel(raw: Partial<Channel>): Promise<Channel> {
    return this.store.put(channels, { ...raw, id: raw.id || newId() });
  }

  /** Salva a receita. Receita nova no modo demonstração respeita o limite. */
  async saveRecipe(raw: Partial<Recipe>): Promise<Recipe> {
    if (!raw.id) {
      const lic = await this.licenseState();
      const count = (await this.store.list(recipes)).length;
      if (!lic.licensed && count >= DEMO_RECIPE_LIMIT)
        throw new ValidationError(
          `No modo demonstração cabem ${DEMO_RECIPE_LIMIT} receitas. Ative seu código de licença para cadastrar mais.`,
        );
    }
    return this.store.put(recipes, { ...raw, id: raw.id || newId() });
  }

  /** Receitas que usam o insumo (para avisar antes de apagar). */
  async recipesUsing(ingredientId: string): Promise<Recipe[]> {
    return (await this.store.list(recipes)).filter((r) =>
      r.items.some((i) => i.ingredientId === ingredientId),
    );
  }

  async deleteIngredient(id: string): Promise<void> {
    const used = await this.recipesUsing(id);
    if (used.length)
      throw new ValidationError(
        `Esse insumo está em ${used.length === 1 ? 'uma receita' : `${used.length} receitas`} (${used.map((r) => r.name).join(', ')}). Tire o insumo da receita antes de apagar.`,
      );
    await this.store.remove(ingredients.name, id);
  }

  async deleteRecipe(id: string) {
    await this.store.remove(recipes.name, id);
  }
  async deleteFixedCost(id: string) {
    await this.store.remove(fixedCosts.name, id);
  }
  async deleteChannel(id: string) {
    await this.store.remove(channels.name, id);
  }

  // Licença

  async licenseState(): Promise<LicenseState> {
    const doc = await this.store.get(licenses, 'main');
    if (!doc) return { licensed: false };
    let r: LicenseCheck;
    try {
      r = await verifyLicense(doc.token, this.publicKey, {
        product: APP_ID,
        now: this.now(),
        revoked: new Set(doc.revoked),
      });
    } catch {
      return { licensed: false, unsupported: true };
    }
    return r.valid
      ? { licensed: true, plan: r.claims.plan, licId: r.claims.lic, buyerRef: r.claims.buyerRef.slice(0, 12) }
      : { licensed: false, reason: r.reason };
  }

  /** Confere e guarda o código. Devolve a mensagem de erro para a cliente, se houver. */
  async activate(
    token: string,
    revoked: ReadonlySet<string> = new Set(),
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const previous = await this.store.get(licenses, 'main');
    revoked = new Set([...(previous?.revoked ?? []), ...revoked]);
    const clean = token.replace(/\s+/g, '');
    if (!clean) return { ok: false, message: 'Cole o código de licença.' };
    if (clean.length > 4_000) return { ok: false, message: LICENSE_MESSAGES.formato as string };
    let r: LicenseCheck;
    try {
      r = await verifyLicense(clean, this.publicKey, { product: APP_ID, now: this.now(), revoked });
    } catch (e) {
      const unsupported =
        e instanceof Error && /Ed25519|not supported|algorithm/i.test(`${e.name} ${e.message}`);
      return { ok: false, message: LICENSE_MESSAGES[unsupported ? 'navegador' : 'formato'] as string };
    }
    if (!r.valid) return { ok: false, message: LICENSE_MESSAGES[r.reason] ?? 'Código recusado.' };
    await this.store.put(licenses, { id: 'main', token: clean, revoked: [...revoked], checkedOnlineAt: '' });
    return { ok: true };
  }

  /**
   * Atualiza a lista de revogação (baixada quando há internet). Une com a lista guardada em vez de
   * substituir: uma cópia velha (cache, rede instável) nunca desfaz um cancelamento. Cancelamento
   * por engano se resolve com licença nova, não "descancelando" (ver suporte/procedimentos.md).
   */
  async updateRevocations(list: unknown): Promise<LicenseState> {
    const doc = await this.store.get(licenses, 'main');
    if (doc && Array.isArray(list)) {
      const fresh = list.filter((x): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(x));
      const revoked = [...new Set([...doc.revoked, ...fresh])];
      await this.store.put(licenses, { ...doc, revoked, checkedOnlineAt: this.now().toISOString() });
    }
    return this.licenseState();
  }

  // Backup

  async exportBackup(
    password: string,
    opts: { iterations?: number } = {},
  ): Promise<{ fileName: string; json: string }> {
    if (password.length < BACKUP_MIN_PASSWORD)
      throw new ValidationError(`A senha do backup precisa de pelo menos ${BACKUP_MIN_PASSWORD} caracteres.`);
    const snap = await this.store.snapshot();
    const env = await encryptBackup(APP_ID, snap, password, { now: this.now(), ...opts });
    await this.saveSettings({ lastBackupAt: this.now().toISOString() });
    return { fileName: `calda-backup-${this.today()}.calda`, json: JSON.stringify(env) };
  }

  /** Abre o arquivo e mostra o que tem dentro, sem mexer nos dados atuais. */
  async openBackup(text: string, password: string): Promise<{ snapshot: Snapshot; summary: BackupSummary }> {
    if (text.length > BACKUP_MAX_BYTES)
      throw new ValidationError('Arquivo grande demais para ser um backup do Calda.');
    let env: unknown;
    try {
      env = JSON.parse(text);
    } catch {
      throw new ValidationError('Este arquivo não é um backup do Calda.');
    }
    let snap: unknown;
    try {
      snap = await decryptBackup(env, password, APP_ID);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (/senha|alterad/i.test(msg))
        throw new ValidationError('A senha não abriu o arquivo. Confira maiúsculas e minúsculas.');
      throw new ValidationError('Este arquivo não é um backup do Calda.');
    }
    const snapshot = snap as Snapshot;
    const c = snapshot?.collections ?? {};
    const n = (k: string) => (Array.isArray(c[k]) ? (c[k] as unknown[]).length : 0);
    return {
      snapshot,
      summary: {
        ingredients: n('ingredients'),
        recipes: n('recipes'),
        fixedCosts: n('fixedCosts'),
        channels: n('channels'),
        exportedAt: typeof snapshot?.exportedAt === 'string' ? snapshot.exportedAt : '',
      },
    };
  }

  /**
   * Substitui os dados atuais pelo backup já aberto (valida tudo antes de apagar). A licença é a
   * exceção: a lista de revogação une a do aparelho com a do backup (um backup antigo nunca desfaz
   * um cancelamento, D-040); um backup sem licença não apaga a licença ativa deste aparelho; e uma
   * licença válida do aparelho não é trocada por uma do backup que não vale mais (por exemplo, a
   * licença antiga cancelada depois que o suporte emitiu outra).
   */
  async restoreSnapshot(snapshot: Snapshot): Promise<{ restored: number }> {
    const fromBackup = snapshot.collections?.[licenses.name] ?? [];
    if (!Array.isArray(fromBackup))
      throw new ValidationError('Backup inválido: a licença está num formato desconhecido.');
    const current = await this.store.get(licenses, 'main');
    if (!current) return this.store.restore(snapshot, ALL_SPECS);
    const incoming = (fromBackup as Partial<LicenseDoc>[]).find((d) => d?.id === 'main');
    let merged: LicenseDoc = current;
    if (incoming) {
      const revoked = [
        ...new Set([...(Array.isArray(incoming.revoked) ? incoming.revoked : []), ...current.revoked]),
      ];
      const keepCurrent =
        !(await this.tokenValid(incoming.token, revoked)) && (await this.tokenValid(current.token, revoked));
      merged = keepCurrent ? { ...current, revoked } : { ...(incoming as LicenseDoc), revoked };
    }
    return this.store.restore(
      { ...snapshot, collections: { ...snapshot.collections, [licenses.name]: [merged] } },
      ALL_SPECS,
    );
  }

  private async tokenValid(token: unknown, revoked: string[]): Promise<boolean> {
    if (typeof token !== 'string' || !token) return false;
    try {
      const r = await verifyLicense(token, this.publicKey, {
        product: APP_ID,
        now: this.now(),
        revoked: new Set(revoked),
      });
      return r.valid;
    } catch {
      return false;
    }
  }

  async importBackup(text: string, password: string): Promise<{ restored: number }> {
    const { snapshot } = await this.openBackup(text, password);
    return this.restoreSnapshot(snapshot);
  }

  /** Apaga tudo deste aparelho (a pessoa confirma digitando APAGAR na interface). */
  async deleteEverything(confirmation: string): Promise<void> {
    if (confirmation.trim() !== 'APAGAR') throw new ValidationError('Digite APAGAR para confirmar.');
    await this.store.restore(
      {
        app: APP_ID,
        schemaVersion: this.store.schemaVersion,
        exportedAt: this.now().toISOString(),
        collections: {},
      },
      ALL_SPECS,
    );
    await this.init();
  }

  // PDF

  /** Preço por porção de cada receita no canal escolhido. */
  private async pricesFor(recipeIds: string[], channelId: string) {
    const d = await this.load();
    const channel = d.channels.find((c) => c.id === channelId);
    if (!channel) throw new ValidationError('Escolha um canal.');
    const chosen = recipeIds.map((id) => d.recipes.find((r) => r.id === id)).filter((r): r is Recipe => !!r);
    if (!chosen.length) throw new ValidationError('Escolha pelo menos uma receita.');
    const out: { recipe: Recipe; priceCents: number }[] = [];
    let orderFeeCents = 0;
    for (const r of chosen) {
      const cost = recipeCost(r, d.ingredients, d.fixedCosts, d.settings);
      if (!cost.ok) throw new ValidationError(`Receita "${r.name}": ${cost.problems[0]}`);
      const [p] = channelPrices(
        cost.perPortionCents,
        [{ ...channel, active: true }],
        d.settings,
        this.today(),
      );
      if (!p?.ok) throw new ValidationError(`Receita "${r.name}": ${p?.reason ?? 'sem preço'}`);
      out.push({ recipe: r, priceCents: p.priceCents });
      orderFeeCents = p.orderFeeCents;
    }
    return { d, out, orderFeeCents };
  }

  async menuPdf(input: { recipeIds: string[]; channelId: string }): Promise<Uint8Array> {
    const { d, out, orderFeeCents } = await this.pricesFor(input.recipeIds, input.channelId);
    const lic = await this.licenseState();
    const who = d.settings.businessName || 'Meu negócio';
    return simpleReport({
      title: `Cardápio - ${who}`,
      subtitle:
        new Intl.DateTimeFormat('pt-BR').format(this.now()) +
        (d.settings.contact ? ` · ${d.settings.contact}` : ''),
      paragraphs: orderFeeCents ? [`Taxa por pedido: ${formatMoney(orderFeeCents)}.`] : [],
      columns: [
        { header: 'Produto', width: 280 },
        { header: 'Porção', width: 110 },
        { header: 'Preço', width: 100, align: 'right' },
      ],
      rows: out.map(({ recipe, priceCents }) => [recipe.name, recipe.portionLabel, formatMoney(priceCents)]),
      footer: lic.licensed ? who : DEMO_FOOTER,
      createdAt: this.now(),
    }).toBytes();
  }

  async quotePdf(input: QuoteInput): Promise<Uint8Array> {
    const qty = new Map(input.items.map((i) => [i.recipeId, i.quantity]));
    for (const q of qty.values())
      if (!Number.isInteger(q) || q < 1 || q > 100_000)
        throw new ValidationError('Quantidade: número inteiro de 1 a 100.000.');
    if (!Number.isInteger(input.validDays) || input.validDays < 1 || input.validDays > 365)
      throw new ValidationError('Validade: de 1 a 365 dias.');
    const customer = (input.customer ?? '').trim().slice(0, 80);
    const note = (input.note ?? '').trim().slice(0, 300);
    const { d, out, orderFeeCents } = await this.pricesFor([...qty.keys()], input.channelId);
    const lic = await this.licenseState();
    const who = d.settings.businessName || 'Meu negócio';
    let total = 0;
    const rows = out.map(({ recipe, priceCents }) => {
      const q = qty.get(recipe.id) ?? 1;
      total += priceCents * q;
      return [
        recipe.name,
        `${q} ${recipe.portionLabel}`,
        formatMoney(priceCents),
        formatMoney(priceCents * q),
      ];
    });
    if (orderFeeCents) {
      total += orderFeeCents;
      rows.push(['Taxa por pedido', '1', formatMoney(orderFeeCents), formatMoney(orderFeeCents)]);
    }
    rows.push(['Total', '', '', formatMoney(total)]);
    const paragraphs = [
      customer ? `Cliente: ${customer}` : '',
      `Válido por ${input.validDays} ${input.validDays === 1 ? 'dia' : 'dias'}.`,
      note,
    ].filter(Boolean);
    return simpleReport({
      title: `Orçamento - ${who}`,
      subtitle:
        new Intl.DateTimeFormat('pt-BR').format(this.now()) +
        (d.settings.contact ? ` · ${d.settings.contact}` : ''),
      paragraphs,
      columns: [
        { header: 'Item', width: 210 },
        { header: 'Quantidade', width: 100 },
        { header: 'Preço unitário', width: 90, align: 'right' },
        { header: 'Total', width: 90, align: 'right' },
      ],
      rows,
      footer: lic.licensed ? who : DEMO_FOOTER,
      createdAt: this.now(),
    }).toBytes();
  }
}

export const DEMO_FOOTER = 'DEMONSTRAÇÃO - ative sua licença para tirar esta marca';

export interface QuoteInput {
  items: { recipeId: string; quantity: number }[];
  channelId: string;
  customer?: string;
  validDays: number;
  note?: string;
}

export interface BackupSummary {
  ingredients: number;
  recipes: number;
  fixedCosts: number;
  channels: number;
  exportedAt: string;
}
