import fs from 'node:fs';
import path from 'node:path';
import { oneOf, requireRecord, slug, str, strArray, ValidationError } from '../../shared/src/index.ts';
import type { AgentRegistry } from './agents.ts';
import type { TaskQueue } from './queue.ts';
import type { Task } from './types.ts';
import { planWorkflow, type WorkflowDefinition } from './workflows.ts';

/**
 * Rotinas recorrentes (configs/routines.json). Cada rotina, quando vence, vira tarefas na fila;
 * quem executa continua sendo o despacho (`me tick`/`me run`), com os mesmos limites de custo.
 * Idempotência: o runId é `routine:<id>:<período>`, então rodar o tick várias vezes no mesmo período
 * não duplica nada. Toda rotina nasce desligada; ligar é decisão do Luis (docs/routines.md).
 */

export const CADENCES = ['daily', 'weekly', 'monthly'] as const;
export type Cadence = (typeof CADENCES)[number];

export interface RoutineTask {
  agent: string;
  type: string;
  title: string;
  objective: string;
  acceptanceCriteria: string[];
}

export interface Routine {
  id: string;
  name: string;
  cadence: Cadence;
  /** Hora local "HH:MM" a partir da qual a rotina vence no período. */
  at: string;
  /** Semanal: 1 = segunda ... 7 = domingo. */
  weekday: number | null;
  /** Mensal: dia do mês (1-28). */
  day: number | null;
  enabled: boolean;
  workflow: string | null;
  params: Record<string, string>;
  task: RoutineTask | null;
  /** Integrações que precisam estar conectadas (senão a rotina é pulada com motivo). */
  requires: string[];
  description: string;
}

export interface RoutineConfig {
  timezone: string;
  routines: Routine[];
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseRoutines(
  raw: unknown,
  agents: AgentRegistry,
  workflows: WorkflowDefinition[],
): RoutineConfig {
  const o = requireRecord(raw, 'configs/routines.json');
  const timezone = str(o.timezone, 'timezone');
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: timezone });
  } catch {
    throw new ValidationError(`timezone inválido: ${timezone}`);
  }
  if (!Array.isArray(o.routines)) throw new ValidationError('routines: lista obrigatória');
  const seen = new Set<string>();
  const routines = o.routines.map((r0, i): Routine => {
    const w = `routines[${i}]`;
    const r = requireRecord(r0, w);
    const cadence = oneOf(r.cadence, `${w}.cadence`, CADENCES);
    const routine: Routine = {
      id: slug(r.id, `${w}.id`),
      name: str(r.name, `${w}.name`),
      cadence,
      at: str(r.at, `${w}.at`, { pattern: HHMM }),
      weekday: cadence === 'weekly' ? Number(r.weekday) : null,
      day: cadence === 'monthly' ? Number(r.day) : null,
      enabled: r.enabled === true,
      workflow: r.workflow === undefined ? null : slug(r.workflow, `${w}.workflow`),
      params: (r.params ?? {}) as Record<string, string>,
      task: null,
      requires: strArray(r.requires, `${w}.requires`, { optional: true }),
      description: str(r.description, `${w}.description`, { min: 10 }),
    };
    if (
      cadence === 'weekly' &&
      !(
        Number.isInteger(routine.weekday) &&
        (routine.weekday as number) >= 1 &&
        (routine.weekday as number) <= 7
      )
    )
      throw new ValidationError(`${w}.weekday: 1 (segunda) a 7 (domingo)`);
    if (
      cadence === 'monthly' &&
      !(Number.isInteger(routine.day) && (routine.day as number) >= 1 && (routine.day as number) <= 28)
    )
      throw new ValidationError(`${w}.day: 1 a 28`);
    if (r.task !== undefined) {
      const t = requireRecord(r.task, `${w}.task`);
      routine.task = {
        agent: slug(t.agent, `${w}.task.agent`),
        type: str(t.type, `${w}.task.type`),
        title: str(t.title, `${w}.task.title`, { min: 3 }),
        objective: str(t.objective, `${w}.task.objective`, { min: 10 }),
        acceptanceCriteria: strArray(t.acceptanceCriteria, `${w}.task.acceptanceCriteria`, { min: 1 }),
      };
      const def = agents.get(routine.task.agent);
      if (!def.permissions.taskTypes.includes(routine.task.type))
        throw new ValidationError(`${w}: ${routine.task.agent} não executa ${routine.task.type}`);
    }
    if (Boolean(routine.workflow) === Boolean(routine.task))
      throw new ValidationError(`${w}: informe workflow OU task`);
    if (routine.workflow) {
      const wf = workflows.find((x) => x.id === routine.workflow);
      if (!wf) throw new ValidationError(`${w}: workflow desconhecido ${routine.workflow}`);
      for (const p of wf.params)
        if (!routine.params[p])
          throw new ValidationError(`${w}: parâmetro ${p} do workflow ${wf.id} ausente`);
    }
    if (seen.has(routine.id)) throw new ValidationError(`${w}: id duplicado ${routine.id}`);
    seen.add(routine.id);
    return routine;
  });
  return { timezone, routines };
}

