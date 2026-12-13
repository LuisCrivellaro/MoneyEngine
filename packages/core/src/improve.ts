import type { TaskQueue } from './queue.ts';

/**
 * Melhoria contínua (Workflow 09): lê o histórico real da fila e aponta gargalos, erros recorrentes,
 * agentes com mais falhas e custo. Só fatos da fila; as hipóteses saem marcadas como hipóteses.
 */

export interface AgentScore {
  agent: string;
  finished: number;
  failed: number;
  retries: number;
  reviewRejected: number;
  released: number;
  runs: number;
  costUsd: number;
  unknownCostRuns: number;
  avgRunSeconds: number | null;
}

export interface ImprovementScan {
  since: string;
  agents: AgentScore[];
  recurringErrors: { pattern: string; count: number; agents: string[] }[];
  stuck: { taskId: string; agent: string; status: string; hours: number; title: string }[];
  findings: string[];
  hypotheses: string[];
}

type Row = Record<string, unknown>;

/** Normaliza mensagens de erro para agrupar (tira ids, números e caminhos). */
export function errorPattern(msg: string): string {
  return msg
    .replace(/tsk_[a-z0-9]+/gi, '<tarefa>')
    .replace(/[A-Za-z]:\\[^\s]+|\/[^\s]+\/[^\s]+/g, '<caminho>')
    .replace(/\d+/g, 'N')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

export function scanImprovements(queue: TaskQueue, since: string, now = new Date()): ImprovementScan {
  const db = queue.db;
  const events = db
    .prepare(
      `SELECT e.kind kind, e.message message, e.data data, t.agent agent FROM task_events e JOIN tasks t ON t.id = e.task_id
       WHERE e.at >= ? ORDER BY e.id`,
    )
    .all(since) as Row[];
  const by = new Map<string, AgentScore & { durations: number[] }>();
  const get = (agent: string) => {
    let s = by.get(agent);
    if (!s) {
      s = {
        agent,
        finished: 0,
        failed: 0,
        retries: 0,
        reviewRejected: 0,
        released: 0,
        runs: 0,
        costUsd: 0,
        unknownCostRuns: 0,
        avgRunSeconds: null,
        durations: [],
      };
      by.set(agent, s);
    }
    return s;
  };
  const errors = new Map<string, { count: number; agents: Set<string> }>();
  for (const e of events) {
    const s = get(String(e.agent));
    const kind = String(e.kind);
    if (kind === 'succeeded') s.finished++;
    if (kind === 'failed') s.failed++;
    if (kind === 'retry_scheduled') s.retries++;
    if (kind === 'review_rejected') s.reviewRejected++;
    if (kind === 'released') s.released++;
    if (kind === 'usage') {
      s.runs++;
      const d = JSON.parse(String(e.data ?? '{}')) as { costUsd?: number | null; durationMs?: number };
      if (typeof d.costUsd === 'number') s.costUsd += d.costUsd;
      else s.unknownCostRuns++;
      if (typeof d.durationMs === 'number') s.durations.push(d.durationMs / 1000);
    }
    if (kind === 'failed' || kind === 'retry_scheduled' || kind === 'review_rejected') {
      const msg = String(e.message).replace(/^[^:]*:\s*/, '');
      const p = errorPattern(msg);
      const cur = errors.get(p) ?? { count: 0, agents: new Set<string>() };
      cur.count++;
      cur.agents.add(String(e.agent));
      errors.set(p, cur);
    }
  }
  const agents = [...by.values()]
    .map(({ durations, ...s }) => ({
      ...s,
      costUsd: Math.round(s.costUsd * 10_000) / 10_000,
      avgRunSeconds: durations.length
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : null,
    }))
    .sort((a, b) => b.failed + b.retries - (a.failed + a.retries));

  const nowMs = now.getTime();
  const limits: Record<string, number> = {
    awaiting_approval: 48,
    in_review: 24,
    blocked: 24,
    running: 2,
    paused: 168,
  };
  const stuck = (
    db
      .prepare(
        "SELECT id, agent, status, title, updated_at FROM tasks WHERE status IN ('awaiting_approval','in_review','blocked','running','paused')",
      )
      .all() as Row[]
  )
    .map((r) => ({
      taskId: String(r.id),
      agent: String(r.agent),
      status: String(r.status),
      title: String(r.title),
      hours: Math.round((nowMs - Date.parse(String(r.updated_at))) / 3_600_000),
    }))
    .filter((t) => t.hours >= (limits[t.status] ?? 24));

  const recurringErrors = [...errors.entries()]
    .filter(([, v]) => v.count >= 2)
    .map(([pattern, v]) => ({ pattern, count: v.count, agents: [...v.agents] }))
    .sort((a, b) => b.count - a.count);

  const findings: string[] = [];
  const hypotheses: string[] = [];
  for (const a of agents) {
    const attempts = a.finished + a.failed + a.retries;
    if (attempts >= 3 && (a.failed + a.retries) / attempts >= 0.3)
      findings.push(
        `${a.agent}: ${a.failed} falha(s) e ${a.retries} nova(s) tentativa(s) em ${attempts} desfecho(s) desde ${since.slice(0, 10)}`,
      );
    if (a.reviewRejected > 0)
      findings.push(`${a.agent}: ${a.reviewRejected} entrega(s) recusada(s) na revisão`);
    if (a.released > 0)
      findings.push(`${a.agent}: ${a.released} execução(ões) devolvida(s) por limite do provedor`);
  }
  for (const e of recurringErrors.slice(0, 5)) {
    findings.push(`Erro recorrente (${e.count}x, ${e.agents.join(', ')}): ${e.pattern}`);
    hypotheses.push(
      `HIPÓTESE: o erro "${e.pattern.slice(0, 60)}" tem causa comum; registrar em Erros e Soluções e corrigir na skill ou no código.`,
    );
  }
  for (const s of stuck)
    findings.push(`Parada há ${s.hours} h (${s.status}): ${s.taskId} ${s.agent} — ${s.title}`);
  const costly = [...agents].sort((a, b) => b.costUsd - a.costUsd)[0];
  if (costly && costly.costUsd > 0)
    hypotheses.push(
      `HIPÓTESE: ${costly.agent} concentra o maior custo de IA (US$ ${costly.costUsd.toFixed(2)}); testar modelo ou esforço menor nas tarefas simples.`,
    );
  if (stuck.some((s) => s.status === 'awaiting_approval'))
    hypotheses.push(
      'HIPÓTESE: aprovações paradas atrasam o ciclo; agrupar decisões no relatório diário do Orchestrator.',
    );
  return { since, agents, recurringErrors, stuck, findings, hypotheses };
}
