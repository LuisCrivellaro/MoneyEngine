import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { hashToken, type SalesDb } from './store.ts';

/**
 * Autenticação do servidor de vendas.
 * - Cliente: link de acesso de uso único (15 min) preparado no outbox de e-mail; sem senha.
 * - Administrador: token local (só o hash fica em disco); sessão curta.
 * - Sessão: id aleatório de 32 bytes no cookie (HttpOnly, SameSite=Strict); no banco só o hash.
 * - CSRF: token por sessão em todo formulário que muda estado, mais conferência de Origin.
 */

export type Role = 'member' | 'admin';

export const SESSION_COOKIE = 'me_s';
const TTL: Record<Role, number> = { member: 7 * 86_400_000, admin: 8 * 3_600_000 };
export const LOGIN_TOKEN_TTL_MS = 15 * 60_000;

export interface Session {
  role: Role;
  customerId: string | null;
  csrf: string;
}

const rnd = () => crypto.randomBytes(32).toString('base64url');

export function createSession(db: SalesDb, role: Role, customerId: string | null, now = new Date()) {
  const id = rnd();
  const csrf = rnd();
  db.run(
    'INSERT INTO sessions (id_hash, role, customer_id, csrf, expires_at, created_at) VALUES (?,?,?,?,?,?)',
    hashToken(id),
    role,
    customerId,
    csrf,
    new Date(now.getTime() + TTL[role]).toISOString(),
    now.toISOString(),
  );
  return { id, csrf, maxAgeSec: Math.floor(TTL[role] / 1000) };
}

export function readSession(db: SalesDb, id: string | undefined, now = new Date()): Session | null {
  if (!id || !/^[\w-]{40,60}$/.test(id)) return null;
  const s = db.get<{ role: Role; customer_id: string | null; csrf: string; expires_at: string }>(
    'SELECT role, customer_id, csrf, expires_at FROM sessions WHERE id_hash = ?',
    hashToken(id),
  );
  if (!s || s.expires_at <= now.toISOString()) return null;
  return { role: s.role, customerId: s.customer_id, csrf: s.csrf };
}

export function destroySession(db: SalesDb, id: string | undefined) {
  if (id) db.run('DELETE FROM sessions WHERE id_hash = ?', hashToken(id));
}

export function purgeExpired(db: SalesDb, now = new Date()) {
  const iso = now.toISOString();
  db.run('DELETE FROM sessions WHERE expires_at <= ?', iso);
  db.run('DELETE FROM login_tokens WHERE expires_at <= ? OR used_at IS NOT NULL', iso);
}

/** Cria o link de uso único para o cliente (o token em claro só vai para o e-mail preparado). */
export function createLoginToken(db: SalesDb, customerId: string, now = new Date()): string {
  const t = rnd();
  db.run(
    "INSERT INTO login_tokens (token_hash, role, customer_id, expires_at, used_at) VALUES (?, 'member', ?, ?, NULL)",
    hashToken(t),
    customerId,
    new Date(now.getTime() + LOGIN_TOKEN_TTL_MS).toISOString(),
  );
  return t;
}

function validLoginToken(db: SalesDb, token: string, now: Date): { h: string; customerId: string } | null {
  if (!/^[\w-]{40,60}$/.test(token)) return null;
  const h = hashToken(token);
  const row = db.get<{ customer_id: string; expires_at: string; used_at: string | null }>(
    'SELECT customer_id, expires_at, used_at FROM login_tokens WHERE token_hash = ?',
    h,
  );
  if (!row || row.used_at || row.expires_at <= now.toISOString()) return null;
  return { h, customerId: row.customer_id };
}

/** Confere o link sem gastá-lo (a página do GET mostra só o botão de entrar). */
export const loginTokenUsable = (db: SalesDb, token: string, now = new Date()) =>
  validLoginToken(db, token, now) !== null;

/** Consome o link: vale uma vez e só dentro do prazo. Só no POST (S05: leitores de e-mail abrem links). */
export function consumeLoginToken(db: SalesDb, token: string, now = new Date()): string | null {
  const v = validLoginToken(db, token, now);
  if (!v) return null;
  // Só um pedido consegue marcar o token como usado, mesmo com dois cliques simultâneos.
  const r = db.run(
    'UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL',
    now.toISOString(),
    v.h,
  );
  return Number(r.changes) === 1 ? v.customerId : null;
}

export const sameToken = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Token de administrador: gera um novo, guarda só o hash e devolve o token uma única vez. */
export function rotateAdminToken(dataDir: string): string {
  const t = `adm_${rnd()}`;
  const f = path.join(dataDir, 'keys', 'admin-token.sha256');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, hashToken(t), { mode: 0o600 });
  return t;
}

export function checkAdminToken(dataDir: string, token: string): boolean {
  const f = path.join(dataDir, 'keys', 'admin-token.sha256');
  if (!fs.existsSync(f) || !/^adm_[\w-]{40,60}$/.test(token)) return false;
  return sameToken(fs.readFileSync(f, 'utf8').trim(), hashToken(token));
}

/** Limite de requisições em memória (janela deslizante simples por chave). */
export class RateLimiter {
  static MAX_KEYS = 10_000;
  private readonly hits = new Map<string, number[]>();
  private readonly max: number;
  private readonly windowMs: number;
  constructor(max: number, windowMs: number) {
    this.max = max;
    this.windowMs = windowMs;
  }
  allow(key: string, now = Date.now()): boolean {
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (list.length >= this.max) {
      this.hits.set(key, list);
      return false;
    }
    list.push(now);
    this.hits.delete(key);
    this.hits.set(key, list); // reinsere: a ordem do Map fica do menos para o mais recente
    if (this.hits.size > RateLimiter.MAX_KEYS) this.prune(now);
    return true;
  }

  /**
   * Nunca zera tudo (S06): zerar deixaria quem gera muitas chaves furar o limite das outras.
   * Tira as chaves sem tentativa recente e, se ainda faltar espaço, as menos recentes.
   */
  private prune(now: number) {
    for (const [k, list] of this.hits) if (!list.some((t) => now - t < this.windowMs)) this.hits.delete(k);
    for (const k of this.hits.keys()) {
      if (this.hits.size <= RateLimiter.MAX_KEYS) break;
      this.hits.delete(k);
    }
  }
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    try {
      out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      // Valor malformado (ex.: '%' solto) é ignorado: não pode derrubar o servidor (S01).
    }
  }
  return out;
}

export function sessionCookie(id: string, maxAgeSec: number, secure: boolean) {
  return `${SESSION_COOKIE}=${id}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${secure ? '; Secure' : ''}`;
}
export const clearCookie = (secure: boolean) =>
  `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
