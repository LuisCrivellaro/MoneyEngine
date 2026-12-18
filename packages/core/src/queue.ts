import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  ConflictError,
  int,
  LimitExceededError,
  type Logger,
  NotFoundError,
  newId,
  type OperationLimits,
  oneOf,
  PermissionDeniedError,
  redact,
  redactText,
  silentLogger,
  str,
  strArray,
  ValidationError,
} from '../../shared/src/index.ts';
import { type AgentRegistry, SENSITIVE_ACTIONS } from './agents.ts';
import {
  type NewTaskInput,
  PRIORITIES,
  PRIORITY_RANK,
  TASK_STATUSES,
  type Task,
  type TaskEvent,
  type TaskStatus,
  TERMINAL_STATUSES,
} from './types.ts';

const SCHEMA_VERSION = 2;
const HUMANS = new Set(['luis', 'system']);

const MIGRATIONS: Record<number, string> = {
  1: `
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY,
      product_id TEXT,
      agent TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      priority TEXT NOT NULL,
      priority_rank INTEGER NOT NULL,
      status TEXT NOT NULL,
      inputs TEXT NOT NULL,
      expected_result TEXT NOT NULL,
      acceptance_criteria TEXT NOT NULL,
      result TEXT,
      sensitive_actions TEXT NOT NULL,
      approval TEXT NOT NULL,
      approval_reason TEXT,
      estimated_cost_cents INTEGER NOT NULL,
      currency TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL,
      last_error TEXT,
      parent_id TEXT REFERENCES tasks(id),
      depth INTEGER NOT NULL,
      created_by TEXT NOT NULL,
      idempotency_key TEXT UNIQUE,
      lease_owner TEXT,
      lease_expires_at TEXT,
      run_after TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX idx_tasks_status ON tasks(status, priority_rank DESC, created_at);
    CREATE INDEX idx_tasks_agent ON tasks(agent, status);
    CREATE INDEX idx_tasks_parent ON tasks(parent_id);
    CREATE TABLE task_deps (
      task_id TEXT NOT NULL REFERENCES tasks(id),
      depends_on TEXT NOT NULL REFERENCES tasks(id),
      PRIMARY KEY (task_id, depends_on)
    );
    CREATE INDEX idx_deps_on ON task_deps(depends_on);
    CREATE TABLE task_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id TEXT NOT NULL,
      at TEXT NOT NULL,
      kind TEXT NOT NULL,
      actor TEXT NOT NULL,
      message TEXT NOT NULL,
      data TEXT
    );
    CREATE INDEX idx_events_task ON task_events(task_id, id);
    CREATE TABLE approvals (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id),
      reason TEXT NOT NULL,
      requested_at TEXT NOT NULL,
      decision TEXT,
      decided_by TEXT,
      decided_at TEXT,
      note TEXT
    );
    CREATE TABLE operation_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `,
  // Etapa 05: revisão por outro agente e pausa individual de tarefa.
  2: `
    ALTER TABLE tasks ADD COLUMN reviewer TEXT;
    ALTER TABLE tasks ADD COLUMN paused_from TEXT;
    CREATE INDEX idx_tasks_run ON tasks(json_extract(inputs, '$.runId'));
  `,
};

type Row = Record<string, unknown>;

export interface TaskQueueOptions {
  /** Caminho do arquivo SQLite ou ":memory:". */
  dbPath: string;
  agents: AgentRegistry;
  limits: OperationLimits;
  now?: () => Date;
  logger?: Logger;
}

export interface ApprovalRecord {
  id: string;
  taskId: string;
  reason: string;
  requestedAt: string;
  decision: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  note: string | null;
}

/**
 * Fila de tarefas persistente (SQLite embutido no Node, sem servidor).
 * Garante: dependências, aprovação humana, limites anti-loop, lease com recuperação após queda,
 * tentativas limitadas com espera crescente, cancelamento em cascata, pausa global e histórico.
 */
export class TaskQueue {
  readonly db: DatabaseSync;
  private readonly agents: AgentRegistry;
  private readonly limits: OperationLimits;
  private readonly now: () => Date;
  private readonly log: Logger;

