export const TASK_STATUSES = [
  'awaiting_approval', // precisa de aprovação humana antes de qualquer execução
  'pending', // aguardando dependências
  'ready', // pode ser executada
  'running', // em execução (com lease)
  'succeeded',
  'failed', // tentativas esgotadas
  'cancelled',
  'blocked', // dependência falhou/foi cancelada ou aprovação rejeitada
  'in_review', // resultado entregue, aguardando revisão de outro agente ou do Luis
  'paused', // pausada individualmente (não é reservada até ser retomada)
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TERMINAL_STATUSES: readonly TaskStatus[] = ['succeeded', 'failed', 'cancelled', 'blocked'];

/** Nomes em português dos estados (central de comando e relatórios). */
export const STATUS_LABELS: Record<TaskStatus, string> = {
  ready: 'Pendente',
  pending: 'Aguardando dependência',
  running: 'Em execução',
  awaiting_approval: 'Aguardando aprovação',
  in_review: 'Em revisão',
  succeeded: 'Concluída',
  failed: 'Falhou',
  paused: 'Pausada',
  cancelled: 'Cancelada',
  blocked: 'Bloqueada (dependência falhou ou aprovação recusada)',
};

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_RANK: Record<Priority, number> = { low: 0, normal: 1, high: 2, urgent: 3 };

export type ApprovalState = 'not_required' | 'pending' | 'approved' | 'rejected';

export interface Task {
  id: string;
  productId: string | null;
  agent: string;
  type: string;
  title: string;
  priority: Priority;
  status: TaskStatus;
  dependsOn: string[];
  inputs: Record<string, unknown>;
  expectedResult: string;
  acceptanceCriteria: string[];
  result: Record<string, unknown> | null;
  /** Ações sensíveis que a tarefa envolve (ex.: publish, spend_money). */
  sensitiveActions: string[];
  approval: ApprovalState;
  approvalReason: string | null;
  estimatedCostCents: number;
  currency: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  parentId: string | null;
  depth: number;
  createdBy: string;
  idempotencyKey: string | null;
  leaseOwner: string | null;
  leaseExpiresAt: string | null;
  runAfter: string | null;
  /** Quem revisa o resultado antes de a tarefa contar como concluída (null = sem revisão). */
  reviewer: string | null;
  /** Estado anterior de uma tarefa pausada (para retomar). */
  pausedFrom: TaskStatus | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskEvent {
  id: number;
  taskId: string;
  at: string;
  kind: string;
  actor: string;
  message: string;
  data: Record<string, unknown> | null;
}

export interface NewTaskInput {
  agent: string;
  type: string;
  title: string;
  productId?: string | null;
  priority?: Priority;
  dependsOn?: string[];
  inputs?: Record<string, unknown>;
  expectedResult?: string;
  acceptanceCriteria?: string[];
  sensitiveActions?: string[];
  requiresApproval?: boolean;
  estimatedCostCents?: number;
  currency?: string;
  maxAttempts?: number;
  parentId?: string | null;
  idempotencyKey?: string | null;
  /** Agente (ou "luis") que revisa o resultado; a tarefa passa por "Em revisão" antes de concluir. */
  reviewer?: string | null;
}
