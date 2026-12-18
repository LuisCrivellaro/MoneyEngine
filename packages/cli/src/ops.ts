/**
 * Comandos da Etapa 05 (orquestração): revisão e pausa de tarefas, envelope do protocolo, situação e
 * relatório de workflows, central de comando, logs, rotinas, tick, melhoria contínua, eventos de
 * pagamento (sandbox) e recomendação financeira. Tudo em cima da mesma fila e dos mesmos limites:
 * nenhum orquestrador paralelo.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CommerceEventStore } from '../../commerce/src/index.ts';
import {
  checkRoutines,
  isPartial,
  loadRoutines,
  loadWorkflows,
  planRoutine,
  STATUS_LABELS,
  scanImprovements,
  type Task,
  taskEnvelope,
  workflowRunStatus,
} from '../../core/src/index.ts';
import {
  CURRENCIES,
  type Currency,
  formatMoney,
  type LedgerEntry,
  recommendProduct,
  summarize,
} from '../../finance/src/index.ts';
import { dispatchOnce, INTEGRATIONS } from '../../integrations/src/index.ts';
import { oneOf, ValidationError } from '../../shared/src/index.ts';
import { requireHuman } from './human.ts';
import { type CliArgs, executorFor, type TeamContext } from './team.ts';

const flag = (a: CliArgs, k: string): string | undefined =>
  typeof a.flags[k] === 'string' ? (a.flags[k] as string) : undefined;
const need = (a: CliArgs, k: string): string => {
  const v = flag(a, k);
  if (!v) throw new ValidationError(`Parâmetro obrigatório: --${k}`);
  return v;
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function connected(id: string): boolean {
  return INTEGRATIONS.find((i) => i.id === id)?.status === 'connected';
}

// ---------------- tarefas: envelope, revisão, pausa ----------------

export function tasksOps(ctx: TeamContext, sub: string, a: CliArgs, rest: string[]): number | null {
  const approvers = ctx.config.limits.approval.approvers;
  const q = ctx.queue();
  try {
    const id = rest[0] ?? '';
    switch (sub) {
      case 'show': {
        const t = q.get(id);
        const env = taskEnvelope(t, q.events(id), STATUS_LABELS, (d) => q.get(d).status);
        if (a.flags.json) return ctx.out(JSON.stringify({ envelope: env, result: t.result }, null, 2));
        const lines = [
          `${env.id}  ${env.statusLabel}  (${env.status})`,
          `Solicitante: ${env.requester}  Responsável: ${env.owner}  Produto: ${env.product ?? '-'}  Prioridade: ${env.priority}`,
          `Objetivo: ${env.objective}`,
          env.context ? `Contexto: ${env.context}` : '',
          env.files.length ? `Arquivos: ${env.files.join(', ')}` : '',
          `Dependências: ${env.dependencies.join(', ') || 'nenhuma'}`,
          `Resultado esperado: ${env.expectedResult || '-'}`,
          `Critérios: ${env.acceptanceCriteria.join(' | ') || '-'}`,
          `Custo estimado: ${env.estimatedCostCents} centavos | realizado: ${env.actualCostUsd === null ? 'não informado' : `US$ ${env.actualCostUsd}`} em ${env.runs} execução(ões)`,
          `Aprovação: ${env.approval.required ? `${env.approval.state} (${env.approval.reason})` : 'não exigida'}${env.reviewer ? ` | Revisor: ${env.reviewer}` : ''}`,
          `Bloqueios: ${env.blockers.join(' | ') || 'nenhum'}`,
          `Próxima ação: ${env.nextAction}`,
          'Histórico:',
          ...env.history.map((h) => `  ${h.at} ${h.kind.padEnd(17)} ${h.actor}: ${h.message}`),
        ];
        if (t.result) lines.push('Resultado:', JSON.stringify(t.result, null, 2));
        return ctx.out(lines.filter(Boolean).join('\n'));
      }
      case 'review': {
        const by = need(a, 'by');
        requireHuman(by, approvers, 'Revisar tarefa');
        const decision = a.flags.accept === true ? 'accept' : a.flags.reject === true ? 'reject' : null;
        if (!decision) throw new ValidationError('Informe --accept ou --reject');
        const t = q.review(id, by, decision, need(a, 'note'));
        return ctx.out(`${t.id} ${t.status}`);
      }
      case 'pause': {
        const by = need(a, 'by');
        requireHuman(by, approvers, 'Pausar tarefa');
        return ctx.out(`${q.pauseTask(id, by, need(a, 'reason')).status}`);
      }
      case 'resume': {
        const by = need(a, 'by');
        requireHuman(by, approvers, 'Retomar tarefa');
        return ctx.out(`${q.resumeTask(id, by).status}`);
      }
    }
    return null;
  } finally {
    q.close();
  }
}

// ---------------- workflows: situação e relatório ----------------

export async function workflowsOps(
  ctx: TeamContext,
  sub: string,
  a: CliArgs,
  rest: string[],
): Promise<number | null> {
  if (sub !== 'status' && sub !== 'report') return null;
  const runId = rest[0] ?? need(a, 'run');
  const q = ctx.queue();
  let text = '';
  let wfId: string | null = null;
  try {
    const st = workflowRunStatus(q, runId);
    if (!st.total) throw new ValidationError(`Nenhuma tarefa no run ${runId}`);
    wfId = st.workflow;
    if (sub === 'status') {
      if (a.flags.json) return ctx.out(JSON.stringify(st, null, 2));
      ctx.out(
        `${st.workflow} ${runId}: ${st.done}/${st.total} concluídas${st.partial ? ` (${st.partial} com entrega parcial)` : ''}${st.finished ? ' (encerrado)' : ''}`,
      );
      for (const s of st.steps)
        ctx.out(
          `  ${s.step.padEnd(16)} ${(s.partial ? 'Concluída (parcial)' : STATUS_LABELS[s.status]).padEnd(22)} ${s.agent.padEnd(18)} ${s.taskId}`,
        );
      return 0;
    }
    const lines = [
      `# Workflow ${st.workflow}: ${runId}`,
      '',
      `Gerado em ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC a partir da fila (fonte da verdade). ${st.done}/${st.total} etapas concluídas${st.partial ? `, ${st.partial} com entrega parcial` : ''}.`,
      '',
      '| Etapa | Agente | Estado | Custo informado |',
      '|---|---|---|---|',
    ];
    const tasks: Task[] = q.listByRun(runId);
    for (const t of tasks) {
      const env = taskEnvelope(t, q.events(t.id), STATUS_LABELS, (d) => q.get(d).status);
      lines.push(
        `| ${String(t.inputs.step)} | ${t.agent} | ${env.statusLabel}${isPartial(t) ? ' (parcial)' : ''} | ${env.actualCostUsd === null ? 'não informado' : `US$ ${env.actualCostUsd}`} |`,
      );
    }
    for (const t of tasks) {
      const r = t.result as {
        summary?: string;
        evidence?: string[];
        hypotheses?: string[];
        outputs?: string[];
      } | null;
      lines.push('', `## ${String(t.inputs.step)} (${t.agent})`, '', `**${t.title}**`, '');
      if (!r) {
        lines.push(
          `Sem resultado: ${STATUS_LABELS[t.status]}${t.lastError ? `. Último erro: ${t.lastError}` : ''}`,
        );
        continue;
      }
      lines.push(r.summary ?? '');
      if (r.outputs?.length) lines.push('', 'Entregas:', ...r.outputs.map((o) => `- ${o}`));
      if (r.evidence?.length) lines.push('', 'Evidências:', ...r.evidence.map((o) => `- ${o}`));
      if (r.hypotheses?.length)
        lines.push('', 'Hipóteses (não comprovadas):', ...r.hypotheses.map((o) => `- ${o}`));
    }
    text = lines.join('\n');
  } finally {
    q.close();
  }
  if (a.flags.save) {
    const rel = `15 - Reports/Workflows/${runId.replace(/[:/\\]/g, '-')}`;
    const w = await ctx.vault('orchestrator').writeGeneratedNote(rel, {
      title: `Workflow ${wfId}: ${runId}`,
      source: `me workflows report ${runId}`,
      body: text,
    });
    ctx.out(`Cofre: ${w.path} (${w.action})`);
  }
  return ctx.out(text);
}

// ---------------- central de comando e logs ----------------

export function central(ctx: TeamContext, a: CliArgs): number {
  const q = ctx.queue();
  try {
    const stats = q.stats();
    const p = q.pauseState();
    const today = q.dayStartIso();
    const usage = q.usageSummary(today);
    const spent = usage.reduce((s, u) => s + u.costUsd, 0);
    const lim = ctx.config.limits.execution;
    const L: string[] = [];
    L.push(`MoneyEngine: operação ${p.paused ? `PAUSADA por ${p.by} (${p.reason})` : 'ativa'}`);
    L.push(
      `Fila: ${
        Object.entries(stats)
          .filter(([, n]) => n > 0)
          .map(([s, n]) => `${STATUS_LABELS[s as Task['status']]} ${n}`)
          .join(' · ') || 'vazia'
      }`,
    );
    L.push(
      `Custo de IA hoje: US$ ${spent.toFixed(2)} de ${lim.dailyBudgetUsd} (por tarefa até US$ ${lim.maxBudgetUsdPerTask})`,
    );
    const section = (title: string, tasks: Task[], extra: (t: Task) => string = () => '') => {
      if (!tasks.length) return;
      L.push('', `${title} (${tasks.length})`);
      for (const t of tasks.slice(0, 15)) L.push(`  ${t.id} ${t.agent.padEnd(18)} ${t.title}${extra(t)}`);
    };
    section(
      'Decisões do Luis',
      q.list({ status: 'awaiting_approval' }),
      (t) => `\n      motivo: ${t.approvalReason}`,
    );
    section('Em revisão', q.list({ status: 'in_review' }), (t) => ` [revisor: ${t.reviewer}]`);
    section('Em execução', q.list({ status: 'running' }), (t) => ` [lease até ${t.leaseExpiresAt}]`);
    section(
      'Falhas',
      q.list({ status: 'failed' }),
      (t) => `\n      erro: ${(t.lastError ?? '').slice(0, 160)}`,
    );
    section('Bloqueadas', q.list({ status: 'blocked' }));
    section('Pausadas', q.list({ status: 'paused' }));
    const ready = q.list({ status: 'ready' });
    section('Prontas para executar', ready, (t) => (t.runAfter ? ` [após ${t.runAfter}]` : ''));
    if (usage.length) {
      L.push('', 'Execuções hoje');
      for (const u of usage)
        L.push(
          `  ${u.agent.padEnd(18)} ${u.runs} execução(ões), US$ ${u.costUsd.toFixed(4)}${u.unknownCost ? `, ${u.unknownCost} sem custo informado` : ''}`,
        );
    }
    const n = Number(flag(a, 'logs') ?? 8);
    if (n > 0) {
      L.push('', `Últimos eventos`);
      for (const e of q.recentEvents(n))
        L.push(
          `  ${e.at.slice(5, 16).replace('T', ' ')} ${e.taskId} ${e.kind.padEnd(16)} ${e.actor}: ${e.message.slice(0, 110)}`,
        );
    }
    L.push(
      '',
      'Comandos: me tasks show <id> | me approvals list | me tasks review <id> | me ops pause/resume | me tasks cancel <id> | me logs | me report --save',
    );
    return ctx.out(L.join('\n'));
  } finally {
    q.close();
  }
}

export function logs(ctx: TeamContext, a: CliArgs): number {
  const q = ctx.queue();
  try {
    const task = flag(a, 'task');
    const n = Number(flag(a, 'limit') ?? 40);
    const events = task ? q.events(task).slice(-n) : q.recentEvents(n, flag(a, 'since'));
    if (a.flags.json) return ctx.out(JSON.stringify(events, null, 2));
    for (const e of events) ctx.out(`${e.at} ${e.taskId} ${e.kind.padEnd(17)} ${e.actor}: ${e.message}`);
    if (!events.length) ctx.out('Nenhum evento.');
    return 0;
  } finally {
    q.close();
  }
}

// ---------------- rotinas e tick ----------------

function routineContext(ctx: TeamContext) {
  const reg = ctx.agents();
  const wfs = loadWorkflows(ctx.config.rootDir, reg);
  return { wfs, cfg: loadRoutines(ctx.config.rootDir, reg, wfs) };
}

export function routines(ctx: TeamContext, sub: string | undefined, a: CliArgs, rest: string[]): number {
  const { wfs, cfg } = routineContext(ctx);
  const now = flag(a, 'at') ? new Date(need(a, 'at')) : new Date();
  const q = ctx.queue();
  try {
    if (!sub || sub === 'list' || sub === 'due') {
      const checks = checkRoutines(cfg, q, now, connected);
      if (a.flags.json)
        return ctx.out(
          JSON.stringify(
            checks.map((c) => ({ id: c.routine.id, due: c.due, reason: c.reason, runId: c.runId })),
            null,
            2,
          ),
        );
      for (const c of checks) {
        if (sub === 'due' && !c.due) continue;
        const r = c.routine;
        const when =
          r.cadence === 'daily'
            ? `diária ${r.at}`
            : r.cadence === 'weekly'
              ? `semanal (dia ${r.weekday}) ${r.at}`
              : `mensal (dia ${r.day}) ${r.at}`;
        ctx.out(
          `${c.due ? 'VENCIDA ' : '        '}${r.id.padEnd(22)} ${when.padEnd(22)} ${r.enabled ? 'ligada   ' : 'desligada'} ${c.reason}`,
        );
      }
      return 0;
    }
    if (sub === 'run') {
      // Execução manual de uma rotina (mesmo desligada): decisão do Luis, no terminal dele.
      requireHuman('luis', ctx.config.limits.approval.approvers, 'Rodar rotina manualmente');
      const r = cfg.routines.find((x) => x.id === rest[0]);
      if (!r) throw new ValidationError(`Rotina desconhecida: ${rest[0]}`);
      const missing = r.requires.filter((i) => !connected(i));
      if (missing.length) throw new ValidationError(`Integração não conectada: ${missing.join(', ')}`);
      const plan = planRoutine(q, cfg, r, wfs, now);
      return ctx.out(`${plan.runId}: ${plan.tasks.length} tarefa(s) na fila`);
    }
    throw new ValidationError('Use: me routines list | due | run <id>');
  } finally {
    q.close();
  }
}

/**
 * Um ciclo da operação: recupera execuções interrompidas, coloca na fila as rotinas ligadas que
 * venceram e, se um executor for informado, despacha até --limit tarefas prontas. É o comando que a
 * rotina do OpenBot (ou o agendador do Windows) chama; sem laço próprio.
 */
