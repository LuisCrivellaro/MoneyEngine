import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CreativeScore, CreativeStatus } from './types.ts';

/**
 * Estado do sistema de anúncios: execuções do fluxo (com passos e retomada), biblioteca de
 * criativos com versões, variações, campanhas em rascunho, inteligência e log de eventos.
 * Arquivo local `data/marketing.sqlite` (fora do Git). Sem dado de cliente.
 */

const SCHEMA = `
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY, product TEXT NOT NULL, status TEXT NOT NULL, current_step TEXT,
  started_at TEXT NOT NULL, updated_at TEXT NOT NULL, error TEXT, cost_cents INTEGER NOT NULL DEFAULT 0,
  author TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS run_steps (
  run_id TEXT NOT NULL REFERENCES runs(id), step TEXT NOT NULL, position INTEGER NOT NULL,
  status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, started_at TEXT, finished_at TEXT,
  detail TEXT, error TEXT, PRIMARY KEY (run_id, step)
);
CREATE TABLE IF NOT EXISTS creatives (
  id TEXT PRIMARY KEY, product TEXT NOT NULL, kind TEXT NOT NULL, platform TEXT NOT NULL,
  format TEXT, concept TEXT, title TEXT NOT NULL, status TEXT NOT NULL, version INTEGER NOT NULL,
  file TEXT, text TEXT NOT NULL, meta TEXT NOT NULL DEFAULT '{}', score INTEGER, score_json TEXT,
  attempts INTEGER NOT NULL DEFAULT 0, cost_cents INTEGER NOT NULL DEFAULT 0, origin TEXT NOT NULL,
  run_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS creatives_product ON creatives(product, kind, status);
CREATE TABLE IF NOT EXISTS creative_versions (
  creative_id TEXT NOT NULL REFERENCES creatives(id), version INTEGER NOT NULL, text TEXT NOT NULL,
  file TEXT, score INTEGER, status TEXT NOT NULL, actor TEXT NOT NULL, note TEXT, at TEXT NOT NULL,
  PRIMARY KEY (creative_id, version)
);
CREATE TABLE IF NOT EXISTS variations (
  id TEXT PRIMARY KEY, product TEXT NOT NULL, test_id TEXT NOT NULL, json TEXT NOT NULL,
  status TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ab_tests (
  id TEXT PRIMARY KEY, product TEXT NOT NULL, json TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY, product TEXT NOT NULL, platform TEXT NOT NULL, name TEXT NOT NULL,
  status TEXT NOT NULL, json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, run_id TEXT, level TEXT NOT NULL,
  actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at TEXT NOT NULL);
`;

export interface CreativeRow {
  id: string;
  product: string;
  kind: string;
  platform: string;
  format: string | null;
  concept: string | null;
  title: string;
  status: CreativeStatus;
  version: number;
  file: string | null;
  text: string;
  meta: string;
  score: number | null;
  score_json: string | null;
  attempts: number;
  cost_cents: number;
  origin: string;
  run_id: string | null;
  created_at: string;
  updated_at: string;
}

type Arg = string | number | null;

