import type { KeyValue } from '../store.ts';

/**
 * `KeyValue` sobre IndexedDB (navegador). Um banco por produto, um object store "kv".
 * Valores passam por JSON para manter o mesmo comportamento da `MemoryKV` dos testes.
 * Também pede armazenamento persistente, que reduz o risco de o navegador apagar os dados.
 */
export class IdbKV implements KeyValue {
  private readonly dbName: string;
  private db: Promise<IDBDatabase> | null = null;

  constructor(dbName: string) {
    this.dbName = dbName;
  }

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB indisponível'));
      req.onblocked = () => reject(new Error('IndexedDB bloqueado por outra aba'));
    });
    return this.db;
  }

  private async run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? req.error ?? new Error('falha no IndexedDB'));
      tx.onabort = () => reject(tx.error ?? new Error('gravação cancelada (espaço cheio?)'));
    });
  }

  async get(key: string): Promise<unknown> {
    const v = await this.run('readonly', (s) => s.get(key) as IDBRequest<string | undefined>);
    return v === undefined ? undefined : JSON.parse(v);
  }

  async set(key: string, value: unknown): Promise<void> {
    await this.run('readwrite', (s) => s.put(JSON.stringify(value), key));
  }

  async delete(key: string): Promise<void> {
    await this.run('readwrite', (s) => s.delete(key));
  }

  async keys(prefix: string): Promise<string[]> {
    const range = IDBKeyRange.bound(prefix, `${prefix}￿`);
    const all = await this.run('readonly', (s) => s.getAllKeys(range));
    return (all as string[]).sort();
  }

  /** Apaga e regrava tudo numa única transação: se a aba fechar ou o espaço acabar, nada muda. */
  async replacePrefix(
    prefix: string,
    keep: (key: string) => boolean,
    entries: [string, unknown][],
  ): Promise<void> {
    const serialized = entries.map(([k, v]) => [k, JSON.stringify(v)] as const);
    const db = await this.open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      const store = tx.objectStore('kv');
      const req = store.getAllKeys(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
      req.onsuccess = () => {
        for (const k of req.result as string[]) if (!keep(k)) store.delete(k);
        for (const [k, v] of serialized) store.put(v, k);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('falha no IndexedDB'));
      tx.onabort = () => reject(tx.error ?? new Error('gravação cancelada (espaço cheio?)'));
    });
  }
}

/** Pede armazenamento persistente. Devolve se o navegador concedeu (ou já tinha concedido). */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/** iPhone/iPad no Safari sem instalar na tela inicial: o caso em que o sistema pode apagar dados. */
export function isIosNotInstalled(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}
