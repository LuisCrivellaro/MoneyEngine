import type { Logger } from '../../shared/src/index.ts';
import { silentLogger } from '../../shared/src/index.ts';
import type { TaskQueue } from './queue.ts';
import type { Task } from './types.ts';

export interface HandlerContext {
  task: Task;
  workerId: string;
  /** Sinal de cancelamento por tempo limite; handlers longos devem respeitá-lo. */
  signal: AbortSignal;
}

export interface HandlerResult {
  result: Record<string, unknown>;
}

/** Erro que não deve gerar nova tentativa (ex.: entrada inválida). */
export class NonRetryableError extends Error {}

export type TaskHandler = (ctx: HandlerContext) => Promise<HandlerResult>;

export interface RunOnceOptions {
  workerId: string;
  /** Executores reais por agente. Agente sem executor não tem tarefas reservadas. */
  handlers: Record<string, TaskHandler>;
  limit?: number;
  timeoutMs: number;
  logger?: Logger;
}

export interface RunOnceReport {
  paused: boolean;
  recovered: number;
  claimed: number;
  succeeded: string[];
  failed: string[];
}

/**
 * Um ciclo do runner: recupera leases vencidos, reserva tarefas e executa em paralelo com tempo limite.
 * Não há laço infinito: quem chama decide quando rodar de novo (CLI, agendador, n8n).
 */
export async function runOnce(queue: TaskQueue, opts: RunOnceOptions): Promise<RunOnceReport> {
  const log = opts.logger ?? silentLogger;
  const recovered = queue.recoverExpiredLeases().length;
  if (queue.isPaused()) return { paused: true, recovered, claimed: 0, succeeded: [], failed: [] };
  const tasks = queue.claim(opts.workerId, { agents: Object.keys(opts.handlers), limit: opts.limit ?? 1 });
  const report: RunOnceReport = {
    paused: false,
    recovered,
    claimed: tasks.length,
    succeeded: [],
    failed: [],
  };
  await Promise.all(
    tasks.map(async (task) => {
      const handler = opts.handlers[task.agent];
      if (!handler) return;
      const ctrl = new AbortController();
      let timer: NodeJS.Timeout | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            ctrl.abort();
            reject(new Error(`Tempo limite de ${opts.timeoutMs} ms excedido`));
          }, opts.timeoutMs);
        });
        const out = await Promise.race([
          handler({ task, workerId: opts.workerId, signal: ctrl.signal }),
          timeout,
        ]);
        queue.complete(task.id, opts.workerId, out.result);
        report.succeeded.push(task.id);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        log.error('runner.task_failed', { taskId: task.id, message });
        try {
          queue.fail(task.id, opts.workerId, message, { retryable: !(err instanceof NonRetryableError) });
        } catch (inner) {
          // ex.: a tarefa foi cancelada durante a execução; o lease já não é deste worker
          log.warn('runner.fail_not_recorded', { taskId: task.id, message: String(inner) });
        }
        report.failed.push(task.id);
      } finally {
        if (timer) clearTimeout(timer);
      }
    }),
  );
  return report;
}
