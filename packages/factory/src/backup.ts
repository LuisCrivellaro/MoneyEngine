import { ValidationError } from '../../shared/src/errors.ts';

/**
 * Backup cifrado com senha (produtos local-first: os dados ficam no aparelho do cliente, e o backup
 * é a única cópia fora dele). WebCrypto puro: PBKDF2-SHA-256 para derivar a chave e AES-GCM para
 * cifrar e autenticar. Funciona no navegador e no Node 24. Sem a senha, ninguém (nem nós) lê.
 */

export const BACKUP_FORMAT = 'moneyengine-backup';
export const BACKUP_VERSION = 1;
/** Iterações do PBKDF2-SHA-256 (recomendação OWASP de 2023 em diante: 600 mil). */
export const PBKDF2_ITERATIONS = 600_000;
/** Maior número de iterações aceito ao abrir um backup (protege contra arquivo adulterado). */
export const PBKDF2_MAX_ITERATIONS = 5_000_000;

/** Base64 do tamanho exato esperado, ou undefined (nunca lança). */
function safeBytes(v: unknown, size: number): Uint8Array<ArrayBuffer> | undefined {
  if (typeof v !== 'string' || v.length > 64) return undefined;
  try {
    const b = fromBase64(v);
    return b.length === size ? b : undefined;
  } catch {
    return undefined;
  }
}

export interface BackupEnvelope {
  format: typeof BACKUP_FORMAT;
  version: number;
  /** Produto que gerou o backup: impede importar o arquivo de um produto em outro. */
  app: string;
  createdAt: string;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
  data: string;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  if (password.length < 8) throw new ValidationError('senha do backup: mínimo de 8 caracteres');
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Cifra um valor JSON. `iterations` só deve ser reduzido em teste. */
export async function encryptBackup(
  app: string,
  payload: unknown,
  password: string,
  opts: { iterations?: number; now?: Date } = {},
): Promise<BackupEnvelope> {
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(app)) throw new ValidationError('app: slug do produto');
  const iterations = opts.iterations ?? PBKDF2_ITERATIONS;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations);
  const header = { app, version: BACKUP_VERSION };
  const plain = enc.encode(JSON.stringify(payload));
  // O cabeçalho entra como dado autenticado: trocar o app ou a versão invalida o arquivo.
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode(JSON.stringify(header)) },
    key,
    plain,
  );
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    app,
    createdAt: (opts.now ?? new Date()).toISOString(),
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toBase64(salt) },
    cipher: { name: 'AES-GCM', iv: toBase64(iv) },
    data: toBase64(new Uint8Array(data)),
  };
}

/** Decifra e devolve o JSON original. Senha errada ou arquivo alterado: ValidationError. */
export async function decryptBackup(
  envelope: unknown,
  password: string,
  expectedApp: string,
): Promise<unknown> {
  const e = envelope as Partial<BackupEnvelope> | null;
  if (!e || e.format !== BACKUP_FORMAT) throw new ValidationError('arquivo não é um backup do MoneyEngine');
  if (e.version !== BACKUP_VERSION) throw new ValidationError(`versão de backup não suportada: ${e.version}`);
  if (e.app !== expectedApp) throw new ValidationError(`backup de outro produto (${e.app})`);
  if (!e.kdf || !e.cipher || typeof e.data !== 'string') throw new ValidationError('backup incompleto');
  // Teto de iterações: um arquivo adulterado com 2^31 iterações travaria a aba ao restaurar.
  if (
    !Number.isInteger(e.kdf.iterations) ||
    e.kdf.iterations < 1_000 ||
    e.kdf.iterations > PBKDF2_MAX_ITERATIONS
  )
    throw new ValidationError('backup com parâmetros de chave inválidos');
  const salt = safeBytes(e.kdf.salt, 16);
  const iv = safeBytes(e.cipher.iv, 12);
  if (!salt || !iv) throw new ValidationError('backup com parâmetros de chave inválidos');
  const key = await deriveKey(password, salt, e.kdf.iterations);
  const header = { app: e.app, version: e.version };
  try {
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: enc.encode(JSON.stringify(header)),
      },
      key,
      fromBase64(e.data),
    );
    return JSON.parse(dec.decode(plain));
  } catch {
    throw new ValidationError('senha errada ou arquivo de backup alterado');
  }
}
