/**
 * `me intel`: inteligência comercial entre rodadas de mineração (Etapa 06).
 * Lê e grava só arquivos JSON locais (registro em data/intel/); nada de rede, gasto ou publicação.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  diffRegistry,
  findDuplicates,
  needsReview,
  type OpportunityRecord,
  opportunityGate,
  type ScoreInput,
  scoreOpportunity,
} from '../../intel/src/index.ts';
import { ValidationError } from '../../shared/src/index.ts';
import type { CliArgs, TeamContext } from './team.ts';
import { insideRoot } from './tools.ts';

const flag = (a: CliArgs, k: string): string | undefined =>
  typeof a.flags[k] === 'string' ? (a.flags[k] as string) : undefined;

/**
 * Só lê dentro do repositório ou da pasta de dados configurada (MONEYENGINE_DATA_DIR).
 * Caminho relativo: procura primeiro a partir da raiz do repositório, depois da pasta de dados.
 */
/** `--file -` lê o JSON da entrada padrão: papéis sem escrita no disco (Offer Hunter) também pontuam. */
function readStdinJson<T>(
  read: () => Buffer = () => fs.readFileSync(0),
  isTTY = Boolean(process.stdin.isTTY),
): T {
  if (isTTY) throw new ValidationError('Com --file -, envie o JSON pela entrada padrão.');
  const buf = read();
  if (buf.length > 262_144) throw new ValidationError('JSON da entrada padrão maior que 256 KiB.');
  try {
    return JSON.parse(buf.toString('utf8')) as T;
  } catch {
    throw new ValidationError('JSON inválido na entrada padrão.');
  }
}

function parseInline<T>(text: string): T {
  if (text.length > 65_536) throw new ValidationError('--data maior que 64 KiB.');
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ValidationError('JSON inválido em --data.');
  }
}

function readJson<T>(ctx: TeamContext, file: string): T {
  if (file === '-') return readStdinJson<T>();
  const inside = (base: string, p: string) => {
    const rel = path.relative(base, p);
    return !rel.startsWith('..') && !path.isAbsolute(rel);
  };
  const fromData = path.resolve(ctx.config.dataDir, file);
  const fromRoot = path.resolve(ctx.config.rootDir, file);
  const abs =
    inside(ctx.config.dataDir, fromData) && (fs.existsSync(fromData) || !inside(ctx.config.rootDir, fromRoot))
      ? fromData
      : insideRoot(ctx.config.rootDir, file);
  if (!fs.existsSync(abs)) throw new ValidationError(`Arquivo não encontrado: ${file}`);
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8')) as T;
  } catch {
    throw new ValidationError(`JSON inválido: ${file}`);
  }
}

const registryOf = (v: unknown): OpportunityRecord[] => {
  const list = Array.isArray(v) ? v : (v as { opportunities?: unknown })?.opportunities;
  if (!Array.isArray(list))
    throw new ValidationError('Esperado um array de oportunidades ou { opportunities: [] }');
  return list as OpportunityRecord[];
};

export const defaultRegistryPath = (ctx: TeamContext) =>
  path.join(ctx.config.dataDir, 'intel', 'registry.json');

export function intel(ctx: TeamContext, sub: string | undefined, a: CliArgs): number {
  switch (sub) {
    case 'score': {
      // Arquivo: [{ id, score: ScoreInput, evidence: Evidence[] }]
      type Item = { id: string; score: ScoreInput; evidence?: [] };
      // --data: JSON na própria linha, entre aspas simples (papéis cuja guarda barra redirecionamento).
      const inline = flag(a, 'data');
      const items =
        inline !== undefined ? parseInline<Item[]>(inline) : readJson<Item[]>(ctx, need(a, 'file'));
      const rows = items.map((it) => {
        const s = scoreOpportunity(it.score);
        const g = opportunityGate(s, it.evidence ?? []);
        return {
          id: it.id,
          total: s.total,
          confidence: s.confidence,
          decision: g.decision,
          reasons: g.reasons,
        };
      });
      rows.sort((x, y) => y.total - x.total);
      if (a.flags.json) return ctx.out(JSON.stringify(rows, null, 2));
      for (const r of rows)
        ctx.out(
          `${String(r.total).padStart(3)}  ${r.confidence.padEnd(5)} ${r.decision.padEnd(10)} ${r.id}${r.reasons.length ? `  (${r.reasons.join('; ')})` : ''}`,
        );
      return 0;
    }
    case 'dedupe': {
      const groups = findDuplicates(registryOf(readJson(ctx, flag(a, 'file') ?? defaultRegistryPath(ctx))));
      if (a.flags.json) return ctx.out(JSON.stringify(groups, null, 2));
      if (!groups.length) return ctx.out('Nenhuma duplicata provável.');
      for (const g of groups) ctx.out(`Possível duplicata: ${g.join(', ')}`);
      return 0;
    }
    case 'diff':
    case 'review': {
      const prev = registryOf(readJson(ctx, need(a, 'prev')));
      const next = registryOf(readJson(ctx, flag(a, 'next') ?? defaultRegistryPath(ctx)));
      const d = diffRegistry(prev, next);
      if (sub === 'review') {
        const ids = needsReview(
          next,
          d,
          new Date().toISOString(),
          Number(flag(a, 'max-age-days') ?? 30),
          Number(flag(a, 'price-alert-bps') ?? 1000),
        );
        if (a.flags.json) return ctx.out(JSON.stringify(ids, null, 2));
        return ctx.out(ids.length ? `Reavaliar: ${ids.join(', ')}` : 'Nada a reavaliar.');
      }
      if (a.flags.json) return ctx.out(JSON.stringify(d, null, 2));
      ctx.out(`Novas: ${d.added.join(', ') || '-'}`);
      ctx.out(`Removidas: ${d.removed.join(', ') || '-'}`);
      for (const s of d.scoreChanges) ctx.out(`Nota ${s.id}: ${s.from} -> ${s.to}`);
      for (const p of d.priceChanges)
        ctx.out(
          `Preço ${p.id} / ${p.product}: ${(p.fromCents / 100).toFixed(2)} -> ${(p.toCents / 100).toFixed(2)} ${p.currency} (${p.changeBps / 100}%)`,
        );
      for (const c of d.newCompetitors) ctx.out(`Concorrente novo em ${c.id}: ${c.competitors.join(', ')}`);
      return 0;
    }
  }
  throw new ValidationError(
    'Use: me intel score --file f.json | dedupe [--file registro.json] | diff --prev a.json [--next b.json] | review --prev a.json [--next b.json]',
  );
}

function need(a: CliArgs, k: string): string {
  const v = flag(a, k);
  if (!v) throw new ValidationError(`Parâmetro obrigatório: --${k}`);
  return v;
}