export async function tick(ctx: TeamContext, a: CliArgs): Promise<number> {
  const { wfs, cfg } = routineContext(ctx);
  const now = new Date();
  const q = ctx.queue();
  const summary: Record<string, unknown> = { at: now.toISOString() };
  try {
    summary.recovered = q.recoverExpiredLeases().map((t) => t.id);
    summary.reviews = q.ensureReviewTasks().map((t) => t.id);
    if (q.isPaused()) {
      summary.paused = true;
      ctx.out(`Operação pausada: nada planejado nem executado (${q.pauseState().reason}).`);
    } else {
      const planned: string[] = [];
      const skipped: string[] = [];
      for (const c of checkRoutines(cfg, q, now, connected)) {
        if (c.due) {
          const p = planRoutine(q, cfg, c.routine, wfs, now);
          planned.push(`${p.runId} (${p.tasks.length} tarefa[s])`);
        } else if (c.routine.enabled) skipped.push(`${c.routine.id}: ${c.reason}`);
      }
      summary.planned = planned;
      summary.skipped = skipped;
      ctx.out(`Rotinas: ${planned.length ? planned.join(', ') : 'nenhuma vencida'}`);
      const exec = flag(a, 'executor');
      if (exec) {
        const executor = executorFor(ctx, exec);
        const avail = await executor.isAvailable();
        if (!avail.available) {
          summary.dispatch = `executor indisponível: ${avail.detail}`;
          ctx.out(`Executor ${exec} indisponível (${avail.detail}): tarefas continuam na fila.`);
        } else {
          const r = await dispatchOnce(q, ctx.agents(), executor, {
            workerId: `tick:${executor.name}:${os.hostname()}:${process.pid}`,
            limits: ctx.config.limits,
            limit: Number(flag(a, 'limit') ?? 1),
            parallel: a.flags.parallel === true,
            timeoutMs:
              Number(flag(a, 'timeout-min') ?? ctx.config.limits.tasks.handlerTimeoutSeconds / 60) * 60_000,
          });
          summary.dispatch = r;
          ctx.out(
            `Despacho ${executor.name}: reservadas ${r.claimed}, concluídas ${r.succeeded.length}, falhas ${r.failed.length}, devolvidas ${r.released.length}${r.stoppedBy ? ` | parado: ${r.stoppedBy}` : ''}`,
          );
        }
      }
    }
    const st = q.stats();
    summary.queue = st;
    ctx.out(
      `Fila: ${
        Object.entries(st)
          .filter(([, n]) => n > 0)
          .map(([s, n]) => `${s}=${n}`)
          .join(' ') || 'vazia'
      }`,
    );
  } finally {
    q.close();
  }
  const dir = path.join(ctx.config.dataDir, 'logs', 'ticks');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, `${now.toISOString().replace(/[:.]/g, '-')}.json`),
    JSON.stringify(summary, null, 2),
  );
  return 0;
}

