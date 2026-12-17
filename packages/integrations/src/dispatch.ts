import type { AgentRegistry, TaskQueue } from '../../core/src/index.ts';
import { claudeAllowedTools, renderTaskMessage } from '../../core/src/index.ts';
import type { Logger, OperationLimits } from '../../shared/src/index.ts';
import { silentLogger } from '../../shared/src/index.ts';
import type { AgentExecutor } from './contracts.ts';

export interface DispatchOptions {
  workerId: string;
  limits: OperationLimits;
  /** Restringe a agentes específicos (padrão: todos). */
  agents?: string[];
  /** Restringe a uma rodada de workflow (inputs.runId); sem isso, qualquer tarefa pronta do agente entra. */
  runId?: string;
  limit?: number;
  /** Executa as tarefas reservadas em paralelo (só tarefas já independentes ficam prontas juntas). */
  parallel?: boolean;
  timeoutMs: number;
  logger?: Logger;
}

export interface DispatchReport {
  paused: boolean;
  stoppedBy: string | null;
  recovered: number;
  claimed: number;
  succeeded: string[];
  failed: string[];
  /** Devolvidas à fila sem contar tentativa (limite de uso do provedor). */
  released: string[];
  costUsd: number;
}

/** Espera antes de tentar de novo quando o provedor de IA recusa por limite de uso da conta. */
export const RATE_LIMIT_DELAY_SECONDS = 3600;

/**
 * Um ciclo de despacho: reserva tarefas prontas e entrega cada uma ao agente real no executor
 * (OpenBot ou Claude Code). O próprio agente conclui a tarefa pela CLI (`me tasks complete`);
 * se o executor terminar sem conclusão registrada, a tentativa é registrada como falha.
 * Antes de reservar, aplica pausa, teto diário de custo de IA e limite de execuções por agente.
 * Sem laço próprio: quem chama decide a frequência (rotina do OpenBot, agendador, manual).
 */
export async function dispatchOnce(
  queue: TaskQueue,
  registry: AgentRegistry,
  executor: AgentExecutor,
  opts: DispatchOptions,
): Promise<DispatchReport> {
  const log = opts.logger ?? silentLogger;
  queue.ensureReviewTasks();
  const report: DispatchReport = {
    paused: false,
    stoppedBy: null,
    recovered: queue.recoverExpiredLeases().length,
    claimed: 0,
    succeeded: [],
    failed: [],
    released: [],
    costUsd: 0,
  };
  if (queue.isPaused()) return { ...report, paused: true, stoppedBy: 'operação pausada' };

  const today = queue.dayStartIso();
  const usage = queue.usageSummary(today);
  const spent = usage.reduce((s, u) => s + u.costUsd, 0);
  if (spent >= opts.limits.execution.dailyBudgetUsd)
    return { ...report, stoppedBy: `teto diário de IA atingido (US$ ${spent.toFixed(2)})` };
  const runsByAgent = new Map(usage.map((u) => [u.agent, u.runs]));
  const eligible = (opts.agents ?? registry.list().map((d) => d.id)).filter(
    (id) => (runsByAgent.get(id) ?? 0) < opts.limits.execution.maxRunsPerAgentPerDay,
  );
  if (!eligible.length) return { ...report, stoppedBy: 'limite diário de execuções por agente atingido' };

  const tasks = queue.claim(opts.workerId, {
    agents: eligible,
    limit: opts.limit ?? 1,
    ...(opts.runId ? { runId: opts.runId } : {}),
  });
  report.claimed = tasks.length;
  const remaining = opts.limits.execution.dailyBudgetUsd - spent;
  // Em paralelo, o teto restante do dia é dividido entre as execuções.
  const share = opts.parallel && tasks.length > 1 ? remaining / tasks.length : remaining;

  let limited: string | null = null;
  const runTask = async (task: (typeof tasks)[number]): Promise<void> => {
    if (limited) {
      // O provedor já recusou neste ciclo: devolve sem executar.
      queue.release(task.id, opts.workerId, limited, RATE_LIMIT_DELAY_SECONDS);
      report.released.push(task.id);
      return;
    }
    const def = registry.get(task.agent);
    const started = Date.now();
    const agentName = executor.name === 'openbot' ? def.runtime.openbotName : def.id;
    let outcome = 'failed';
    try {
      const budget = Math.min(opts.limits.execution.maxBudgetUsdPerTask, Math.max(share, 0));
      const res = await executor.run(agentName, renderTaskMessage(task, opts.workerId), {
        timeoutMs: opts.timeoutMs,
        idempotencyKey: `${task.id}:${task.attempts}`,
        agentId: def.id,
        maxTurns: def.runtime.maxTurns,
        maxBudgetUsd: budget,
        allowedTools: claudeAllowedTools(def),
      });
      report.costUsd += res.costUsd ?? 0;
      const after = queue.get(task.id);
      if (res.status === 'rate_limited' && after.status === 'running' && after.leaseOwner === opts.workerId) {
        limited = `limite de uso do provedor (${executor.name}): ${res.output.slice(0, 200)}`;
        queue.release(task.id, opts.workerId, limited, RATE_LIMIT_DELAY_SECONDS);
        report.released.push(task.id);
        report.stoppedBy = limited;
        outcome = 'rate_limited';
      } else if (
        res.status === 'failed' &&
        /error_max_budget_usd/.test(res.output) &&
        budget < opts.limits.execution.maxBudgetUsdPerTask &&
        after.status === 'running' &&
        after.leaseOwner === opts.workerId
      ) {
        // Cortada pela sobra do teto DIÁRIO (não pelo teto da tarefa): devolve sem gastar tentativa.
        limited = `teto diário de IA quase no fim (sobra US$ ${budget.toFixed(2)} por execução)`;
        queue.release(task.id, opts.workerId, limited, RATE_LIMIT_DELAY_SECONDS);
        report.released.push(task.id);
        report.stoppedBy = limited;
        outcome = 'budget_exhausted';
      } else if (after.status === 'succeeded' || after.status === 'in_review') {
        // Entrega registrada; com revisor, segue para revisão (a tarefa do revisor é aberta no próximo despacho).
        outcome = 'succeeded';
        report.succeeded.push(task.id);
      } else if (after.status === 'running' && after.leaseOwner === opts.workerId) {
        const why =
          res.status === 'done'
            ? 'o agente terminou sem registrar o resultado com `me tasks complete`'
            : res.status === 'needs_person'
              ? 'o executor está aguardando uma pessoa (aprovação ou pergunta no OpenBot)'
              : `executor ${executor.name}: ${res.status} (código ${res.exitCode})`;
        queue.fail(task.id, opts.workerId, `${why}. Saída: ${res.output.slice(0, 800)}`, {
          retryable: res.status !== 'needs_person',
        });
        report.failed.push(task.id);
      } else {
        // O agente registrou falha (ou a tarefa foi cancelada) durante a execução.
        outcome = after.status;
        report.failed.push(task.id);
      }
      queue.recordUsage(task.id, {
        executor: executor.name,
        costUsd: res.costUsd ?? null,
        turns: res.turns ?? null,
        durationMs: Date.now() - started,
        outcome,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log.error('dispatch.task_failed', { taskId: task.id, message });
      try {
        queue.fail(task.id, opts.workerId, message);
      } catch (inner) {
        log.warn('dispatch.fail_not_recorded', { taskId: task.id, message: String(inner) });
      }
      report.failed.push(task.id);
    }
  };
  if (opts.parallel) await Promise.all(tasks.map(runTask));
  else for (const task of tasks) await runTask(task);
  return report;
}