  constructor(opts: TaskQueueOptions) {
    if (opts.dbPath !== ':memory:') fs.mkdirSync(path.dirname(opts.dbPath), { recursive: true });
    this.db = new DatabaseSync(opts.dbPath);
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    if (opts.dbPath !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL;');
    this.agents = opts.agents;
    this.limits = opts.limits;
    this.now = opts.now ?? (() => new Date());
    this.log = opts.logger ?? silentLogger;
    this.migrate();
  }

  close(): void {
    this.db.close();
  }

  private migrate(): void {
    const current = (this.db.prepare('PRAGMA user_version').get() as Row).user_version as number;
    for (let v = current + 1; v <= SCHEMA_VERSION; v++) {
      const sql = MIGRATIONS[v];
      if (!sql) throw new Error(`Migração ${v} ausente`);
      this.tx(() => {
        this.db.exec(sql);
        this.db.exec(`PRAGMA user_version = ${v}`);
      });
    }
  }

  private iso(offsetSeconds = 0): string {
    return new Date(this.now().getTime() + offsetSeconds * 1000).toISOString();
  }

  /** Transação com BEGIN IMMEDIATE: um escritor por vez, também entre processos. */
  private tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      this.db.exec('COMMIT');
      return out;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private event(
    taskId: string,
    kind: string,
    actor: string,
    message: string,
    data?: Record<string, unknown>,
  ): void {
    this.db
      .prepare('INSERT INTO task_events (task_id, at, kind, actor, message, data) VALUES (?, ?, ?, ?, ?, ?)')
      .run(taskId, this.iso(), kind, actor, redactText(message), data ? JSON.stringify(redact(data)) : null);
    this.log.info(`task.${kind}`, { taskId, actor, message });
  }

  // ---------------- operação ----------------

  private setState(key: string, value: unknown): void {
    this.db
      .prepare(
        'INSERT INTO operation_state (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
      )
      .run(key, JSON.stringify(value), this.iso());
  }

  private getState<T>(key: string): T | undefined {
    const r = this.db.prepare('SELECT value FROM operation_state WHERE key = ?').get(key) as Row | undefined;
    return r ? (JSON.parse(String(r.value)) as T) : undefined;
  }

  private assertHuman(by: string, action: string): void {
    if (!this.limits.approval.approvers.includes(by))
      throw new PermissionDeniedError(
        `Só aprovadores humanos (${this.limits.approval.approvers.join(', ')}) podem ${action}.`,
      );
  }

  pause(by: string, reason: string): void {
    if (!this.limits.approval.emergencyPausers.includes(by)) this.assertHuman(by, 'pausar a operação');
    str(reason, 'reason', { min: 5 });
    this.setState('paused', { paused: true, by, reason, at: this.iso() });
    this.log.warn('operation.paused', { by, reason });
  }

  resume(by: string): void {
    this.assertHuman(by, 'retomar a operação');
    this.setState('paused', { paused: false, by, at: this.iso() });
    this.log.warn('operation.resumed', { by });
  }

  pauseState(): { paused: boolean; by?: string; reason?: string; at?: string } {
    return this.getState('paused') ?? { paused: false };
  }

  isPaused(): boolean {
    return this.pauseState().paused === true;
  }

  // ---------------- criação ----------------

  /**
   * `opts.workflow`: só `planWorkflow` usa. Permite ao Orchestrator abrir as etapas de um workflow
   * oficial (roteiro fixo e idempotente por run) sem tarefa-mãe; qualquer outro agente continua
   * precisando de parentId e do limite de delegação.
   */
  submit(input: NewTaskInput, createdBy: string, opts: { workflow?: boolean } = {}): Task {
    const agentId = str(input.agent, 'agent');
    const agent = this.agents.get(agentId);
    const type = str(input.type, 'type', { pattern: /^[a-z]+\.[a-z_]+$/ });
    if (!agent.permissions.taskTypes.includes(type))
      throw new ValidationError(
        `O agente ${agentId} não executa tarefas "${type}" (${agent.permissions.taskTypes.join(', ')})`,
      );
    const title = str(input.title, 'title', { min: 3, max: 200 });
    const priority = oneOf(input.priority ?? 'normal', 'priority', PRIORITIES);
    const dependsOn = [...new Set(strArray(input.dependsOn, 'dependsOn', { optional: true }))];
    const sensitive = [...new Set(strArray(input.sensitiveActions, 'sensitiveActions', { optional: true }))];
    for (const s of sensitive)
      if (!(SENSITIVE_ACTIONS as readonly string[]).includes(s))
        throw new ValidationError(`Ação sensível desconhecida: ${s}`);
    const restricted = sensitive.filter((s) => this.limits.approval.restrictedActions.includes(s));
    if (restricted.length)
      throw new PermissionDeniedError(
        `Ação de nível 3 (acesso restrito): ${restricted.join(', ')}. Nenhum agente executa, nem com aprovação; o Luis faz manualmente fora do sistema.`,
      );
    const reviewer = input.reviewer ? str(input.reviewer, 'reviewer') : null;
    if (reviewer) {
      if (!HUMANS.has(reviewer) && !this.agents.has(reviewer))
        throw new ValidationError(`Revisor desconhecido: ${reviewer}`);
      if (reviewer === agentId) throw new ValidationError('Um agente não revisa a própria tarefa');
    }
    const cost = int(input.estimatedCostCents ?? 0, 'estimatedCostCents', { min: 0 }) as number;
    const maxAttempts = int(input.maxAttempts ?? this.limits.tasks.defaultMaxAttempts, 'maxAttempts', {
      min: 1,
      max: this.limits.tasks.maxAttemptsCap,
    }) as number;
    const idem = input.idempotencyKey ? str(input.idempotencyKey, 'idempotencyKey', { max: 200 }) : null;
    const inputs = input.inputs ?? {};
    if (typeof inputs !== 'object' || Array.isArray(inputs)) throw new ValidationError('inputs: objeto');
    if (JSON.stringify(inputs).length > 64_000)
      throw new ValidationError('inputs: máximo 64 KB (use referências a notas/arquivos)');

    // Quem cria: humano/sistema ou um agente delegando.
    const isAgent = !HUMANS.has(createdBy);
    if (isAgent) {
      const from = this.agents.get(createdBy);
      if (from.id !== agentId && !from.permissions.canDelegateTo.includes(agentId))
        throw new PermissionDeniedError(`${createdBy} não pode delegar para ${agentId}`);
    }

    return this.tx(() => {
      if (idem) {
        const existing = this.db.prepare('SELECT id FROM tasks WHERE idempotency_key = ?').get(idem) as
          | Row
          | undefined;
        if (existing) return this.get(String(existing.id));
      }
      let depth = 0;
      const parentId = input.parentId ?? null;
      if (parentId) {
        const parent = this.get(parentId);
        depth = parent.depth + 1;
        const children = (
          this.db.prepare('SELECT COUNT(*) n FROM tasks WHERE parent_id = ?').get(parentId) as Row
        ).n as number;
        if (children >= this.limits.tasks.maxChildrenPerTask)
          throw new LimitExceededError(
            `Tarefa ${parentId} já tem ${children} subtarefas (limite ${this.limits.tasks.maxChildrenPerTask})`,
          );
      } else if (isAgent && !(opts.workflow && createdBy === 'orchestrator')) {
        throw new ValidationError(
          'Tarefa criada por agente precisa de parentId (rastreabilidade e limite de delegação).',
        );
      }
      if (isAgent) {
        // Prevenção de duplicidade: mesma tarefa aberta (agente, tipo, título, produto) não é criada de novo.
        const dup = this.db
          .prepare(
            `SELECT id FROM tasks WHERE agent = ? AND type = ? AND lower(title) = lower(?) AND IFNULL(product_id, '') = ?
               AND status NOT IN ('succeeded', 'failed', 'cancelled', 'blocked')`,
          )
          .get(agentId, type, title, input.productId ?? '') as Row | undefined;
        if (dup)
          throw new ConflictError(
            `Tarefa duplicada: já existe ${String(dup.id)} aberta com o mesmo objetivo`,
          );
      }
      if (depth > this.limits.tasks.maxDelegationDepth)
        throw new LimitExceededError(
          `Profundidade de delegação ${depth} passa do limite ${this.limits.tasks.maxDelegationDepth}`,
        );
      const dayStart = new Date(this.now());
      dayStart.setUTCHours(0, 0, 0, 0);
      const today = (
        this.db
          .prepare('SELECT COUNT(*) n FROM tasks WHERE created_at >= ?')
          .get(dayStart.toISOString()) as Row
      ).n as number;
      if (today >= this.limits.tasks.maxTasksCreatedPerDay)
        throw new LimitExceededError(
          `Limite diário de ${this.limits.tasks.maxTasksCreatedPerDay} tarefas atingido`,
        );

      const depStatuses = dependsOn.map((d) => this.get(d).status);
      const reasons: string[] = [];
      if (input.requiresApproval) reasons.push('aprovação solicitada explicitamente');
      const needs = sensitive.filter(
        (s) =>
          this.limits.approval.sensitiveActions.includes(s) ||
          agent.permissions.humanApprovalRequiredFor.includes(s),
      );
      if (needs.length) reasons.push(`ações sensíveis: ${needs.join(', ')}`);
      if (cost > this.limits.approval.costApprovalThresholdCents)
        reasons.push(`custo estimado ${cost} centavos`);
      const approvalNeeded = reasons.length > 0;

      let status: TaskStatus;
      // A aprovação só é pedida ao Luis quando as dependências terminam: ele decide com o resultado na mão.
      if (depStatuses.some((s) => s === 'failed' || s === 'cancelled' || s === 'blocked')) status = 'blocked';
      else if (!depStatuses.every((s) => s === 'succeeded')) status = 'pending';
      else if (approvalNeeded) status = 'awaiting_approval';
      else status = 'ready';

      const id = newId('tsk');
      const at = this.iso();
      this.db
        .prepare(
          `INSERT INTO tasks (id, product_id, agent, type, title, priority, priority_rank, status, inputs, expected_result,
            acceptance_criteria, result, sensitive_actions, approval, approval_reason, estimated_cost_cents, currency,
            attempts, max_attempts, last_error, parent_id, depth, created_by, idempotency_key, lease_owner,
            lease_expires_at, run_after, created_at, updated_at, reviewer)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 0, ?, NULL, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?)`,
        )
        .run(
          id,
          input.productId ?? null,
          agentId,
          type,
          title,
          priority,
          PRIORITY_RANK[priority],
          status,
          JSON.stringify(inputs),
          input.expectedResult ?? '',
          JSON.stringify(input.acceptanceCriteria ?? []),
          JSON.stringify(sensitive),
          approvalNeeded ? 'pending' : 'not_required',
          approvalNeeded ? reasons.join('; ') : null,
          cost,
          input.currency ?? this.limits.finance.baseCurrency,
          maxAttempts,
          parentId,
          depth,
          createdBy,
          idem,
          at,
          at,
          reviewer,
        );
      for (const d of dependsOn)
        this.db.prepare('INSERT INTO task_deps (task_id, depends_on) VALUES (?, ?)').run(id, d);
      if (approvalNeeded)
        this.db
          .prepare('INSERT INTO approvals (id, task_id, reason, requested_at) VALUES (?, ?, ?, ?)')
          .run(newId('apr'), id, reasons.join('; '), at);
      this.event(id, 'created', createdBy, `Tarefa criada (${status})`, {
        agent: agentId,
        type,
        dependsOn,
        reasons,
      });
      return this.get(id);
    });
  }

  // ---------------- comunicação e custo ----------------

  /** Mensagem do protocolo no histórico da tarefa (atualização de status, bloqueio, handoff). */
  postMessage(
    taskId: string,
    msg: {
      from: string;
      to: string;
      status: string;
      nextAction: string;
      blockers?: string[];
      evidence?: string[];
      text?: string;
    },
  ): TaskEvent {
    const t = this.get(taskId);
    const from = str(msg.from, 'from');
    const to = str(msg.to, 'to');
    for (const who of [from, to])
      if (!HUMANS.has(who) && !this.agents.has(who))
        throw new ValidationError(`Participante desconhecido: ${who}`);
    if (!HUMANS.has(from) && from !== t.agent && t.createdBy !== from)
      throw new PermissionDeniedError(`${from} não participa da tarefa ${taskId}`);
    const status = str(msg.status, 'status');
    if (!['in_progress', 'blocked', 'needs_approval', 'done', 'partial'].includes(status))
      throw new ValidationError(`status de mensagem inválido: ${status}`);
    const data = {
      from,
      to,
      status,
      nextAction: str(msg.nextAction, 'next', { min: 3 }),
      blockers: msg.blockers ?? [],
      evidence: msg.evidence ?? [],
      text: msg.text ?? '',
    };
    this.tx(() =>
      this.event(taskId, 'message', from, `${from} → ${to} [${status}] ${data.nextAction}`, data),
    );
    return this.events(taskId).at(-1) as TaskEvent;
  }

  /** Registra o consumo de uma execução (custo de IA informado pelo executor, turnos, duração). */
  recordUsage(
    taskId: string,
    u: {
      executor: string;
      costUsd: number | null;
      turns: number | null;
      durationMs: number;
      outcome: string;
    },
  ): void {
    this.get(taskId);
    this.tx(() =>
      this.event(
        taskId,
        'usage',
        u.executor,
        `Execução ${u.outcome} via ${u.executor}: ${u.costUsd === null ? 'custo não informado' : `US$ ${u.costUsd.toFixed(4)}`}, ${u.turns ?? '?'} turno(s), ${Math.round(u.durationMs / 1000)}s`,
        { ...u },
      ),
    );
  }

  /** Consumo agregado por agente desde `since` (ISO). */
  usageSummary(
    since: string,
  ): { agent: string; runs: number; costUsd: number; turns: number; unknownCost: number }[] {
    const rows = this.db
      .prepare(
        `SELECT t.agent agent, e.data data FROM task_events e JOIN tasks t ON t.id = e.task_id
         WHERE e.kind = 'usage' AND e.at >= ? ORDER BY e.id`,
      )
      .all(since) as Row[];
    const by = new Map<
      string,
      { agent: string; runs: number; costUsd: number; turns: number; unknownCost: number }
    >();
    for (const r of rows) {
      const d = JSON.parse(String(r.data)) as { costUsd: number | null; turns: number | null };
      const cur = by.get(String(r.agent)) ?? {
        agent: String(r.agent),
        runs: 0,
        costUsd: 0,
        turns: 0,
        unknownCost: 0,
      };
      cur.runs++;
      if (typeof d.costUsd === 'number') cur.costUsd += d.costUsd;
      else cur.unknownCost++;
      cur.turns += d.turns ?? 0;
      by.set(cur.agent, cur);
    }
    return [...by.values()];
  }

  /** Início do dia (UTC) no relógio da fila, para limites diários. */
  dayStartIso(): string {
    const d = new Date(this.now());
    d.setUTCHours(0, 0, 0, 0);
    return d.toISOString();
  }

  // ---------------- leitura ----------------

  private toTask(r: Row): Task {
    const deps = this.db
      .prepare('SELECT depends_on FROM task_deps WHERE task_id = ? ORDER BY depends_on')
      .all(String(r.id)) as Row[];
    return {
      id: String(r.id),
      productId: (r.product_id as string | null) ?? null,
      agent: String(r.agent),
      type: String(r.type),
      title: String(r.title),
      priority: r.priority as Task['priority'],
      status: r.status as TaskStatus,
      dependsOn: deps.map((d) => String(d.depends_on)),
      inputs: JSON.parse(String(r.inputs)),
      expectedResult: String(r.expected_result),
      acceptanceCriteria: JSON.parse(String(r.acceptance_criteria)),
      result: r.result ? JSON.parse(String(r.result)) : null,
      sensitiveActions: JSON.parse(String(r.sensitive_actions)),
      approval: r.approval as Task['approval'],
      approvalReason: (r.approval_reason as string | null) ?? null,
      estimatedCostCents: Number(r.estimated_cost_cents),
      currency: String(r.currency),
      attempts: Number(r.attempts),
      maxAttempts: Number(r.max_attempts),
      lastError: (r.last_error as string | null) ?? null,
      parentId: (r.parent_id as string | null) ?? null,
      depth: Number(r.depth),
      createdBy: String(r.created_by),
      idempotencyKey: (r.idempotency_key as string | null) ?? null,
      leaseOwner: (r.lease_owner as string | null) ?? null,
      leaseExpiresAt: (r.lease_expires_at as string | null) ?? null,
      runAfter: (r.run_after as string | null) ?? null,
      reviewer: (r.reviewer as string | null) ?? null,
      pausedFrom: (r.paused_from as TaskStatus | null) ?? null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  get(id: string): Task {
    const r = this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Row | undefined;
    if (!r) throw new NotFoundError(`Tarefa não encontrada: ${id}`);
    return this.toTask(r);
  }

  list(filter: { status?: TaskStatus; agent?: string; productId?: string; limit?: number } = {}): Task[] {
    const where: string[] = [];
    const args: string[] = [];
    if (filter.status) {
      where.push('status = ?');
      args.push(filter.status);
    }
    if (filter.agent) {
      where.push('agent = ?');
      args.push(filter.agent);
    }
    if (filter.productId) {
      where.push('product_id = ?');
      args.push(filter.productId);
    }
    const sql = `SELECT * FROM tasks ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ${Math.min(filter.limit ?? 50, 500)}`;
    return (this.db.prepare(sql).all(...args) as Row[]).map((r) => this.toTask(r));
  }

  /** Tarefas de uma execução de workflow, na ordem de criação. */
  listByRun(runId: string): Task[] {
    return (
      this.db
        .prepare("SELECT * FROM tasks WHERE json_extract(inputs, '$.runId') = ? ORDER BY created_at, rowid")
        .all(runId) as Row[]
    ).map((r) => this.toTask(r));
  }

  /** Eventos recentes de todas as tarefas (logs da central de comando). */
  recentEvents(limit = 30, since?: string): TaskEvent[] {
    const rows = (
      since
        ? this.db
            .prepare('SELECT * FROM task_events WHERE at >= ? ORDER BY id DESC LIMIT ?')
            .all(since, limit)
        : this.db.prepare('SELECT * FROM task_events ORDER BY id DESC LIMIT ?').all(limit)
    ) as Row[];
    return rows.reverse().map((r) => ({
      id: Number(r.id),
      taskId: String(r.task_id),
      at: String(r.at),
      kind: String(r.kind),
      actor: String(r.actor),
      message: String(r.message),
      data: r.data ? JSON.parse(String(r.data)) : null,
    }));
  }

  events(taskId: string): TaskEvent[] {
    return (
      this.db.prepare('SELECT * FROM task_events WHERE task_id = ? ORDER BY id').all(taskId) as Row[]
    ).map((r) => ({
      id: Number(r.id),
      taskId: String(r.task_id),
      at: String(r.at),
      kind: String(r.kind),
      actor: String(r.actor),
      message: String(r.message),
      data: r.data ? JSON.parse(String(r.data)) : null,
    }));
  }

  stats(): Record<TaskStatus, number> {
    const out = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0])) as Record<TaskStatus, number>;
    for (const r of this.db.prepare('SELECT status, COUNT(*) n FROM tasks GROUP BY status').all() as Row[])
      out[r.status as TaskStatus] = Number(r.n);
    return out;
  }

