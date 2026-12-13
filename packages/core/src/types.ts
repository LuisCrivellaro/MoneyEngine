export const TASK_STATUSES = [
  'awaiting_approval', // precisa de aprovação humana antes de qualquer execução
  'pending', // aguardando dependências
  'ready', // pode ser executada
  'running', // em execução (com lease)
  'succeeded',
  'failed', // tentativas esgotadas
  'cancelled',
  'blocked', // dependência falhou/foi cancelada ou aprovação rejeitada
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TERMINAL_STATUSES: readonly TaskStatus[] = ['succeeded', 'failed', 'cancelled', 'blocked'];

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
}
