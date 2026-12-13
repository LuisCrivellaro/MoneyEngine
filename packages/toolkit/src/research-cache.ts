import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Cache local de pesquisa (`me research`), para não repetir a mesma consulta pública em cada tarefa.
 * - Fica em `data/research-cache/` (fora do git). Uma consulta = um arquivo, nome pelo hash da chave.
 * - Guarda a data da coleta ORIGINAL: quem lê do cache vê há quanto tempo o dado foi coletado e
 *   nunca apresenta dado antigo como novo.
 * - Resultado vazio não é guardado (fonte fora do ar não vira "não existe" por um dia inteiro).
 * - Arquivo corrompido ou de outra versão é ignorado e a consulta vai à fonte.
 */

export const RESEARCH_CACHE_VERSION = 1;
export const DEFAULT_RESEARCH_MAX_AGE_HOURS = 24;

export interface CachedResearch<T> {
  data: T;
  /** Data da coleta na fonte (ISO). */
  capturedAt: string;
  /** true quando veio do cache. */
  fromCache: boolean;
}

interface CacheFile<T> {
  version: number;
  key: string;
  capturedAt: string;
  data: T;
}

export interface ResearchCacheOptions {
  /** Validade em horas (0 = não usa o cache). */
  maxAgeHours?: number;
  /** Ignora o cache e consulta a fonte (o resultado novo substitui o antigo). */
  fresh?: boolean;
  /** Relógio injetável (testes). */
  now?: () => number;
  /** Considera vazio e não guarda (padrão: array vazio). */
  isEmpty?: (data: unknown) => boolean;
}

const defaultEmpty = (d: unknown) => Array.isArray(d) && d.length === 0;

export function researchCacheKey(source: string, query: Record<string, unknown>): string {
  const ordered = Object.fromEntries(
    Object.entries(query)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  return `${source}:${JSON.stringify(ordered)}`;
}

export class ResearchCache {
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  private file(key: string): string {
    return path.join(this.dir, `${createHash('sha256').update(key).digest('hex').slice(0, 32)}.json`);
  }

  read<T>(key: string): CacheFile<T> | null {
    try {
      const v = JSON.parse(fs.readFileSync(this.file(key), 'utf8')) as CacheFile<T>;
      if (v?.version !== RESEARCH_CACHE_VERSION || v.key !== key || Number.isNaN(Date.parse(v.capturedAt)))
        return null;
      return v;
    } catch {
      return null;
    }
  }

  write<T>(key: string, data: T, capturedAt: string): void {
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = `${this.file(key)}.${process.pid}.tmp`;
    const body: CacheFile<T> = { version: RESEARCH_CACHE_VERSION, key, capturedAt, data };
    fs.writeFileSync(tmp, JSON.stringify(body));
    fs.renameSync(tmp, this.file(key));
  }

  /** Devolve do cache se estiver dentro da validade; senão consulta a fonte e guarda. */
  async get<T>(
    key: string,
    fetcher: () => Promise<T>,
    opts: ResearchCacheOptions = {},
  ): Promise<CachedResearch<T>> {
    const now = opts.now ?? Date.now;
    const maxAgeHours = opts.maxAgeHours ?? DEFAULT_RESEARCH_MAX_AGE_HOURS;
    const useCache = !opts.fresh && maxAgeHours > 0;
    if (useCache) {
      const hit = this.read<T>(key);
      if (hit) {
        const age = now() - Date.parse(hit.capturedAt);
        if (age >= 0 && age <= maxAgeHours * 3_600_000)
          return { data: hit.data, capturedAt: hit.capturedAt, fromCache: true };
      }
    }
    const data = await fetcher();
    const capturedAt = new Date(now()).toISOString();
    if (maxAgeHours > 0 && !(opts.isEmpty ?? defaultEmpty)(data)) this.write(key, data, capturedAt);
    return { data, capturedAt, fromCache: false };
  }
}