  approvals(filter: { pendingOnly?: boolean } = {}): ApprovalRecord[] {
    // Pendentes = decisões que o Luis pode tomar agora (dependências concluídas).
    const sql = filter.pendingOnly
      ? "SELECT a.* FROM approvals a JOIN tasks t ON t.id = a.task_id WHERE a.decision IS NULL AND t.status = 'awaiting_approval' ORDER BY a.requested_at"
      : 'SELECT * FROM approvals ORDER BY requested_at';
    return (this.db.prepare(sql).all() as Row[]).map((r) => ({
      id: String(r.id),
      taskId: String(r.task_id),
      reason: String(r.reason),
      requestedAt: String(r.requested_at),
      decision: (r.decision as string | null) ?? null,
      decidedBy: (r.decided_by as string | null) ?? null,
      decidedAt: (r.decided_at as string | null) ?? null,
      note: (r.note as string | null) ?? null,
    }));
  }

  // ---------------- aprovação humana ----------------

  approve(taskId: string, by: string, note = ''): Task {
    this.assertHuman(by, 'aprovar tarefas');
    return this.tx(() => {
      const t = this.get(taskId);
      if (t.status !== 'awaiting_approval')
        throw new ConflictError(`Tarefa ${taskId} não aguarda aprovação (${t.status})`);
      this.db
        .prepare(
          "UPDATE approvals SET decision = 'approved', decided_by = ?, decided_at = ?, note = ? WHERE task_id = ? AND decision IS NULL",
        )
        .run(by, this.iso(), note, taskId);
      const next = this.statusFromDeps(t.dependsOn);
      this.db
        .prepare("UPDATE tasks SET approval = 'approved', status = ?, updated_at = ? WHERE id = ?")
        .run(next, this.iso(), taskId);
      this.event(taskId, 'approved', by, `Aprovada${note ? `: ${note}` : ''}`);
      if (next === 'blocked') this.cascadeBlocked(taskId, by);
      return this.get(taskId);
    });
  }

