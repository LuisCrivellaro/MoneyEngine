/**
 * Comandos da equipe de agentes (Etapa 03): sincronização dos subagentes, protocolo de tarefas,
 * relatório consolidado, despacho para executores reais, OpenBot e controles financeiros.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  type AgentRegistry,
  delegationToTask,
  GENERATED_MARK,
  PRIORITIES,
  parseTaskResult,
  renderClaudeAgent,
  renderTaskMessage,
  type TaskQueue,
} from '../../core/src/index.ts';
import {
  checkSpend,
  formatMoney,
  type LedgerStore,
  maxCac,
  parseFinancePolicy,
  reconcile,
} from '../../finance/src/index.ts';
import {
  type AgentExecutor,
  ClaudeCodeExecutor,
  dispatchOnce,
  installOpenBot,
  matchOpenBotAgents,
  OpenBotExecutor,
  parseOpenBotList,
  prepareOpenBot,
} from '../../integrations/src/index.ts';
import type { Vault } from '../../memory/src/index.ts';
import { type MoneyEngineConfig, newId, oneOf, ValidationError } from '../../shared/src/index.ts';

export interface CliArgs {
  pos: string[];
  flags: Record<string, string | true>;
  multi: Record<string, string[]>;
}

export interface TeamContext {
  config: MoneyEngineConfig;
  agents: () => AgentRegistry;
  queue: () => TaskQueue;
  ledger: () => LedgerStore;
  vault: (agentId?: string) => Vault;
  out: (s?: string) => 0;
}

const flag = (a: CliArgs, k: string): string | undefined =>
  typeof a.flags[k] === 'string' ? (a.flags[k] as string) : undefined;
const need = (a: CliArgs, k: string): string => {
  const v = flag(a, k);
  if (!v) throw new ValidationError(`Parâmetro obrigatório: --${k}`);
  return v;
};
const list = (a: CliArgs, k: string): string[] => a.multi[k] ?? [];
const cents = (a: CliArgs, k: string, def?: number): number => {
  const v = flag(a, k);
  if (v === undefined) {
    if (def !== undefined) return def;
    throw new ValidationError(`Parâmetro obrigatório: --${k} (centavos inteiros)`);
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new ValidationError(`--${k}: inteiro >= 0`);
  return n;
};

// ---------------- agents sync ----------------

export function agentsSync(ctx: TeamContext, a: CliArgs): number {
  const dir = path.join(ctx.config.rootDir, '.claude', 'agents');
  const reg = ctx.agents();
  const stale: string[] = [];
  const expected = new Set<string>();
  for (const def of reg.list()) {
    const file = path.join(dir, `${def.id}.md`);
    expected.add(`${def.id}.md`);
    const content = renderClaudeAgent(def);
    const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null;
    if (cur === content) continue;
    stale.push(def.id);
    if (!a.flags.check) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, content);
    }
  }
  // Arquivo gerado de agente que não existe mais.
  if (fs.existsSync(dir))
    for (const f of fs.readdirSync(dir))
      if (
        f.endsWith('.md') &&
        !expected.has(f) &&
        fs.readFileSync(path.join(dir, f), 'utf8').includes(GENERATED_MARK)
      )
        stale.push(`${f} (órfão)`);
  if (a.flags.check) {
    if (stale.length) {
      process.stderr.write(
        `Subagentes desatualizados: ${stale.join(', ')}. Rode: npm run me -- agents sync\n`,
      );
      return 1;
    }
    return ctx.out(`${reg.list().length} subagentes em dia com agents/`);
  }
  return ctx.out(stale.length ? `Atualizados: ${stale.join(', ')}` : 'Nada a atualizar');
}

// ---------------- tasks (protocolo) ----------------

export function tasksProtocol(ctx: TeamContext, sub: string, a: CliArgs, rest: string[]): number | null {
  const q = ctx.queue();
  try {
    switch (sub) {
      case 'next': {
        const agent = need(a, 'agent');
        ctx.agents().get(agent);
        if (a.flags.claim) {
          const worker = `manual:${agent}:${newId('w').slice(-8)}`;
          const [t] = q.claim(worker, { agents: [agent], limit: 1 });
          if (!t) return ctx.out(q.isPaused() ? 'Operação pausada.' : 'nenhuma tarefa');
          return ctx.out(renderTaskMessage(t, worker));
        }
        const ready = q.list({ status: 'ready', agent });
        if (a.flags.json) return ctx.out(JSON.stringify(ready[0] ?? null, null, 2));
        if (!ready.length) return ctx.out('nenhuma tarefa');
        const t = ready[0];
        return ctx.out(
          t ? `${t.id} ${t.type} ${t.title} (${ready.length} pronta(s)). Use --claim para reservar.` : '',
        );
      }
      case 'delegate': {
        const from = need(a, 'from');
        const input = delegationToTask({
          from,
          to: need(a, 'to'),
          parentId: need(a, 'parent'),
          type: need(a, 'type'),
          title: need(a, 'title'),
          objective: need(a, 'objective'),
          acceptanceCriteria: list(a, 'criteria'),
          context: flag(a, 'context'),
          evidence: list(a, 'evidence'),
          files: list(a, 'files'),
          constraints: list(a, 'constraints'),
          expectedResult: flag(a, 'expected'),
          dependsOn: flag(a, 'depends')?.split(',').filter(Boolean),
          productId: flag(a, 'product') ?? null,
          sensitiveActions: flag(a, 'sensitive')?.split(',').filter(Boolean),
          priority: oneOf(flag(a, 'priority') ?? 'normal', 'priority', PRIORITIES),
        });
        const t = q.submit(input, from);
        return ctx.out(`${t.id} ${t.status}${t.approvalReason ? ` (aprovação: ${t.approvalReason})` : ''}`);
      }
      case 'message': {
        const e = q.postMessage(rest[0] ?? '', {
          from: need(a, 'from'),
          to: need(a, 'to'),
          status: need(a, 'status'),
          nextAction: need(a, 'next'),
          blockers: list(a, 'blockers'),
          evidence: list(a, 'evidence'),
          text: flag(a, 'text'),
        });
        return ctx.out(`registrada: ${e.message}`);
      }
      case 'complete': {
        const raw = flag(a, 'result-file')
          ? fs.readFileSync(path.resolve(need(a, 'result-file')), 'utf8')
          : need(a, 'result');
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          throw new ValidationError('--result: JSON inválido');
        }
        const result = parseTaskResult(parsed);
        const t = q.complete(rest[0] ?? '', need(a, 'worker'), result);
        return ctx.out(`${t.id} ${t.status}`);
      }
      case 'fail': {
        const t = q.fail(rest[0] ?? '', need(a, 'worker'), need(a, 'error'), {
          retryable: a.flags['no-retry'] !== true,
        });
        return ctx.out(
          `${t.id} ${t.status}${t.status === 'ready' ? ` (nova tentativa após ${t.runAfter})` : ''}`,
        );
      }
    }
    return null;
  } finally {
    q.close();
  }
}

// ---------------- relatório consolidado ----------------

export async function report(ctx: TeamContext, a: CliArgs): Promise<number> {
  const q = ctx.queue();
  const lines: string[] = [];
  try {
    const since = flag(a, 'since')
      ? new Date(`${need(a, 'since')}T00:00:00Z`).toISOString()
      : q.dayStartIso();
    const stats = q.stats();
    const p = q.pauseState();
    const usage = q.usageSummary(since);
    const lim = ctx.config.limits.execution;
    const spent = usage.reduce((s, u) => s + u.costUsd, 0);
    lines.push(
      `# Relatório da operação (${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)`,
      '',
    );
    lines.push(`- Operação: ${p.paused ? `PAUSADA por ${p.by}: ${p.reason}` : 'ativa'}`);
    lines.push(
      `- Fila: ${
        Object.entries(stats)
          .filter(([, n]) => n > 0)
          .map(([s, n]) => `${s} ${n}`)
          .join(', ') || 'vazia'
      }`,
    );
    const pend = q.approvals({ pendingOnly: true });
    lines.push(`- Aprovações pendentes do Luis: ${pend.length}`);
    for (const ap of pend) {
      const t = q.get(ap.taskId);
      lines.push(`  - ${t.id} (${t.agent}) ${t.title}: ${ap.reason}`);
    }
    lines.push('', `## Execuções de agentes desde ${since.slice(0, 10)}`, '');
    if (!usage.length) lines.push('Nenhuma execução registrada.');
    else {
      lines.push(
        '| Agente | Execuções | Custo informado (US$) | Sem custo informado | Turnos |',
        '|---|---|---|---|---|',
      );
      for (const u of usage)
        lines.push(`| ${u.agent} | ${u.runs} | ${u.costUsd.toFixed(4)} | ${u.unknownCost} | ${u.turns} |`);
    }
    lines.push(
      '',
      `Teto diário de IA: US$ ${spent.toFixed(2)} de ${lim.dailyBudgetUsd} usados; por tarefa: US$ ${lim.maxBudgetUsdPerTask}.`,
    );
    const problems = [...q.list({ status: 'failed' }), ...q.list({ status: 'blocked' })];
    lines.push('', '## Falhas e bloqueios', '');
    if (!problems.length) lines.push('Nenhum.');
    for (const t of problems.slice(0, 20))
      lines.push(
        `- ${t.id} ${t.status} (${t.agent}) ${t.title}: ${t.lastError ?? t.approvalReason ?? 'dependência'}`,
      );
    const running = q.list({ status: 'running' });
    if (running.length) {
      lines.push('', '## Em execução', '');
      for (const t of running) lines.push(`- ${t.id} (${t.agent}) ${t.title}, lease até ${t.leaseExpiresAt}`);
    }
  } finally {
    q.close();
  }
  const text = lines.join('\n');
  if (a.flags.save) {
    const note = await ctx
      .vault('orchestrator')
      .createNote(
        'relatorio-diario',
        `Operacao ${new Date().toISOString().slice(11, 16).replace(':', 'h')}`,
        { body: `\n${text}\n` },
      );
    ctx.out(`Salvo no cofre: ${note.path}`);
  }
  return ctx.out(text);
}

// ---------------- despacho para executores reais ----------------

export function executorFor(ctx: TeamContext, name: string): AgentExecutor {
  if (name === 'claude-code')
    return new ClaudeCodeExecutor({ claudePath: ctx.config.claudeCliPath, cwd: ctx.config.rootDir });
  if (name === 'openbot') return new OpenBotExecutor({ cliPath: ctx.config.openbotCliPath });
  throw new ValidationError('--executor: claude-code ou openbot');
}

export async function run(ctx: TeamContext, a: CliArgs): Promise<number> {
  const executor = executorFor(ctx, need(a, 'executor'));
  const avail = await executor.isAvailable();
  if (!avail.available) {
    process.stderr.write(`Executor ${executor.name} indisponível: ${avail.detail}. Nada foi executado.\n`);
    return 3;
  }
  const q = ctx.queue();
  try {
    const agentsFilter = flag(a, 'agent')?.split(',').filter(Boolean);
    const r = await dispatchOnce(q, ctx.agents(), executor, {
      workerId: `${executor.name}:${os.hostname()}:${process.pid}`,
      limits: ctx.config.limits,
      agents: agentsFilter,
      ...(flag(a, 'run') ? { runId: flag(a, 'run') as string } : {}),
      limit: Number(flag(a, 'limit') ?? 1),
      parallel: a.flags.parallel === true,
      timeoutMs:
        Number(flag(a, 'timeout-min') ?? ctx.config.limits.tasks.handlerTimeoutSeconds / 60) * 60_000,
    });
    ctx.out(
      `${executor.name}: reservadas ${r.claimed}, concluídas ${r.succeeded.length}, falhas ${r.failed.length}, devolvidas ${r.released.length}, recuperadas ${r.recovered}, custo informado US$ ${r.costUsd.toFixed(4)}${r.paused ? ' (operação pausada)' : ''}${r.stoppedBy ? ` | parado: ${r.stoppedBy}` : ''}`,
    );
    for (const id of r.failed) ctx.out(`  falha: ${id} ${q.get(id).lastError ?? ''}`.slice(0, 400));
    return r.failed.length ? 1 : 0;
  } finally {
    q.close();
  }
}

// ---------------- OpenBot ----------------

export async function openbot(ctx: TeamContext, sub: string | undefined, a: CliArgs): Promise<number> {
  const reg = ctx.agents();
  const prepared = path.join(ctx.config.dataDir, 'openbot');
  if (sub === 'setup') {
    const r = prepareOpenBot(reg, { rootDir: ctx.config.rootDir, outDir: prepared });
    ctx.out(`${r.files.length} arquivo(s) gerados em ${path.relative(ctx.config.rootDir, prepared)}/`);
    return ctx.out(
      `Próximo passo: criar os agentes no app seguindo ${path.relative(ctx.config.rootDir, path.join(prepared, 'CRIAR-AGENTES.md'))}`,
    );
  }
  const ob = new OpenBotExecutor({ cliPath: ctx.config.openbotCliPath });
  const listed = await ob.listAgents();
  if (!listed.ok) {
    ctx.out(`OpenBot indisponível: ${listed.detail}`);
    if (sub === 'status' || !sub) {
      for (const d of reg.list())
        ctx.out(`  ${d.id.padEnd(18)} → "${d.runtime.openbotName}" (não verificado)`);
      return 3;
    }
    return 3;
  }
  const matches = matchOpenBotAgents(reg, parseOpenBotList(listed.out));
  if (sub === 'install') {
    const workspacesDir = process.env.OPENBOT_AGENTS_DIR ?? path.join(os.homedir(), 'OpenBot', 'Agents');
    const res = installOpenBot(reg, matches, {
      preparedDir: prepared,
      workspacesDir,
      apply: a.flags.apply === true,
    });
    for (const r of res) ctx.out(`  ${r.agentId.padEnd(18)} ${r.action}`);
    return ctx.out(a.flags.apply ? 'Instalação concluída.' : 'Simulação. Use --apply para copiar.');
  }
  for (const m of matches)
    ctx.out(
      `  ${m.agentId.padEnd(18)} → "${m.openbotName}" ${m.openbotId ? `ok (${m.openbotId})` : 'NÃO ENCONTRADO no OpenBot'}`,
    );
  return matches.every((m) => m.openbotId) ? 0 : 1;
}

// ---------------- finanças (política, CAC, gasto, reconciliação) ----------------

export function financePolicy(ctx: TeamContext) {
  const file = path.join(ctx.config.rootDir, 'configs', 'finance-policy.json');
  return parseFinancePolicy(JSON.parse(fs.readFileSync(file, 'utf8')));
}

export function finance(
  ctx: TeamContext,
  sub: string | undefined,
  a: CliArgs,
  rest: string[],
): number | null {
  switch (sub) {
    case 'policy': {
      if (rest[0] && rest[0] !== 'show') return null;
      const p = financePolicy(ctx);
      const m = (c: number) => (c > 0 ? formatMoney(c, p.currency) : 'não definido');
      ctx.out(
        `Política financeira: ${p.status === 'approved' ? `APROVADA por ${p.approvedBy} em ${p.approvedOn}` : 'RASCUNHO (nenhum gasto autorizado)'}`,
      );
      ctx.out(
        `  Orçamento diário de anúncios: ${m(p.dailyAdBudgetCents)} | mensal: ${m(p.monthlyAdBudgetCents)}`,
      );
      ctx.out(`  Limite de prejuízo: ${m(p.maxLossCents)} | CAC máximo: ${m(p.maxCacCents)}`);
      return ctx.out(
        `  Reserva de caixa: ${m(p.cashReserveCents)} | Capital de giro mínimo: ${m(p.minWorkingCapitalCents)}`,
      );
    }
    case 'max-cac': {
      const r = maxCac({
        priceCents: cents(a, 'price'),
        platformFeeBps: cents(a, 'platform-fee-bps', 0),
        platformFixedFeeCents: cents(a, 'platform-fixed', 0),
        taxBps: cents(a, 'tax-bps', 0),
        refundBps: cents(a, 'refund-bps', 0),
        infraPerSaleCents: cents(a, 'infra', 0),
        supportPerSaleCents: cents(a, 'support', 0),
        aiPerSaleCents: cents(a, 'ai', 0),
        targetMarginBps: cents(a, 'margin-bps', 0),
      });
      const cur = oneOf(flag(a, 'currency') ?? ctx.config.limits.finance.baseCurrency, 'currency', [
        'BRL',
        'USD',
        'EUR',
      ] as const);
      if (a.flags.json) return ctx.out(JSON.stringify(r, null, 2));
      const m = (c: number) => formatMoney(c, cur);
      ctx.out(
        `Preço ${m(r.priceCents)} | deduções ${m(r.deductionsCents)} | custos variáveis ${m(r.variableCostsCents)}`,
      );
      ctx.out(
        `Margem de contribuição antes do anúncio: ${m(r.contributionBeforeAdsCents)} (CAC de equilíbrio)`,
      );
      return ctx.out(
        r.viable
          ? `CAC máximo para a margem desejada (${m(r.targetMarginCents)}): ${m(r.maxCacCents)}`
          : `Inviável com mídia paga: a margem desejada não sobra depois dos custos (CAC máximo ${m(r.maxCacCents)}).`,
      );
    }
    case 'check-spend': {
      const p = financePolicy(ctx);
      const cash = flag(a, 'cash');
      const v = checkSpend(p, {
        amountCents: cents(a, 'amount'),
        spentTodayCents: cents(a, 'spent-today', 0),
        spentMonthCents: cents(a, 'spent-month', 0),
        accumulatedProfitCents: Number(flag(a, 'profit') ?? 0),
        currentCacCents: flag(a, 'cac') ? cents(a, 'cac') : null,
        cashBalanceCents: cash === undefined ? null : cents(a, 'cash'),
      });
      ctx.out(v.decision === 'blocked' ? 'BLOQUEADO' : 'PRECISA DE APROVAÇÃO DO LUIS');
      for (const r of v.reasons) ctx.out(`  - ${r}`);
      return v.decision === 'blocked' ? 1 : 0;
    }
    case 'reconcile': {
      const ext = JSON.parse(fs.readFileSync(path.resolve(need(a, 'external-file')), 'utf8')) as unknown;
      if (!Array.isArray(ext)) throw new ValidationError('--external-file: lista JSON de lançamentos');
      const from = need(a, 'from');
      const to = need(a, 'to');
      const store = ctx.ledger();
      try {
        const entries = store.list({}).filter((e) => e.occurredOn >= from && e.occurredOn <= to);
        const r = reconcile(entries, ext);
        ctx.out(
          `Conferidos: ${r.matched} | divergências de valor: ${r.amountMismatches.length} | só na plataforma: ${r.missingInLedger.length} | só no ledger: ${r.missingInExternal.length}`,
        );
        for (const x of r.amountMismatches)
          ctx.out(`  valor diferente ${x.id}: ledger ${x.ledgerCents} x plataforma ${x.externalCents}`);
        for (const x of r.missingInLedger) ctx.out(`  falta no ledger: ${x.id}`);
        for (const x of r.missingInExternal) ctx.out(`  falta na plataforma: ${x.id}`);
        if (r.ok) return ctx.out('Reconciliação OK');
        ctx.out('Reconciliação com divergências: não recomendar escala no período.');
        return 1;
      } finally {
        store.close();
      }
    }
  }
  return null;
}
