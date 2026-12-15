import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Banco transacional de vendas (SQLite local; destino futuro: Postgres/Supabase, Etapa 09+).
 * Guarda o que o cofre NÃO pode guardar: clientes, pedidos, pagamentos, acessos, e-mails
 * preparados, tickets e eventos de tracking. Lançamentos financeiros são imutáveis.
 * Cada linha tem `environment` ('teste' | 'producao'): relatórios nunca misturam os dois.
 */

export type Env = 'teste' | 'producao';
export type Row = Record<string, unknown>;

const SCHEMA = `
PRAGMA busy_timeout = 5000;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS sales_events (
  event_key TEXT PRIMARY KEY, provider TEXT NOT NULL, event_id TEXT NOT NULL, kind TEXT NOT NULL,
  status TEXT, order_id TEXT NOT NULL, product_id TEXT NOT NULL, occurred_at TEXT NOT NULL,
  received_at TEXT NOT NULL, payload_hash TEXT NOT NULL, outcome TEXT NOT NULL, environment TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_sales_events_order ON sales_events(order_id);
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY, ref TEXT NOT NULL UNIQUE, email TEXT NOT NULL, locale TEXT NOT NULL,
  created_at TEXT NOT NULL, environment TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, provider TEXT NOT NULL, provider_order_id TEXT NOT NULL, customer_id TEXT NOT NULL REFERENCES customers(id),
  product_id TEXT NOT NULL, offer_id TEXT NOT NULL, status TEXT NOT NULL, status_at TEXT NOT NULL,
  gross_cents INTEGER NOT NULL, fee_cents INTEGER, currency TEXT NOT NULL, payment_method TEXT,
  is_order_bump INTEGER NOT NULL, origin_src TEXT, origin_sck TEXT, origin_xcod TEXT,
  approval_source TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, environment TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE TABLE IF NOT EXISTS entitlements (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), product_id TEXT NOT NULL,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id), status TEXT NOT NULL, granted_at TEXT NOT NULL,
  revoked_at TEXT, reason TEXT);
CREATE INDEX IF NOT EXISTS idx_entitlements_customer ON entitlements(customer_id, status);
CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), customer_id TEXT NOT NULL,
  product_id TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL,
  last_error TEXT, payload TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(order_id, kind));
CREATE TABLE IF NOT EXISTS revocations (
  lic TEXT PRIMARY KEY, product_id TEXT NOT NULL, order_id TEXT NOT NULL, reason TEXT NOT NULL,
  created_at TEXT NOT NULL, environment TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS email_outbox (
  id TEXT PRIMARY KEY, customer_id TEXT, template TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
  marketing INTEGER NOT NULL, status TEXT NOT NULL, dedupe_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL, environment TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS consents (
  customer_ref TEXT NOT NULL, kind TEXT NOT NULL, granted INTEGER NOT NULL, source TEXT NOT NULL,
  at TEXT NOT NULL, PRIMARY KEY (customer_ref, kind));
CREATE TABLE IF NOT EXISTS carts (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL, offer_code TEXT, customer_ref TEXT, status TEXT NOT NULL,
  messages INTEGER NOT NULL, reason TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, environment TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY, customer_id TEXT, product_id TEXT, category TEXT NOT NULL, subject TEXT NOT NULL,
  body TEXT NOT NULL, status TEXT NOT NULL, escalate INTEGER NOT NULL, suggestion TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, environment TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ticket_notes (
  id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id), author TEXT NOT NULL,
  body TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tracking_events (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, product_id TEXT, offer_id TEXT, session_id TEXT,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT,
  value_cents INTEGER, currency TEXT, created_at TEXT NOT NULL, environment TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_tracking_name ON tracking_events(name, created_at);
CREATE TABLE IF NOT EXISTS statement_matches (
 environment TEXT NOT NULL, entry_id TEXT NOT NULL, source TEXT NOT NULL, settled_on TEXT,
 channel TEXT, creative TEXT, country TEXT, details TEXT NOT NULL, recorded_at TEXT NOT NULL,
 stage TEXT NOT NULL, PRIMARY KEY(environment,entry_id,stage));
CREATE TRIGGER IF NOT EXISTS statement_no_update BEFORE UPDATE ON statement_matches
 BEGIN SELECT RAISE(ABORT,'Extrato imutável'); END;
CREATE TRIGGER IF NOT EXISTS statement_no_delete BEFORE DELETE ON statement_matches
 BEGIN SELECT RAISE(ABORT,'Extrato imutável'); END;
CREATE TABLE IF NOT EXISTS sales_ledger (
  id TEXT PRIMARY KEY, occurred_on TEXT NOT NULL, settled_on TEXT, category TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0), currency TEXT NOT NULL, product_id TEXT,
  offer_id TEXT, campaign TEXT, source TEXT NOT NULL, environment TEXT NOT NULL, recorded_at TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS sales_ledger_no_update BEFORE UPDATE ON sales_ledger
  BEGIN SELECT RAISE(ABORT, 'Lançamentos são imutáveis: registre um lançamento de correção'); END;
CREATE TRIGGER IF NOT EXISTS sales_ledger_no_delete BEFORE DELETE ON sales_ledger
  BEGIN SELECT RAISE(ABORT, 'Lançamentos são imutáveis: registre um lançamento de correção'); END;
CREATE TABLE IF NOT EXISTS failures (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, ref TEXT NOT NULL, error TEXT NOT NULL, body TEXT,
  attempts INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  id_hash TEXT PRIMARY KEY, role TEXT NOT NULL, customer_id TEXT, csrf TEXT NOT NULL,
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash TEXT PRIMARY KEY, role TEXT NOT NULL, customer_id TEXT, expires_at TEXT NOT NULL, used_at TEXT);
CREATE TABLE IF NOT EXISTS integration_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, integration TEXT NOT NULL, ok INTEGER NOT NULL, outcome TEXT NOT NULL,
  detail TEXT NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL, environment TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_integration_checks ON integration_checks(integration, environment, id);
CREATE TABLE IF NOT EXISTS email_sends (
  outbox_id TEXT PRIMARY KEY REFERENCES email_outbox(id), status TEXT NOT NULL, attempts INTEGER NOT NULL,
  next_attempt_at TEXT, last_error TEXT, provider_id TEXT, sent_at TEXT, updated_at TEXT NOT NULL, environment TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS conversion_jobs (
  id TEXT PRIMARY KEY, integration TEXT NOT NULL, kind TEXT NOT NULL, dedupe_key TEXT NOT NULL UNIQUE,
  payload TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL, next_attempt_at TEXT NOT NULL,
  last_error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, environment TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_conversion_jobs ON conversion_jobs(status, next_attempt_at);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
  ref TEXT, detail TEXT);
`;