  reject(taskId: string, by: string, note = ''): Task {
    this.assertHuman(by, 'rejeitar tarefas');
    return this.tx(() => {
      const t = this.get(taskId);
      if (t.status !== 'awaiting_approval')
        throw new ConflictError(`Tarefa ${taskId} não aguarda aprovação (${t.status})`);
      this.db
        .prepare(
          "UPDATE approvals SET decision = 'rejected', decided_by = ?, decided_at = ?, note = ? WHERE task_id = ? AND decision IS NULL",
        )
        .run(by, this.iso(), note, taskId);
      this.db
        .prepare("UPDATE tasks SET approval = 'rejected', status = 'blocked', updated_at = ? WHERE id = ?")
        .run(this.iso(), taskId);
      this.event(taskId, 'rejected', by, `Rejeitada${note ? `: ${note}` : ''}`);
      this.cascadeBlocked(taskId, by);
      return this.get(taskId);
    });
  }

  // ---------------- execução ----------------

  private statusFromDeps(deps: string[]): TaskStatus {
    const st = deps.map((d) => this.get(d).status);
    if (st.some((s) => s === 'failed' || s === 'cancelled' || s === 'blocked')) return 'blocked';
    return st.every((s) => s === 'succeeded') ? 'ready' : 'pending';
  }

