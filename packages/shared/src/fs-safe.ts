import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { LockTimeoutError } from './errors.ts';

export const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

/**
 * Escrita atômica: grava em arquivo temporário (oculto, mesma pasta) e renomeia.
 * Um leitor nunca vê arquivo pela metade. No Windows, tenta de novo se o destino estiver ocupado.
 */
export async function atomicWriteFile(file: string, data: string): Promise<void> {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`);
  fs.writeFileSync(tmp, data, { encoding: 'utf8', flag: 'wx' });
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(tmp, file);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code ?? '';
      if (!RETRY_CODES.has(code) || attempt >= 8) {
        fs.rmSync(tmp, { force: true });
        throw err;
      }
      await sleep(25 * (attempt + 1));
    }
  }
}

export interface LockOptions {
  /** Quanto esperar pelo lock antes de desistir. */
  timeoutMs?: number;
  /** Lock mais velho que isso é considerado abandonado (processo caiu) e pode ser tomado. */
  staleMs?: number;
  /** Quem está segurando (agente/processo), gravado no arquivo de lock para diagnóstico. */
  owner?: string;
}

/**
 * Lock exclusivo entre processos baseado em arquivo (criação com O_EXCL).
 * Mesmo protocolo usado pelo script do cofre (.brain/me-brain.mjs): `<lockDir>/<sha1(chave)>.lock`.
 */
export async function withLock<T>(
  lockDir: string,
  key: string,
  fn: () => Promise<T> | T,
  opts: LockOptions = {},
) {
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const staleMs = opts.staleMs ?? 30_000;
  fs.mkdirSync(lockDir, { recursive: true });
  // nosemgrep: ajinabraham.njsscan.crypto.crypto_node.node_sha1 -- SHA-1 só para nomear o arquivo de lock, sem uso de segurança
  const lockFile = path.join(lockDir, `${createHash('sha1').update(key.toLowerCase()).digest('hex')}.lock`);
  const started = Date.now();
  let fd: number | undefined;
  while (fd === undefined) {
    try {
      fd = fs.openSync(lockFile, 'wx');
      fs.writeSync(
        fd,
        JSON.stringify({
          key,
          owner: opts.owner ?? 'unknown',
          pid: process.pid,
          at: new Date().toISOString(),
        }),
      );
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      try {
        const age = Date.now() - fs.statSync(lockFile).mtimeMs;
        if (age > staleMs) {
          fs.rmSync(lockFile, { force: true });
          continue;
        }
      } catch {
        continue; // lock sumiu entre as chamadas: tenta de novo
      }
      if (Date.now() - started > timeoutMs) {
        throw new LockTimeoutError(`Recurso ocupado por outro agente: ${key}`, { key, lockFile });
      }
      // nosemgrep: ajinabraham.njsscan.crypto.crypto_node.node_insecure_random_generator -- espaçamento entre tentativas, sem uso de segurança
      await sleep(20 + Math.floor(Math.random() * 40));
    }
  }
  try {
    return await fn();
  } finally {
    fs.closeSync(fd);
    fs.rmSync(lockFile, { force: true });
  }
}
