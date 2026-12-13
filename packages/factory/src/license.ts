import { ValidationError } from '../../shared/src/errors.ts';
import { fromBase64, toBase64 } from './backup.ts';

/**
 * Licença assinada (Ed25519, WebCrypto). O servidor de licenças (Worker que recebe o webhook do
 * checkout) assina com a chave privada; o app confere offline com a chave pública embutida.
 * A licença não carrega dado pessoal: só o hash do comprador (o mesmo `buyerRef` do commerce).
 * Revogação (reembolso, chargeback) é por lista de ids, consultada quando há internet.
 */

export interface LicenseClaims {
  v: 1;
  /** Id da licença (único; é o que entra na lista de revogação). */
  lic: string;
  product: string;
  plan: string;
  /** sha256 do e-mail do comprador, em hexadecimal. */
  buyerRef: string;
  /** Emissão e expiração, em segundos desde 1970 (UTC). exp null = vitalícia. */
  iat: number;
  exp: number | null;
}

export type LicenseCheck =
  | { valid: true; claims: LicenseClaims }
  | {
      valid: false;
      reason: 'formato' | 'assinatura' | 'produto' | 'expirada' | 'revogada';
      claims?: LicenseClaims;
    };

type Key = Awaited<ReturnType<typeof crypto.subtle.importKey>>;

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64url = (bytes: Uint8Array) =>
  toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new ValidationError('base64url inválido');
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bytes = fromBase64(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  // Só a forma canônica: cada código tem um único texto válido (sem variantes nos bits de preenchimento).
  if (b64url(bytes) !== s) throw new ValidationError('base64url inválido');
  return bytes;
};

/** Gera o par de chaves (uma vez, pelo Luis; a privada vai para o segredo do Worker). */
export async function generateLicenseKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ])) as unknown as { publicKey: Key; privateKey: Key };
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const priv = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  return { publicKey: b64url(pub), privateKey: b64url(priv) };
}

function checkClaims(c: LicenseClaims) {
  if (c.v !== 1) throw new ValidationError('licença: versão');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(c.lic)) throw new ValidationError('licença: id');
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(c.product)) throw new ValidationError('licença: produto');
  if (!/^[a-z0-9_-]{1,40}$/.test(c.plan)) throw new ValidationError('licença: plano');
  if (!/^[a-f0-9]{64}$/.test(c.buyerRef)) throw new ValidationError('licença: buyerRef sha256');
  if (!Number.isInteger(c.iat) || (c.exp !== null && (!Number.isInteger(c.exp) || c.exp <= c.iat)))
    throw new ValidationError('licença: datas');
}

export async function signLicense(claims: LicenseClaims, privateKey: string): Promise<string> {
  checkClaims(claims);
  const key = await crypto.subtle.importKey('pkcs8', fromB64url(privateKey), { name: 'Ed25519' }, false, [
    'sign',
  ]);
  const body = b64url(enc.encode(JSON.stringify(claims)));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, key, enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

export async function verifyLicense(
  token: string,
  publicKey: string,
  opts: { product: string; now?: Date; revoked?: ReadonlySet<string> },
): Promise<LicenseCheck> {
  const parts = token.trim().split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { valid: false, reason: 'formato' };
  let claims: LicenseClaims;
  let sig: Uint8Array<ArrayBuffer>;
  try {
    claims = JSON.parse(dec.decode(fromB64url(parts[0]))) as LicenseClaims;
    checkClaims(claims);
    sig = fromB64url(parts[1]);
  } catch {
    return { valid: false, reason: 'formato' };
  }
  const key = await crypto.subtle.importKey('raw', fromB64url(publicKey), { name: 'Ed25519' }, false, [
    'verify',
  ]);
  const ok = await crypto.subtle.verify({ name: 'Ed25519' }, key, sig, enc.encode(parts[0]));
  if (!ok) return { valid: false, reason: 'assinatura' };
  if (claims.product !== opts.product) return { valid: false, reason: 'produto', claims };
  const nowSec = Math.floor((opts.now ?? new Date()).getTime() / 1000);
  if (claims.exp !== null && nowSec >= claims.exp) return { valid: false, reason: 'expirada', claims };
  if (opts.revoked?.has(claims.lic)) return { valid: false, reason: 'revogada', claims };
  return { valid: true, claims };
}