  private dependents(taskId: string): string[] {
    return (this.db.prepare('SELECT task_id FROM task_deps WHERE depends_on = ?').all(taskId) as Row[]).map(
      (r) => String(r.task_id),
    );
  }

  private promoteDependents(taskId: string): void {
    for (const id of this.dependents(taskId)) {
      const t = this.get(id);
      if (t.status !== 'pending') continue;
      const next = this.statusFromDeps(t.dependsOn);
      if (next !== 'pending') {
        const status: TaskStatus = next === 'ready' && t.approval === 'pending' ? 'awaiting_approval' : next;
        this.db
          .prepare('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?')
          .run(status, this.iso(), id);
        this.event(
          id,
          status === 'ready'
            ? 'unblocked'
            : status === 'awaiting_approval'
              ? 'approval_requested'
              : 'blocked',
          'system',
          `Dependências resolvidas: ${status}`,
        );
        if (status === 'blocked') this.cascadeBlocked(id, 'system');
      }
    }
  }

  private cascadeBlocked(taskId: string, actor: string): void {
    for (const id of this.dependents(taskId)) {
      const t = this.get(id);
      if (TERMINAL_STATUSES.includes(t.status) || t.status === 'running') continue;
      this.db.prepare("UPDATE tasks SET status = 'blocked', updated_at = ? WHERE id = ?").run(this.iso(), id);
      this.event(id, 'blocked', actor, `Bloqueada: dependência ${taskId} não terminou com sucesso`);
      this.cascadeBlocked(id, actor);
    }
  }

