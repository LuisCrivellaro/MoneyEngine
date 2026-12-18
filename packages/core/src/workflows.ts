import fs from 'node:fs';
import path from 'node:path';
import { newId, oneOf, requireRecord, slug, str, strArray, ValidationError } from '../../shared/src/index.ts';
import type { AgentRegistry } from './agents.ts';
import type { TaskQueue } from './queue.ts';
import { PRIORITIES, type Priority, type Task } from './types.ts';

export interface WorkflowStep {
  key: string;
  agent: string;
  type: string;
  title: string;
  dependsOn: string[];
  expectedResult: string;
  acceptanceCriteria: string[];
  sensitiveActions: string[];
  priority: Priority;
  /** Portão de decisão do Luis (ex.: aprovar produto), mesmo sem ação sensível. */
  requiresApproval: boolean;
  /** Quem revisa o resultado antes de a etapa contar como concluída (agente ou "luis"). */
  reviewer: string | null;
  /** Orientação curta da etapa (vai para o objetivo da tarefa). */
  objective: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  params: string[];
  steps: WorkflowStep[];
}

const PARAM = /\{\{(\w+)\}\}/g;

export function parseWorkflow(
  raw: unknown,
  agents: AgentRegistry,
  source = 'workflow.json',
): WorkflowDefinition {
  const o = requireRecord(raw, source);
  if (!Array.isArray(o.steps) || o.steps.length === 0)
    throw new ValidationError(`${source}.steps: lista obrigatória`);
  const params = strArray(o.params, `${source}.params`, { optional: true });
  const seen = new Set<string>();
  const steps = o.steps.map((s, i): WorkflowStep => {
    const r = requireRecord(s, `${source}.steps[${i}]`);
    const where = `${source}.steps[${i}]`;
    const step: WorkflowStep = {
      key: slug(r.key, `${where}.key`),
      agent: slug(r.agent, `${where}.agent`),
      type: str(r.type, `${where}.type`),
      title: str(r.title, `${where}.title`, { min: 3 }),
      dependsOn: strArray(r.dependsOn, `${where}.dependsOn`, { optional: true }),
      expectedResult: str(r.expectedResult, `${where}.expectedResult`, { min: 5 }),
      acceptanceCriteria: strArray(r.acceptanceCriteria, `${where}.acceptanceCriteria`, { min: 1 }),
      sensitiveActions: strArray(r.sensitiveActions, `${where}.sensitiveActions`, { optional: true }),
      priority: oneOf(r.priority ?? 'normal', `${where}.priority`, PRIORITIES),
      requiresApproval: r.requiresApproval === true,
      reviewer: r.reviewer === undefined ? null : str(r.reviewer, `${where}.reviewer`),
      objective: r.objective === undefined ? '' : str(r.objective, `${where}.objective`, { min: 10 }),
    };
    if (step.reviewer && step.reviewer !== 'luis') agents.get(step.reviewer);
    if (step.reviewer === step.agent)
      throw new ValidationError(`${where}: o agente não revisa a própria etapa`);
    if (seen.has(step.key)) throw new ValidationError(`${where}: key duplicada "${step.key}"`);
    for (const d of step.dependsOn)
      if (!seen.has(d))
        throw new ValidationError(
          `${where}: depende de "${d}", que precisa vir antes (garante ausência de ciclos)`,
        );
    const agent = agents.get(step.agent);
    if (!agent.permissions.taskTypes.includes(step.type))
      throw new ValidationError(`${where}: ${step.agent} não executa "${step.type}"`);
    for (const m of step.title.matchAll(PARAM))
      if (!params.includes(m[1] ?? ''))
        throw new ValidationError(`${where}: parâmetro {{${m[1]}}} não declarado em params`);
    seen.add(step.key);
    return step;
  });
  return {
    id: slug(o.id, `${source}.id`),
    name: str(o.name, `${source}.name`),
    description: str(o.description, `${source}.description`, { min: 10 }),
    params,
    steps,
  };
}

