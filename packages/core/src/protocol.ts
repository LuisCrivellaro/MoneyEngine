import { isRecord, str, strArray, ValidationError } from '../../shared/src/index.ts';
import type { NewTaskInput, Task, TaskEvent } from './types.ts';

/**
 * Protocolo de comunicação entre agentes (docs/agent-protocol.md).
 * A fila é o canal oficial: delegação = tarefa filha; atualização = mensagem no histórico da tarefa;
 * entrega = resultado padronizado na conclusão.
 */

export const MESSAGE_STATUSES = ['in_progress', 'blocked', 'needs_approval', 'done', 'partial'] as const;
export const RESULT_STATUSES = ['done', 'partial'] as const;

export interface AgentMessage {
  taskId: string;
  from: string;
  to: string;
  productId: string | null;
  objective: string;
  context: string;
  evidence: string[];
  files: string[];
  constraints: string[];
  expectedResult: string;
  acceptanceCriteria: string[];
  status: (typeof MESSAGE_STATUSES)[number];
  blockers: string[];
  nextAction: string;
}

export interface DelegationInput {
  from: string;
  to: string;
  parentId: string;
  type: string;
  title: string;
  objective: string;
  acceptanceCriteria: string[];
  context?: string;
  evidence?: string[];
  files?: string[];
  constraints?: string[];
  expectedResult?: string;
  dependsOn?: string[];
  productId?: string | null;
  sensitiveActions?: string[];
  priority?: NewTaskInput['priority'];
}

/** Converte uma delegação no formato do protocolo em entrada da fila (o criador é o agente de origem). */
export function delegationToTask(d: DelegationInput): NewTaskInput {
  const criteria = strArray(d.acceptanceCriteria, 'criteria', { min: 1 });
  return {
    agent: str(d.to, 'to'),
    type: str(d.type, 'type'),
    title: str(d.title, 'title', { min: 3, max: 200 }),
    productId: d.productId ?? null,
    priority: d.priority ?? 'normal',
    parentId: str(d.parentId, 'parent'),
    dependsOn: d.dependsOn ?? [],
    sensitiveActions: d.sensitiveActions ?? [],
    expectedResult: d.expectedResult ?? '',
    acceptanceCriteria: criteria,
    inputs: {
      objective: str(d.objective, 'objective', { min: 10 }),
      context: d.context ?? '',
      evidence: d.evidence ?? [],
      files: d.files ?? [],
      constraints: d.constraints ?? [],
      delegatedBy: d.from,
    },
  };
}

export interface TaskResult {
  summary: string;
  status: (typeof RESULT_STATUSES)[number];
  outputs: string[];
  evidence: string[];
  hypotheses: string[];
  nextAction: string;
  blockers: string[];
  [k: string]: unknown;
}

/** Valida o resultado entregue por um agente. Sem resumo e status, a conclusão é recusada. */
export function parseTaskResult(raw: unknown): TaskResult {
  if (!isRecord(raw)) throw new ValidationError('resultado: objeto JSON');
  const status = str(raw.status, 'resultado.status');
  if (!(RESULT_STATUSES as readonly string[]).includes(status))
    throw new ValidationError(`resultado.status: ${RESULT_STATUSES.join(' ou ')}`);
  return {
    ...raw,
    summary: str(raw.summary, 'resultado.summary', { min: 10, max: 4000 }),
    status: status as TaskResult['status'],
    outputs: strArray(raw.outputs ?? [], 'resultado.outputs'),
    evidence: strArray(raw.evidence ?? [], 'resultado.evidence'),
    hypotheses: strArray(raw.hypotheses ?? [], 'resultado.hypotheses'),
    nextAction: typeof raw.nextAction === 'string' ? raw.nextAction : '',
    blockers: strArray(raw.blockers ?? [], 'resultado.blockers'),
  };
}

/** Mensagem que o executor (OpenBot ou Claude Code) entrega ao agente para uma tarefa reservada. */
export function renderTaskMessage(task: Task, workerId: string): string {
  const i = task.inputs;
  const list = (v: unknown) =>
    Array.isArray(v) && v.length ? v.map((x) => `  - ${String(x)}`).join('\n') : '  - (nenhum)';
  return `MoneyEngine task
taskId: ${task.id}
worker: ${workerId}
agente: ${task.agent}
tipo: ${task.type}
produto: ${task.productId ?? '(nenhum)'}
prioridade: ${task.priority}
tentativa: ${task.attempts}/${task.maxAttempts}
tarefa-mãe: ${task.parentId ?? '(nenhuma)'}

Título: ${task.title}
Objetivo: ${typeof i.objective === 'string' && i.objective ? i.objective : task.title}
Contexto: ${typeof i.context === 'string' && i.context ? i.context : '(ver tarefa-mãe e cofre)'}
Parâmetros: ${JSON.stringify(Object.fromEntries(Object.entries(i).filter(([k]) => !['objective', 'context', 'evidence', 'files', 'constraints'].includes(k))))}
Evidências recebidas:
${list(i.evidence)}
Arquivos:
${list(i.files)}
Restrições:
${list(i.constraints)}
Resultado esperado: ${task.expectedResult || '(ver critérios)'}
Critérios de aceitação:
${list(task.acceptanceCriteria)}
Ações sensíveis aprovadas nesta tarefa: ${task.sensitiveActions.length && task.approval === 'approved' ? task.sensitiveActions.join(', ') : 'nenhuma'}
${task.lastError ? `Erro da tentativa anterior: ${task.lastError}\n` : ''}
Siga a skill moneyengine-tasks. Ao terminar, registre o resultado UMA vez:
  npm run me -- tasks complete ${task.id} --worker ${workerId} --result '<json do protocolo>'
Se não for possível concluir:
  npm run me -- tasks fail ${task.id} --worker ${workerId} --error "motivo" [--no-retry]
Não aprove nada, não gaste, não publique e não contate ninguém.`;
}