  /**
   * Desfaz o bloqueio em cascata quando a dependência volta para a fila (requeue). Só mexe em
   * tarefas bloqueadas por dependência; bloqueio por aprovação recusada continua.
   */
  private cascadeUnblocked(taskId: string, actor: string): void {
    for (const id of this.dependents(taskId)) {
      const t = this.get(id);
      if (t.status !== 'blocked') continue;
      const last = this.db
        .prepare('SELECT kind, message FROM task_events WHERE task_id = ? ORDER BY id DESC LIMIT 1')
        .get(id) as Row | undefined;
      if (last?.kind !== 'blocked' || !String(last.message).startsWith('Bloqueada: dependência')) continue;
      const next = this.statusFromDeps(t.dependsOn);
      if (next === 'blocked') continue;
      this.db.prepare('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?').run(next, this.iso(), id);
      this.event(id, 'unblocked', actor, `Desbloqueada: dependência ${taskId} voltou para a fila`);
      this.cascadeUnblocked(id, actor);
    }
  }

  /**
   * Reserva tarefas prontas para um worker. Respeita pausa, concorrência global e por agente.
   * `agents`: só tarefas de agentes que este worker sabe executar (nada é "simulado").
   */
  claim(workerId: string, opts: { agents: string[]; limit?: number; runId?: string }): Task[] {
    if (!opts.agents.length) return [];
    return this.tx(() => {
      if (this.isPaused()) return [];
      const running = (
        this.db
          .prepare("SELECT agent, COUNT(*) n FROM tasks WHERE status = 'running' GROUP BY agent")
          .all() as Row[]
      ).reduce((m, r) => m.set(String(r.agent), Number(r.n)), new Map<string, number>());
      let total = [...running.values()].reduce((a, b) => a + b, 0);
      const marks = opts.agents.map(() => '?').join(',');
      const candidates = this.db
        .prepare(
          `SELECT * FROM tasks WHERE status = 'ready' AND agent IN (${marks}) AND (run_after IS NULL OR run_after <= ?)${opts.runId ? " AND json_extract(inputs, '$.runId') = ?" : ''}
           ORDER BY priority_rank DESC, created_at ASC LIMIT 100`,
        )
        .all(...opts.agents, this.iso(), ...(opts.runId ? [opts.runId] : [])) as Row[];
      const claimed: Task[] = [];
      for (const r of candidates) {
        if (claimed.length >= (opts.limit ?? 1) || total >= this.limits.tasks.maxGlobalConcurrency) break;
        const agent = String(r.agent);
        const cur = running.get(agent) ?? 0;
        if (cur >= this.agents.get(agent).permissions.maxConcurrentTasks) continue;
        const lease = this.iso(this.limits.tasks.leaseSeconds);
        this.db
          .prepare(
            "UPDATE tasks SET status = 'running', lease_owner = ?, lease_expires_at = ?, attempts = attempts + 1, updated_at = ? WHERE id = ? AND status = 'ready'",
          )
          .run(workerId, lease, this.iso(), String(r.id));
        running.set(agent, cur + 1);
        total++;
        this.event(
          String(r.id),
          'started',
          workerId,
          `Execução iniciada (tentativa ${Number(r.attempts) + 1}/${Number(r.max_attempts)})`,
        );
        claimed.push(this.get(String(r.id)));
      }
      return claimed;
    });
  }

  private assertLease(t: Task, workerId: string): void {
    if (t.status !== 'running' || t.leaseOwner !== workerId)
      throw new ConflictError(
        `Tarefa ${t.id} não está em execução por ${workerId} (status ${t.status}, dono ${t.leaseOwner})`,
      );
  }

  complete(taskId: string, workerId: string, result: Record<string, unknown>): Task {
    return this.tx(() => {
      const t = this.get(taskId);
      this.assertLease(t, workerId);
      if (t.reviewer) {
        // Resultado entregue, mas só conta como concluído depois da revisão.
        this.db
          .prepare(
            "UPDATE tasks SET status = 'in_review', result = ?, lease_owner = NULL, lease_expires_at = NULL, last_error = NULL, updated_at = ? WHERE id = ?",
          )
          .run(JSON.stringify(redact(result)), this.iso(), taskId);
        this.event(taskId, 'review_requested', workerId, `Resultado entregue; revisão de ${t.reviewer}`);
        return this.get(taskId);
      }
      this.db
        .prepare(
          "UPDATE tasks SET status = 'succeeded', result = ?, lease_owner = NULL, lease_expires_at = NULL, last_error = NULL, updated_at = ? WHERE id = ?",
        )
        .run(JSON.stringify(redact(result)), this.iso(), taskId);
      this.event(
        taskId,
        'succeeded',
        workerId,
        result.status === 'partial' ? 'Concluída com entrega parcial (ver resultado)' : 'Concluída',
      );
      this.promoteDependents(taskId);
      return this.get(taskId);
    });
  }