export class MarketingStore {
  readonly db: DatabaseSync;
  constructor(file: string) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(SCHEMA);
  }
  all<T>(sql: string, ...a: Arg[]): T[] {
    return this.db.prepare(sql).all(...a) as T[];
  }
  get<T>(sql: string, ...a: Arg[]): T | undefined {
    return this.db.prepare(sql).get(...a) as T | undefined;
  }
  run(sql: string, ...a: Arg[]) {
    return this.db.prepare(sql).run(...a);
  }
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
  log(
    runId: string | null,
    level: 'info' | 'aviso' | 'erro',
    actor: string,
    action: string,
    detail: string,
    at = new Date(),
  ) {
    this.run(
      'INSERT INTO events (at, run_id, level, actor, action, detail) VALUES (?, ?, ?, ?, ?, ?)',
      at.toISOString(),
      runId,
      level,
      actor,
      action,
      detail.slice(0, 1000),
    );
  }
  setKv(key: string, value: unknown, at = new Date()) {
    this.run(
      'INSERT INTO kv (key, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at',
      key,
      JSON.stringify(value),
      at.toISOString(),
    );
  }
  getKv<T>(key: string): T | null {
    const r = this.get<{ json: string }>('SELECT json FROM kv WHERE key = ?', key);
    return r ? (JSON.parse(r.json) as T) : null;
  }

  /** Cria ou atualiza um criativo. Mudança de texto ou arquivo vira nova versão no histórico. */
  upsertCreative(
    c: Omit<
      CreativeRow,
      'version' | 'created_at' | 'updated_at' | 'score' | 'score_json' | 'attempts' | 'status'
    > & {
      status?: CreativeStatus;
    },
    actor: string,
    note = '',
    at = new Date(),
  ): CreativeRow {
    const now = at.toISOString();
    const cur = this.creative(c.id);
    if (!cur) {
      this.run(
        `INSERT INTO creatives (id, product, kind, platform, format, concept, title, status, version, file, text, meta, cost_cents, origin, run_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`,
        c.id,
        c.product,
        c.kind,
        c.platform,
        c.format,
        c.concept,
        c.title,
        c.status ?? 'rascunho',
        c.file,
        c.text,
        c.meta,
        c.cost_cents,
        c.origin,
        c.run_id,
        now,
        now,
      );
      this.run(
        'INSERT INTO creative_versions (creative_id, version, text, file, score, status, actor, note, at) VALUES (?, 1, ?, ?, NULL, ?, ?, ?, ?)',
        c.id,
        c.text,
        c.file,
        c.status ?? 'rascunho',
        actor,
        note || 'criado',
        now,
      );
      return this.creative(c.id) as CreativeRow;
    }
    if (cur.text === c.text && cur.file === c.file) {
      // Mesmo conteúdo: não vira versão nova, mas passa a pertencer à execução atual.
      this.run(
        'UPDATE creatives SET meta = ?, run_id = ?, updated_at = ? WHERE id = ?',
        c.meta,
        c.run_id,
        now,
        c.id,
      );
      return this.creative(c.id) as CreativeRow;
    }
    const v = cur.version + 1;
    this.run(
      'UPDATE creatives SET text = ?, file = ?, meta = ?, title = ?, version = ?, status = ?, score = NULL, score_json = NULL, cost_cents = cost_cents + ?, updated_at = ? WHERE id = ?',
      c.text,
      c.file,
      c.meta,
      c.title,
      v,
      c.status ?? 'rascunho',
      c.cost_cents,
      now,
      c.id,
    );
    this.run(
      'INSERT INTO creative_versions (creative_id, version, text, file, score, status, actor, note, at) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?)',
      c.id,
      v,
      c.text,
      c.file,
      c.status ?? 'rascunho',
      actor,
      note || 'nova versão',
      now,
    );
    return this.creative(c.id) as CreativeRow;
  }

  creative(id: string): CreativeRow | undefined {
    return this.get<CreativeRow>('SELECT * FROM creatives WHERE id = ?', id);
  }

  saveScore(id: string, s: CreativeScore, at = new Date()) {
    const status: CreativeStatus =
      s.verdict === 'aprovado' ? 'em_avaliacao' : s.verdict === 'corrigir' ? 'corrigir' : 'reprovado';
    this.run(
      'UPDATE creatives SET score = ?, score_json = ?, status = ?, attempts = attempts + 1, updated_at = ? WHERE id = ?',
      s.total,
      JSON.stringify(s),
      status,
      at.toISOString(),
      id,
    );
    this.run(
      'UPDATE creative_versions SET score = ?, status = ? WHERE creative_id = ? AND version = (SELECT version FROM creatives WHERE id = ?)',
      s.total,
      status,
      id,
      id,
    );
  }

  /**
   * Mudança de status pela central. Aprovar exige nota já calculada e sem reprovação;
   * "aprovado" aqui é aprovado PARA campanha em rascunho, nunca publicação.
   */
  setStatus(id: string, status: CreativeStatus, actor: string, note: string, at = new Date()) {
    const c = this.creative(id);
    if (!c) throw new Error(`criativo não encontrado: ${id}`);
    if (status === 'aprovado') {
      if (c.score === null) throw new Error('aprovar exige avaliação antes');
      const s = JSON.parse(c.score_json ?? '{}') as CreativeScore;
      if (s.verdict === 'reprovado')
        throw new Error('criativo reprovado na conformidade não pode ser aprovado');
    }
    this.run('UPDATE creatives SET status = ?, updated_at = ? WHERE id = ?', status, at.toISOString(), id);
    this.run(
      'UPDATE creative_versions SET status = ? WHERE creative_id = ? AND version = ?',
      status,
      id,
      c.version,
    );
    this.log(null, 'info', actor, `criativo_${status}`, `${id}: ${note}`.slice(0, 500), at);
  }
}
