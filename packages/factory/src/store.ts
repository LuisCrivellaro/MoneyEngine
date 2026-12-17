import { ValidationError } from '../../shared/src/errors.ts';

/**
 * Armazenamento local-first. O produto grava coleções de documentos num `KeyValue` (IndexedDB no
 * navegador, memória nos testes). Toda gravação valida o documento; o esquema tem versão e
 * migrações em ordem, aplicadas ao abrir e ao importar um backup antigo.
 */

export interface KeyValue {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  keys(prefix: string): Promise<string[]>;
  /**
   * Troca, de uma vez só, todas as chaves que começam com `prefix` (menos as que `keep` preserva)
   * por `entries`. Tudo ou nada: se falhar, os dados anteriores ficam intactos.
   */
  replacePrefix(prefix: string, keep: (key: string) => boolean, entries: [string, unknown][]): Promise<void>;
}

/** Implementação em memória (testes e modo "sem armazenamento"). Copia os valores para isolar. */
export class MemoryKV implements KeyValue {
  private readonly map = new Map<string, string>();
  async get(key: string) {
    const v = this.map.get(key);
    return v === undefined ? undefined : JSON.parse(v);
  }
  async set(key: string, value: unknown) {
    this.map.set(key, JSON.stringify(value));
  }
  async delete(key: string) {
    this.map.delete(key);
  }
  async keys(prefix: string) {
    return [...this.map.keys()].filter((k) => k.startsWith(prefix)).sort();
  }
  async replacePrefix(prefix: string, keep: (key: string) => boolean, entries: [string, unknown][]) {
    // Serializa tudo antes de mexer no mapa: um valor inválido não deixa nada pela metade.
    const serialized = entries.map(([k, v]) => [k, JSON.stringify(v)] as const);
    for (const k of [...this.map.keys()]) if (k.startsWith(prefix) && !keep(k)) this.map.delete(k);
    for (const [k, v] of serialized) this.map.set(k, v);
  }
}

export interface Doc {
  id: string;
  updatedAt: string;
}

export interface CollectionSpec<T extends Doc> {
  name: string;
  /** Valida e normaliza; lança ValidationError com mensagem para o usuário. */
  validate(raw: unknown): T;
}

export interface Snapshot {
  app: string;
  schemaVersion: number;
  exportedAt: string;
  collections: Record<string, Doc[]>;
}

/** Migração de `from` para `from + 1`, sobre o snapshot inteiro. */
export type Migration = (s: Snapshot) => Snapshot;

const META = '__meta';
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export class LocalStore {
  private readonly kv: KeyValue;
  private readonly app: string;
  /** migrations[i] leva da versão i+1 para i+2; a versão atual é migrations.length + 1. */
  private readonly migrations: Migration[];
  private readonly clock: () => Date;

  constructor(kv: KeyValue, app: string, migrations: Migration[] = [], clock: () => Date = () => new Date()) {
    this.kv = kv;
    this.app = app;
    this.migrations = migrations;
    this.clock = clock;
  }

  get schemaVersion() {
    return this.migrations.length + 1;
  }

  private key(collection: string, id: string) {
    return `${this.app}:${collection}:${id}`;
  }

  /** Abre o armazenamento e migra os dados gravados por uma versão antiga do produto. */
  async open(): Promise<void> {
    const meta = (await this.kv.get(`${this.app}:${META}`)) as { schemaVersion?: number } | undefined;
    const current = meta?.schemaVersion ?? this.schemaVersion;
    if (current > this.schemaVersion)
      throw new ValidationError('dados gravados por uma versão mais nova do app: atualize a página');
    if (current < this.schemaVersion) {
      const migrated = this.migrate(await this.snapshot(current), current);
      await this.replaceAll(migrated);
    }
    await this.kv.set(`${this.app}:${META}`, { schemaVersion: this.schemaVersion });
  }

  async put<T extends Doc>(spec: CollectionSpec<T>, raw: unknown): Promise<T> {
    const doc = spec.validate(raw);
    if (!ID.test(doc.id)) throw new ValidationError('id: letras, números, _ ou -, até 64');
    const stamped = { ...doc, updatedAt: this.clock().toISOString() };
    await this.kv.set(this.key(spec.name, doc.id), stamped);
    return stamped;
  }

  async get<T extends Doc>(spec: CollectionSpec<T>, id: string): Promise<T | undefined> {
    const v = await this.kv.get(this.key(spec.name, id));
    return v === undefined ? undefined : spec.validate(v);
  }

  async list<T extends Doc>(spec: CollectionSpec<T>): Promise<T[]> {
    const keys = await this.kv.keys(`${this.app}:${spec.name}:`);
    const docs: T[] = [];
    for (const k of keys) docs.push(spec.validate(await this.kv.get(k)));
    return docs;
  }

  async remove(collection: string, id: string): Promise<void> {
    await this.kv.delete(this.key(collection, id));
  }

  /** Tudo o que o app guardou, para o backup. */
  async snapshot(schemaVersion = this.schemaVersion): Promise<Snapshot> {
    const collections: Record<string, Doc[]> = {};
    for (const k of await this.kv.keys(`${this.app}:`)) {
      const [, collection] = k.split(':');
      if (!collection || collection === META) continue;
      const list = collections[collection] ?? [];
      list.push((await this.kv.get(k)) as Doc);
      collections[collection] = list;
    }
    return { app: this.app, schemaVersion, exportedAt: this.clock().toISOString(), collections };
  }

  private migrate(s: Snapshot, from: number): Snapshot {
    let out = s;
    for (let v = from; v < this.schemaVersion; v++) {
      const m = this.migrations[v - 1];
      if (!m) throw new ValidationError(`migração ausente da versão ${v}`);
      out = { ...m(out), schemaVersion: v + 1 };
    }
    return out;
  }

  /** Substitui todos os dados do app numa única operação do armazenamento (achado A6, 17/12/2026). */
  private async replaceAll(s: Snapshot) {
    const entries: [string, unknown][] = [];
    for (const [collection, docs] of Object.entries(s.collections))
      for (const d of docs) entries.push([this.key(collection, d.id), d]);
    await this.kv.replacePrefix(`${this.app}:`, (k) => k.endsWith(`:${META}`), entries);
  }

  /**
   * Restaura um snapshot (vindo do backup), migrando se for antigo. Valida tudo antes de apagar
   * qualquer coisa: um arquivo ruim nunca deixa o app pela metade.
   */
  async restore(s: Snapshot, specs: CollectionSpec<Doc>[]): Promise<{ restored: number }> {
    if (s.app !== this.app) throw new ValidationError(`backup de outro produto (${s.app})`);
    if (!Number.isInteger(s.schemaVersion) || s.schemaVersion < 1 || s.schemaVersion > this.schemaVersion)
      throw new ValidationError('versão do backup incompatível com este app');
    const migrated = this.migrate(s, s.schemaVersion);
    const known = new Map(specs.map((sp) => [sp.name, sp]));
    let restored = 0;
    const clean: Snapshot = { ...migrated, collections: {} };
    for (const [name, docs] of Object.entries(migrated.collections)) {
      const spec = known.get(name);
      if (!spec) throw new ValidationError(`coleção desconhecida no backup: ${name}`);
      clean.collections[name] = docs.map((d) => {
        const v = spec.validate(d);
        if (!ID.test(v.id)) throw new ValidationError(`id inválido no backup: ${name}`);
        restored++;
        return v;
      });
    }
    await this.replaceAll(clean);
    await this.kv.set(`${this.app}:${META}`, { schemaVersion: this.schemaVersion });
    return { restored };
  }
}