  /** Registra falha: volta para a fila com espera crescente ou falha de vez quando as tentativas acabam. */
  fail(taskId: string, workerId: string | null, error: string, opts: { retryable?: boolean } = {}): Task {
    return this.tx(() => {
      const t = this.get(taskId);
      if (workerId !== null) this.assertLease(t, workerId);
      const msg = redactText(error).slice(0, 2000);
      const retry = opts.retryable !== false && t.attempts < t.maxAttempts;
      if (retry) {
        const steps = this.limits.tasks.retryBackoffSeconds;
        const wait = steps[Math.min(t.attempts - 1, steps.length - 1)] ?? 60;
        this.db
          .prepare(
            "UPDATE tasks SET status = 'ready', last_error = ?, lease_owner = NULL, lease_expires_at = NULL, run_after = ?, updated_at = ? WHERE id = ?",
          )
          .run(msg, this.iso(wait), this.iso(), taskId);
        this.event(
          taskId,
          'retry_scheduled',
          workerId ?? 'system',
          `Falhou (tentativa ${t.attempts}/${t.maxAttempts}); nova tentativa em ${wait}s: ${msg}`,
        );
      } else {
        this.db
          .prepare(
            "UPDATE tasks SET status = 'failed', last_error = ?, lease_owner = NULL, lease_expires_at = NULL, updated_at = ? WHERE id = ?",
          )
          .run(msg, this.iso(), taskId);
        this.event(
          taskId,
          'failed',
          workerId ?? 'system',
          `Falhou de vez após ${t.attempts} tentativa(s): ${msg}`,
        );
        this.cascadeBlocked(taskId, workerId ?? 'system');
      }
      return this.get(taskId);
    });
  }

  /**
   * Revisão do resultado de uma tarefa "Em revisão". Aceita: conclui e libera as dependentes.
   * Recusa: volta para a fila com o motivo (conta tentativa) ou falha de vez se as tentativas acabaram.
   * Revisa: o revisor designado, quem criou a tarefa ou o Luis. O executor nunca revisa a si mesmo.
   */
  review(taskId: string, by: string, decision: 'accept' | 'reject', note: string): Task {
    const why = str(note, 'note', { min: 5, max: 2000 });
    return this.tx(() => {
      const t = this.get(taskId);
      if (t.status !== 'in_review')
        throw new ConflictError(`Tarefa ${taskId} não está em revisão (${t.status})`);
      if (by === t.agent) throw new PermissionDeniedError('Um agente não revisa a própria tarefa');
      const human = this.limits.approval.approvers.includes(by);
      if (!human && by !== t.reviewer && by !== t.createdBy)
        throw new PermissionDeniedError(`${by} não revisa a tarefa ${taskId} (revisor: ${t.reviewer})`);
      if (decision === 'accept') {
        this.db
          .prepare("UPDATE tasks SET status = 'succeeded', updated_at = ? WHERE id = ?")
          .run(this.iso(), taskId);
        this.event(taskId, 'review_accepted', by, `Revisão aprovada: ${why}`);
        this.event(taskId, 'succeeded', by, 'Concluída após revisão');
        this.promoteDependents(taskId);
      } else if (t.attempts < t.maxAttempts) {
        this.db
          .prepare(
            "UPDATE tasks SET status = 'ready', last_error = ?, run_after = NULL, updated_at = ? WHERE id = ?",
          )
          .run(`Revisão recusada por ${by}: ${redactText(why)}`, this.iso(), taskId);
        this.event(taskId, 'review_rejected', by, `Revisão recusada; volta para a fila: ${why}`);
      } else {
        this.db
          .prepare("UPDATE tasks SET status = 'failed', last_error = ?, updated_at = ? WHERE id = ?")
          .run(`Revisão recusada por ${by}: ${redactText(why)}`, this.iso(), taskId);
        this.event(taskId, 'failed', by, `Revisão recusada e tentativas esgotadas: ${why}`);
        this.cascadeBlocked(taskId, by);
      }
      return this.get(taskId);
    });
  }

  /** Pausa uma tarefa que ainda não começou (Luis, Orchestrator, Auditor ou quem a criou). */
  pauseTask(taskId: string, by: string, reason: string): Task {
    const why = str(reason, 'reason', { min: 5 });
    return this.tx(() => {
      const t = this.get(taskId);
      const allowed =
        this.limits.approval.approvers.includes(by) ||
        this.limits.approval.emergencyPausers.includes(by) ||
        by === t.createdBy;
      if (!allowed) throw new PermissionDeniedError(`${by} não pode pausar a tarefa ${taskId}`);
      if (!['ready', 'pending', 'awaiting_approval'].includes(t.status))
        throw new ConflictError(
          `Só tarefas pendentes, aguardando dependência ou aprovação podem ser pausadas (${t.status})`,
        );
      this.db
        .prepare("UPDATE tasks SET status = 'paused', paused_from = ?, updated_at = ? WHERE id = ?")
        .run(t.status, this.iso(), taskId);
      this.event(taskId, 'paused', by, `Pausada: ${why}`);
      return this.get(taskId);
    });
  }

  /** Retoma uma tarefa pausada, recalculando o estado pelas dependências e pela aprovação. */
  resumeTask(taskId: string, by: string): Task {
    return this.tx(() => {
      const t = this.get(taskId);
      if (t.status !== 'paused') throw new ConflictError(`Tarefa ${taskId} não está pausada (${t.status})`);
      const allowed =
        this.limits.approval.approvers.includes(by) || by === 'orchestrator' || by === t.createdBy;
      if (!allowed) throw new PermissionDeniedError(`${by} não pode retomar a tarefa ${taskId}`);
      let next = this.statusFromDeps(t.dependsOn);
      if (next === 'ready' && t.approval === 'pending') next = 'awaiting_approval';
      this.db
        .prepare('UPDATE tasks SET status = ?, paused_from = NULL, updated_at = ? WHERE id = ?')
        .run(next, this.iso(), taskId);
      this.event(taskId, 'resumed', by, `Retomada (${next})`);
      if (next === 'blocked') this.cascadeBlocked(taskId, by);
      return this.get(taskId);
    });
  }