export class SalesDb {
  readonly db: DatabaseSync;
  private readonly secret: Buffer;

  /** `secret` deriva a referência do cliente (HMAC do e-mail): nunca o sha256 puro (A05). */
  constructor(dbPath: string, secret: Buffer) {
    if (secret.length < 32) throw new Error('segredo de vendas: mínimo de 32 bytes');
    if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec(SCHEMA);
    this.secret = secret;
  }

  /** Referência pseudonimizada do cliente: HMAC-SHA-256 do e-mail com segredo do servidor. */
  customerRef(email: string): string {
    return crypto.createHmac('sha256', this.secret).update(email.trim().toLowerCase()).digest('hex');
  }

  /** Assinatura do link de descadastro: só quem recebeu o e-mail consegue descadastrar a referência. */
  unsubscribeToken(ref: string): string {
    return crypto.createHmac('sha256', this.secret).update(`unsub:${ref}`).digest('hex').slice(0, 40);
  }

  checkUnsubscribeToken(ref: string, token: string): boolean {
    if (!/^[a-f0-9]{64}$/.test(ref) || !/^[a-f0-9]{40}$/.test(token)) return false;
    return crypto.timingSafeEqual(Buffer.from(this.unsubscribeToken(ref)), Buffer.from(token));
  }

  all<T = Row>(sql: string, ...args: (string | number | null)[]): T[] {
    return this.db.prepare(sql).all(...args) as T[];
  }

  get<T = Row>(sql: string, ...args: (string | number | null)[]): T | undefined {
    return this.db.prepare(sql).get(...args) as T | undefined;
  }

  run(sql: string, ...args: (string | number | null)[]) {
    return this.db.prepare(sql).run(...args);
  }

  /** Transação curta; desfaz tudo se algo falhar. */
  tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      if (this.db.isTransaction) this.db.exec('ROLLBACK');
      throw e;
    }
  }

  audit(actor: string, action: string, ref: string | null, detail = '', at = new Date()) {
    this.run(
      'INSERT INTO audit_log (at, actor, action, ref, detail) VALUES (?, ?, ?, ?, ?)',
      at.toISOString(),
      actor,
      action,
      ref,
      detail.slice(0, 500),
    );
  }

  /**
   * Cópia consistente do banco (VACUUM INTO) num arquivo novo. Inclui e-mails de clientes:
   * o destino tem de ficar fora do Git e do cofre (padrão: data/backups, ignorado).
   */
  backup(dest: string): void {
    if (fs.existsSync(dest)) throw new Error(`backup já existe: ${dest}`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    this.db.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);
  }

  close() {
    this.db.close();
  }
}

/**
 * Confere o destino do backup (S08): ele contém e-mails em claro, então não pode cair no cofre
 * nem em pasta do repositório que vai para o Git (só data/, ignorada, é aceita).
 */
export function backupTargetProblem(
  dest: string,
  o: { rootDir: string; brainPath?: string | undefined },
): string | null {
  const inside = (dir: string) => {
    const rel = path.relative(path.resolve(dir), path.resolve(dest));
    return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
  };
  if (o.brainPath && inside(o.brainPath)) return 'o destino fica dentro do cofre (Obsidian)';
  if (inside(o.rootDir) && !inside(path.join(o.rootDir, 'data')))
    return 'o destino fica dentro do repositório, fora de data/ (iria para o Git)';
  return null;
}

/** Segredo local de vendas (32 bytes), criado na primeira vez em data/keys (fora do git). */
export function loadOrCreateSecret(dataDir: string): Buffer {
  const file = path.join(dataDir, 'keys', 'sales-secret.bin');
  if (fs.existsSync(file)) return fs.readFileSync(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const s = crypto.randomBytes(32);
  fs.writeFileSync(file, s, { mode: 0o600 });
  return s;
}

export const newKey = (prefix: string) => `${prefix}_${crypto.randomBytes(9).toString('base64url')}`;
export const hashToken = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
