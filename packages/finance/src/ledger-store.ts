import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { newId } from '../../shared/src/index.ts';
import { type Currency, type LedgerEntry, validateEntry } from './ledger.ts';

type Row = Record<string, unknown>;

/**
 * Ledger local (SQLite) para lançamentos financeiros reais. Lançamentos são imutáveis:
 * correção = novo lançamento com nota (trilha de auditoria). Fonte oficial futura: Postgres/Supabase.
 */
export class LedgerStore {
  readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS ledger_entries (
        id TEXT PRIMARY KEY,
        occurred_on TEXT NOT NULL,
        settled_on TEXT,
        category TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
        currency TEXT NOT NULL,
        product_id TEXT,
        source TEXT NOT NULL,
        note TEXT,
        recorded_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ledger_period ON ledger_entries(currency, occurred_on);
      CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger_entries
        BEGIN SELECT RAISE(ABORT, 'Lançamentos são imutáveis: registre um lançamento de correção'); END;
      CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger_entries
        BEGIN SELECT RAISE(ABORT, 'Lançamentos são imutáveis: registre um lançamento de correção'); END;
    `);
  }

  close(): void {
    this.db.close();
  }

  add(entry: Omit<LedgerEntry, 'id'> & { id?: string }): LedgerEntry {
    const e = validateEntry({ ...entry, id: entry.id ?? newId('led') });
    this.db
      .prepare(
        'INSERT INTO ledger_entries (id, occurred_on, settled_on, category, amount_cents, currency, product_id, source, note, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        e.id,
        e.occurredOn,
        e.settledOn,
        e.category,
        e.amountCents,
        e.currency,
        e.productId,
        e.source,
        e.note ?? null,
        new Date().toISOString(),
      );
    return e;
  }

  list(filter: { currency?: Currency } = {}): LedgerEntry[] {
    const rows = (
      filter.currency
        ? this.db
            .prepare('SELECT * FROM ledger_entries WHERE currency = ? ORDER BY occurred_on')
            .all(filter.currency)
        : this.db.prepare('SELECT * FROM ledger_entries ORDER BY occurred_on').all()
    ) as Row[];
    return rows.map((r) => ({
      id: String(r.id),
      occurredOn: String(r.occurred_on),
      settledOn: (r.settled_on as string | null) ?? null,
      category: r.category as LedgerEntry['category'],
      amountCents: Number(r.amount_cents),
      currency: r.currency as Currency,
      productId: (r.product_id as string | null) ?? null,
      source: String(r.source),
      ...(r.note ? { note: String(r.note) } : {}),
    }));
  }

  count(): number {
    return Number((this.db.prepare('SELECT COUNT(*) n FROM ledger_entries').get() as Row).n);
  }
}