export function loadRoutines(
  rootDir: string,
  agents: AgentRegistry,
  workflows: WorkflowDefinition[],
): RoutineConfig {
  const file = path.join(rootDir, 'configs', 'routines.json');
  return parseRoutines(JSON.parse(fs.readFileSync(file, 'utf8')), agents, workflows);
}

/** Partes da data no fuso da operação. */
export function localParts(
  d: Date,
  timezone: string,
): { y: number; m: number; d: number; hhmm: string; weekday: number } {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(String(p.weekday)) + 1;
  const hour = String(p.hour) === '24' ? '00' : String(p.hour);
  return {
    y: Number(p.year),
    m: Number(p.month),
    d: Number(p.day),
    hhmm: `${hour}:${p.minute}`,
    weekday: wd,
  };
}

/** Semana ISO (AAAA-Www) de uma data civil. */
function isoWeek(y: number, m: number, d: number): string {
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dow);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Chave do período corrente e do anterior (para relatórios "do período que fechou"). */
export function periodKeys(
  cadence: Cadence,
  now: Date,
  timezone: string,
): { period: string; previousPeriod: string } {
  const p = localParts(now, timezone);
  if (cadence === 'daily') {
    const prev = new Date(Date.UTC(p.y, p.m - 1, p.d - 1));
    return {
      period: `${p.y}-${pad(p.m)}-${pad(p.d)}`,
      previousPeriod: `${prev.getUTCFullYear()}-${pad(prev.getUTCMonth() + 1)}-${pad(prev.getUTCDate())}`,
    };
  }
  if (cadence === 'weekly') {
    const prev = new Date(Date.UTC(p.y, p.m - 1, p.d - 7));
    return {
      period: isoWeek(p.y, p.m, p.d),
      previousPeriod: isoWeek(prev.getUTCFullYear(), prev.getUTCMonth() + 1, prev.getUTCDate()),
    };
  }
  const prevMonth = p.m === 1 ? `${p.y - 1}-12` : `${p.y}-${pad(p.m - 1)}`;
  return { period: `${p.y}-${pad(p.m)}`, previousPeriod: prevMonth };
}

export interface RoutineCheck {
  routine: Routine;
  runId: string;
  period: string;
  due: boolean;
  reason: string;
}

/**
 * Diz o que vence agora. `connected(id)` informa se uma integração exigida está conectada.
 * Não cria nada: só decide (para `me routines due` e para o tick).
 */
export function checkRoutines(
  cfg: RoutineConfig,
  queue: TaskQueue,
  now: Date,
  connected: (integration: string) => boolean,
): RoutineCheck[] {
  return cfg.routines.map((r) => {
    const { period } = periodKeys(r.cadence, now, cfg.timezone);
    const runId = `routine:${r.id}:${period}`;
    const p = localParts(now, cfg.timezone);
    const base = { routine: r, runId, period };
    if (!r.enabled) return { ...base, due: false, reason: 'desligada (configs/routines.json)' };
    const missing = r.requires.filter((i) => !connected(i));
    if (missing.length)
      return { ...base, due: false, reason: `integração não conectada: ${missing.join(', ')}` };
    if (queue.listByRun(runId).length)
      return { ...base, due: false, reason: `já planejada neste período (${period})` };
    if (r.cadence === 'weekly' && p.weekday < (r.weekday as number))
      return { ...base, due: false, reason: `vence no dia ${r.weekday} da semana` };
    if (r.cadence === 'monthly' && p.d < (r.day as number))
      return { ...base, due: false, reason: `vence no dia ${r.day} do mês` };
    const sameDay =
      r.cadence === 'daily' ||
      (r.cadence === 'weekly' && p.weekday === r.weekday) ||
      (r.cadence === 'monthly' && p.d === r.day);
    if (sameDay && p.hhmm < r.at) return { ...base, due: false, reason: `vence às ${r.at}` };
    return { ...base, due: true, reason: 'vencida' };
  });
}

/** Coloca a rotina na fila (idempotente por período). */
export function planRoutine(
  queue: TaskQueue,
  cfg: RoutineConfig,
  r: Routine,
  workflows: WorkflowDefinition[],
  now: Date,
): { runId: string; tasks: Task[] } {
  const keys = periodKeys(r.cadence, now, cfg.timezone);
  const runId = `routine:${r.id}:${keys.period}`;
  const fill = (v: string) =>
    v.replace(/\{\{period\}\}/g, keys.period).replace(/\{\{previousPeriod\}\}/g, keys.previousPeriod);
  const params = Object.fromEntries(Object.entries(r.params).map(([k, v]) => [k, fill(String(v))]));
  if (r.workflow) {
    const wf = workflows.find((w) => w.id === r.workflow) as WorkflowDefinition;
    return planWorkflow(queue, wf, { params, createdBy: 'system', runId });
  }
  const t = r.task as RoutineTask;
  const task = queue.submit(
    {
      agent: t.agent,
      type: t.type,
      title: fill(t.title),
      inputs: { routine: r.id, runId, step: r.id, objective: fill(t.objective), params },
      expectedResult: fill(t.objective),
      acceptanceCriteria: t.acceptanceCriteria,
      idempotencyKey: `${runId}:${r.id}`,
    },
    'system',
  );
  return { runId, tasks: [task] };
}
