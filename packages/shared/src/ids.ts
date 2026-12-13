import { randomBytes } from 'node:crypto';

/** ID único e ordenável por tempo: `<prefixo>_<tempo base36><aleatório>`. Ex.: tsk_mbx1k2a9f3c1d2e4 */
export function newId(prefix: string): string {
  const time = Date.now().toString(36).padStart(9, '0');
  const rand = randomBytes(6).toString('hex');
  return `${prefix}_${time}${rand}`;
}

export const nowIso = () => new Date().toISOString();

export function todayLocal(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