  /**
   * Devolve uma tarefa reservada à fila sem contar tentativa (ex.: limite de uso do provedor de IA).
   * Ela volta a ficar pronta depois de `delaySeconds`.
   */
  release(taskId: string, workerId: string, reason: string, delaySeconds: number): Task {
    return this.tx(() => {
      const t = this.get(taskId);
      this.assertLease(t, workerId);
      const msg = redactText(reason).slice(0, 500);
      this.db
        .prepare(
          "UPDATE tasks SET status = 'ready', attempts = MAX(attempts - 1, 0), lease_owner = NULL, lease_expires_at = NULL, run_after = ?, last_error = ?, updated_at = ? WHERE id = ?",
        )
        .run(this.iso(delaySeconds), msg, this.iso(), taskId);
      this.event(
        taskId,
        'released',
        workerId,
        `Devolvida à fila sem contar tentativa (nova chance em ${delaySeconds}s): ${msg}`,
      );
      return this.get(taskId);
    });
  }

  /**
   * Abre a tarefa de revisão para cada entrega "Em revisão" cujo revisor é um agente.
   * Idempotente por entrega e tentativa (`review:<id>:<tentativa>`): pode ser chamada a cada despacho.
   * O revisor decide com `tasks review`; a tarefa de revisão só registra que ele trabalhou nisso.
   */
  ensureReviewTasks(): Task[] {
    const created: Task[] = [];
    const rows = this.db
      .prepare("SELECT id FROM tasks WHERE status = 'in_review' AND reviewer IS NOT NULL")
      .all() as Row[];
    for (const r of rows) {
      const t = this.get(String(r.id));
      const reviewer = t.reviewer as string;
      if (!this.agents.has(reviewer)) continue; // revisor humano: aparece na central
      const def = this.agents.get(reviewer);
      const type =
        def.permissions.taskTypes.find((x) => x.endsWith('.review')) ??
        def.permissions.taskTypes.find((x) => x === 'audit.quality') ??
        def.permissions.taskTypes[0];
      if (!type) continue;
      const key = `review:${t.id}:${t.attempts}`;
      if (this.db.prepare('SELECT 1 FROM tasks WHERE idempotency_key = ?').get(key)) continue;
      created.push(
        this.submit(
          {
            agent: reviewer,
            type,
            title: `Revisar entrega: ${t.title}`.slice(0, 200),
            productId: t.productId,
            priority: t.priority,
            parentId: t.id,
            inputs: {
              reviewOf: t.id,
              objective: `Revisar o resultado de ${t.id} (npm run me -- tasks show ${t.id}) contra os critérios de aceite. Decidir com: npm run me -- tasks review ${t.id} --by ${reviewer} --accept --note "o que conferiu" (ou --reject --note "o que falta"). Depois concluir esta tarefa.`,
              ...(t.inputs.runId ? { runId: t.inputs.runId } : {}),
              ...(t.inputs.step ? { step: `revisao-${String(t.inputs.step)}` } : {}),
            },
            expectedResult: 'Decisão de revisão registrada na entrega',
            acceptanceCriteria: [
              'tasks review executado com nota objetiva',
              'Critérios de aceite conferidos um a um',
            ],
            idempotencyKey: key,
          },
          'system',
        ),
      );
    }
    return created;
  }

  /** Recupera tarefas cujo worker caiu (lease vencido): contam como tentativa falha. */
  recoverExpiredLeases(): Task[] {
    const expired = this.db
      .prepare("SELECT id FROM tasks WHERE status = 'running' AND lease_expires_at < ?")
      .all(this.iso()) as Row[];
    return expired.map((r) => this.fail(String(r.id), null, 'Lease expirado: o worker parou de responder'));
  }

  cancel(taskId: string, by: string, reason: string): Task {
    return this.tx(() => {
      const t = this.get(taskId);
      if (TERMINAL_STATUSES.includes(t.status))
        throw new ConflictError(`Tarefa ${taskId} já terminou (${t.status})`);
      // Tarefa que espera decisão humana só sai da fila pela mão de um aprovador.
      if (t.status === 'awaiting_approval') this.assertHuman(by, 'cancelar tarefa que aguarda aprovação');
      this.db
        .prepare(
          "UPDATE tasks SET status = 'cancelled', lease_owner = NULL, lease_expires_at = NULL, updated_at = ? WHERE id = ?",
        )
        .run(this.iso(), taskId);
      this.db
        .prepare(
          "UPDATE approvals SET decision = 'cancelled', decided_by = ?, decided_at = ? WHERE task_id = ? AND decision IS NULL",
        )
        .run(by, this.iso(), taskId);
      this.event(taskId, 'cancelled', by, `Cancelada: ${reason}`);
      this.cascadeBlocked(taskId, by);
      return this.get(taskId);
    });
  }

  /** Reexecução manual segura de uma tarefa que falhou: zera tentativas, mantém histórico. */
  requeue(taskId: string, by: string, reason: string): Task {
    this.assertHuman(by, 'reenfileirar tarefas falhas');
    return this.tx(() => {
      const t = this.get(taskId);
      if (t.status !== 'failed')
        throw new ConflictError(`Só tarefas com status failed podem voltar para a fila (${t.status})`);
      const next = this.statusFromDeps(t.dependsOn);
      this.db
        .prepare('UPDATE tasks SET status = ?, attempts = 0, run_after = NULL, updated_at = ? WHERE id = ?')
        .run(next, this.iso(), taskId);
      this.event(taskId, 'requeued', by, `Reenfileirada: ${reason}`);
      this.cascadeUnblocked(taskId, by);
      return this.get(taskId);
    });
  }
}