export function loadWorkflows(rootDir: string, agents: AgentRegistry): WorkflowDefinition[] {
  const dir = path.join(rootDir, 'workflows');
  const out: WorkflowDefinition[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name, 'workflow.json');
    if (!e.isDirectory() || !fs.existsSync(file)) continue;
    const wf = parseWorkflow(
      JSON.parse(fs.readFileSync(file, 'utf8')),
      agents,
      `workflows/${e.name}/workflow.json`,
    );
    if (wf.id !== e.name) throw new ValidationError(`workflows/${e.name}: id "${wf.id}" difere da pasta`);
    out.push(wf);
  }
  return out;
}

/**
 * Transforma um workflow em tarefas reais na fila, com dependências entre etapas.
 * Idempotente por `runId`: planejar de novo o mesmo run não duplica tarefas.
 */
export function planWorkflow(
  queue: TaskQueue,
  wf: WorkflowDefinition,
  opts: { params?: Record<string, string>; productId?: string | null; createdBy: string; runId?: string },
): { runId: string; tasks: Task[] } {
  const params = opts.params ?? {};
  for (const p of wf.params)
    if (!params[p]) throw new ValidationError(`Parâmetro obrigatório do workflow ${wf.id}: ${p}`);
  const runId = opts.runId ?? newId('run');
  const ids = new Map<string, string>();
  const tasks: Task[] = [];
  for (const step of wf.steps) {
    const task = queue.submit(
      {
        agent: step.agent,
        type: step.type,
        title: step.title.replace(PARAM, (_, k: string) => params[k] ?? ''),
        productId: opts.productId ?? null,
        priority: step.priority,
        dependsOn: step.dependsOn.map((d) => ids.get(d) as string),
        inputs: {
          workflow: wf.id,
          runId,
          step: step.key,
          params,
          ...(step.objective
            ? { objective: step.objective.replace(PARAM, (_, k: string) => params[k] ?? '') }
            : {}),
        },
        reviewer: step.reviewer,
        expectedResult: step.expectedResult,
        acceptanceCriteria: step.acceptanceCriteria,
        sensitiveActions: step.sensitiveActions,
        requiresApproval: step.requiresApproval,
        idempotencyKey: `${wf.id}:${runId}:${step.key}`,
      },
      opts.createdBy,
      { workflow: true },
    );
    ids.set(step.key, task.id);
    tasks.push(task);
  }
  return { runId, tasks };
}

/** Situação de uma execução de workflow: etapas, estado e progresso. */
/** Concluída, mas o próprio agente declarou a entrega parcial (achado da reauditoria de 18/12/2026). */
export function isPartial(t: Task): boolean {
  return t.status === 'succeeded' && (t.result as { status?: unknown } | null)?.status === 'partial';
}

export function workflowRunStatus(
  queue: TaskQueue,
  runId: string,
): {
  runId: string;
  workflow: string | null;
  done: number;
  /** Concluídas com resultado declarado parcial pelo agente: contam como concluídas, mas não como entrega completa. */
  partial: number;
  total: number;
  finished: boolean;
  steps: {
    step: string;
    taskId: string;
    agent: string;
    status: Task['status'];
    partial: boolean;
    title: string;
  }[];
} {
  const tasks = queue.listByRun(runId);
  const steps = tasks.map((t) => ({
    step: String(t.inputs.step ?? ''),
    taskId: t.id,
    agent: t.agent,
    status: t.status,
    partial: isPartial(t),
    title: t.title,
  }));
  const terminal = ['succeeded', 'failed', 'cancelled', 'blocked'];
  return {
    runId,
    workflow: tasks[0] ? String(tasks[0].inputs.workflow ?? '') : null,
    done: tasks.filter((t) => t.status === 'succeeded').length,
    partial: tasks.filter(isPartial).length,
    total: tasks.length,
    finished: tasks.length > 0 && tasks.every((t) => terminal.includes(t.status)),
    steps,
  };
}