// ---------------- melhoria contínua ----------------

export async function improve(ctx: TeamContext, sub: string | undefined, a: CliArgs): Promise<number> {
  if (sub && sub !== 'scan') throw new ValidationError('Use: me improve scan [--since AAAA-MM-DD] [--save]');
  const since = flag(a, 'since')
    ? new Date(`${need(a, 'since')}T00:00:00Z`).toISOString()
    : new Date(Date.now() - 7 * 86_400_000).toISOString();
  const q = ctx.queue();
  let scan: ReturnType<typeof scanImprovements>;
  try {
    scan = scanImprovements(q, since);
  } finally {
    q.close();
  }
  if (a.flags.json) return ctx.out(JSON.stringify(scan, null, 2));
  const L = [
    `# Melhoria contínua desde ${since.slice(0, 10)}`,
    '',
    '## Agentes',
    '',
    '| Agente | Concluídas | Falhas | Novas tentativas | Revisão recusada | Execuções | Custo US$ | Média (s) |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const s of scan.agents)
    L.push(
      `| ${s.agent} | ${s.finished} | ${s.failed} | ${s.retries} | ${s.reviewRejected} | ${s.runs} | ${s.costUsd.toFixed(4)}${s.unknownCostRuns ? ` (+${s.unknownCostRuns} sem custo)` : ''} | ${s.avgRunSeconds ?? '-'} |`,
    );
  L.push(
    '',
    '## Achados (fatos da fila)',
    '',
    ...(scan.findings.length ? scan.findings.map((f) => `- ${f}`) : ['- Nenhum.']),
  );
  L.push(
    '',
    '## Hipóteses de melhoria (não comprovadas)',
    '',
    ...(scan.hypotheses.length ? scan.hypotheses.map((h) => `- ${h}`) : ['- Nenhuma.']),
  );
  const text = L.join('\n');
  if (a.flags.save) {
    const w = await ctx
      .vault('orchestrator')
      .writeGeneratedNote(`15 - Reports/Melhoria Continua/${new Date().toISOString().slice(0, 10)}`, {
        title: `Melhoria contínua ${new Date().toISOString().slice(0, 10)}`,
        source: 'me improve scan',
        body: text,
      });
    ctx.out(`Cofre: ${w.path} (${w.action})`);
  }
  return ctx.out(text);
}

// ---------------- eventos de pagamento ----------------

export function commerce(ctx: TeamContext, sub: string | undefined, a: CliArgs): number {
  const q = ctx.queue();
  try {
    const store = new CommerceEventStore(q.db);
    if (sub === 'events' || !sub) {
      const list = store.list(Number(flag(a, 'limit') ?? 20));
      if (!list.length) return ctx.out('Nenhum evento processado.');
      for (const e of list)
        ctx.out(
          `${e.receivedAt} ${e.sandbox ? 'SANDBOX' : 'REAL   '} ${e.type.padEnd(22)} ${e.orderId} ${e.eventKey}`,
        );
      return 0;
    }
    if (sub === 'ingest') {
      const file = path.resolve(need(a, 'file'));
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
      const events: unknown[] = Array.isArray(raw)
        ? raw
        : Array.isArray((raw as { events?: unknown }).events)
          ? (raw as { events: unknown[] }).events
          : [raw];
      const sandbox = a.flags.sandbox === true;
      const provider = (events[0] as { provider?: string } | undefined)?.provider ?? '';
      const out = events.map((e) => store.process(e, { sandbox, connected: connected(provider) }));
      if (a.flags.json) return ctx.out(JSON.stringify(out, null, 2));
      for (const r of out) {
        ctx.out(
          `${r.sandbox ? '[SANDBOX] ' : ''}${r.event.type} ${r.event.orderId}: ${r.duplicate ? 'DUPLICADO, ignorado' : `${r.actions.length} ação(ões) planejada(s), ${r.ledger.length} lançamento(s)${r.sandbox ? ' (fora do ledger real)' : ''}`}`,
        );
        for (const ac of r.actions)
          ctx.out(
            `    - ${ac.kind}: ${ac.detail}${ac.requiresApproval ? ' [exige aprovação]' : ''}${ac.integration ? ` [${ac.integration}: ${connected(ac.integration) ? 'conectada' : 'pendente, só planejada'}]` : ''}`,
          );
      }
      return 0;
    }
    throw new ValidationError('Use: me commerce events | ingest --file eventos.json --sandbox');
  } finally {
    q.close();
  }
}

// ---------------- recomendação financeira ----------------

export function financeRecommend(ctx: TeamContext, a: CliArgs): number {
  const from = need(a, 'from');
  const to = need(a, 'to');
  if (!DATE.test(from) || !DATE.test(to)) throw new ValidationError('--from e --to: AAAA-MM-DD');
  const currency = oneOf(flag(a, 'currency') ?? 'BRL', 'currency', CURRENCIES) as Currency;
  const productId = need(a, 'product');
  // --sandbox: só os lançamentos simulados dos eventos de sandbox (nunca misturados ao ledger real).
  const sandbox = a.flags.sandbox === true;
  let entries: LedgerEntry[];
  if (sandbox) {
    const q = ctx.queue();
    try {
      entries = new CommerceEventStore(q.db).sandboxLedger();
    } finally {
      q.close();
    }
  } else {
    const store = ctx.ledger();
    try {
      entries = store.list();
    } finally {
      store.close();
    }
  }
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const prevTo = new Date(Date.parse(from) - 86_400_000).toISOString().slice(0, 10);
  const prevFrom = new Date(Date.parse(from) - days * 86_400_000).toISOString().slice(0, 10);
  const current = summarize(entries, { from, to, currency, productId });
  const previous = summarize(entries, { from: prevFrom, to: prevTo, currency, productId });
  const sales = entries.filter(
    (e) =>
      e.category === 'gross_revenue' &&
      e.productId === productId &&
      e.currency === currency &&
      e.occurredOn >= from &&
      e.occurredOn <= to,
  ).length;
  const out = recommendProduct({
    current,
    previous: previous.entries ? previous : null,
    sales,
    attributionClosed: a.flags['attribution-closed'] === true,
    reconciled: a.flags.reconciled === true,
    newCustomers: flag(a, 'new-customers') ? Number(flag(a, 'new-customers')) : null,
    maxCacCents: flag(a, 'max-cac') ? Number(flag(a, 'max-cac')) : null,
    maxLossCents: Number(flag(a, 'max-loss') ?? ctx.config.limits.finance.defaultMaxLossCents),
  });
  if (a.flags.json)
    return ctx.out(JSON.stringify({ productId, from, to, sandbox, sales, current, ...out }, null, 2));
  const m = out.metrics;
  ctx.out(
    `${sandbox ? '[SANDBOX: dados simulados] ' : ''}${productId} ${from} a ${to}: ${out.decision.toUpperCase()}`,
  );
  ctx.out(
    `  Receita bruta ${formatMoney(current.grossRevenue, currency)} | recebida ${formatMoney(current.cashIn, currency)} | líquida ${formatMoney(current.netRevenue, currency)}`,
  );
  ctx.out(
    `  Margem de contribuição ${formatMoney(m.contributionMarginCents, currency)} (${m.contributionMarginBps === null ? '-' : `${m.contributionMarginBps / 100}%`}) | lucro operacional ${formatMoney(m.operatingProfitCents, currency)}`,
  );
  ctx.out(
    `  CAC ${m.cacCents === null ? '-' : formatMoney(m.cacCents, currency)} | ROAS ${m.roas ?? '-'} (indicador, não lucro) | vendas ${sales}`,
  );
  for (const r of out.reasons) ctx.out(`  motivo: ${r}`);
  for (const w of out.warnings) ctx.out(`  atenção: ${w}`);
  return 0;
}