/** Visão padronizada de uma tarefa (docs/agent-protocol.md): os campos do protocolo da Etapa 05. */
export interface TaskEnvelope {
  id: string;
  requester: string;
  owner: string;
  product: string | null;
  objective: string;
  priority: Task['priority'];
  context: string;
  files: string[];
  dependencies: string[];
  expectedResult: string;
  acceptanceCriteria: string[];
  status: Task['status'];
  statusLabel: string;
  history: { at: string; kind: string; actor: string; message: string }[];
  estimatedCostCents: number;
  /** Custo de IA informado pelos executores (USD); null se nenhuma execução informou custo. */
  actualCostUsd: number | null;
  runs: number;
  approval: { required: boolean; state: Task['approval']; reason: string | null };
  reviewer: string | null;
  blockers: string[];
  nextAction: string;
}

/**
 * Monta o envelope a partir da tarefa e do histórico. Bloqueios e próxima ação vêm da última mensagem
 * ou do resultado entregue; o custo realizado soma os eventos de uso (nunca inventa zero).
 */
export function taskEnvelope(
  task: Task,
  events: TaskEvent[],
  labels: Record<string, string>,
  depStatus: (id: string) => string,
): TaskEnvelope {
  const i = task.inputs;
  const usage = events.filter((e) => e.kind === 'usage');
  const costs = usage.map((e) => (e.data as { costUsd?: number | null } | null)?.costUsd);
  const known = costs.filter((c): c is number => typeof c === 'number');
  const lastMsg = [...events].reverse().find((e) => e.kind === 'message')?.data as
    | { nextAction?: string; blockers?: string[] }
    | undefined;
  const result = task.result as { nextAction?: string; blockers?: string[] } | null;
  const blockers = [...(lastMsg?.blockers ?? []), ...(result?.blockers ?? [])];
  for (const d of task.dependsOn) {
    const st = depStatus(d);
    if (st !== 'succeeded') blockers.push(`dependência ${d}: ${labels[st] ?? st}`);
  }
  if (task.status === 'awaiting_approval') blockers.push(`aprovação do Luis: ${task.approvalReason ?? ''}`);
  if (task.status === 'in_review') blockers.push(`revisão de ${task.reviewer}`);
  if (task.lastError && ['ready', 'failed', 'blocked'].includes(task.status))
    blockers.push(`último erro: ${task.lastError}`);
  const defaultNext: Record<string, string> = {
    ready: `${task.agent} executa a tarefa`,
    pending: 'aguardar as dependências',
    running: `${task.agent} está executando`,
    awaiting_approval: 'Luis aprova ou rejeita (me approvals)',
    in_review: `${task.reviewer} revisa o resultado (me tasks review)`,
    paused: 'retomar quando fizer sentido (me tasks resume)',
    failed: 'Luis decide: reenfileirar ou cancelar',
    blocked: 'resolver a dependência ou a aprovação recusada',
    cancelled: 'nenhuma',
    succeeded: 'nenhuma',
  };
  return {
    id: task.id,
    requester: task.createdBy,
    owner: task.agent,
    product: task.productId,
    objective: typeof i.objective === 'string' && i.objective ? i.objective : task.title,
    priority: task.priority,
    context: typeof i.context === 'string' ? i.context : '',
    files: Array.isArray(i.files) ? i.files.map(String) : [],
    dependencies: task.dependsOn,
    expectedResult: task.expectedResult,
    acceptanceCriteria: task.acceptanceCriteria,
    status: task.status,
    statusLabel: labels[task.status] ?? task.status,
    history: events.map((e) => ({ at: e.at, kind: e.kind, actor: e.actor, message: e.message })),
    estimatedCostCents: task.estimatedCostCents,
    actualCostUsd: known.length ? Math.round(known.reduce((a, b) => a + b, 0) * 10_000) / 10_000 : null,
    runs: usage.length,
    approval: {
      required: task.approval !== 'not_required',
      state: task.approval,
      reason: task.approvalReason,
    },
    reviewer: task.reviewer,
    blockers,
    nextAction:
      (task.status === 'succeeded' && result?.nextAction) ||
      lastMsg?.nextAction ||
      defaultNext[task.status] ||
      '',
  };
}
