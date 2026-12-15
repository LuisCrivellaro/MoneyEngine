import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { AgentRegistry, TaskQueue } from '../../core/src/index.ts';
import { findRootDir, type OperationLimits, parseLimits } from '../../shared/src/index.ts';
import {
  type AgentExecutor,
  type AgentRunOptions,
  type AgentRunResult,
  ClaudeCodeExecutor,
  dispatchOnce,
  installOpenBot,
  matchOpenBotAgents,
  OpenBotExecutor,
  parseOpenBotList,
  prepareOpenBot,
} from '../src/index.ts';

const root = findRootDir();
const agents = AgentRegistry.load(root);
const limits = (patch: (l: OperationLimits) => void = () => {}) => {
  const l = parseLimits(JSON.parse(fs.readFileSync(path.join(root, 'configs', 'operation.json'), 'utf8')));
  patch(l);
  return l;
};

/**
 * Executor de TESTE (não é integração real): imita o agente que conclui a tarefa pela CLI.
 * `behavior` decide o que o "agente" faz com a tarefa recebida.
 */
class TestExecutor implements AgentExecutor {
  readonly name = 'teste';
  calls: { agent: string; prompt: string; opts: AgentRunOptions }[] = [];
  private readonly behavior: (taskId: string, worker: string) => AgentRunResult;
  constructor(_q: TaskQueue, behavior: (taskId: string, worker: string) => AgentRunResult) {
    this.behavior = behavior;
  }
  async isAvailable() {
    return { available: true, detail: 'teste' };
  }
  async run(agent: string, prompt: string, opts: AgentRunOptions): Promise<AgentRunResult> {
    this.calls.push({ agent, prompt, opts });
    const taskId = /taskId: (\S+)/.exec(prompt)?.[1] as string;
    const worker = /worker: (\S+)/.exec(prompt)?.[1] as string;
    return this.behavior(taskId, worker);
  }
}

describe('Despacho para executores', () => {
  test('agente que conclui pela CLI: sucesso, custo registrado e limites repassados', async () => {
    const q = new TaskQueue({ dbPath: ':memory:', agents, limits: limits() });
    const t = q.submit({ agent: 'offer-hunter', type: 'offer.mine', title: 'Minerar TESTE' }, 'luis');
    const ex = new TestExecutor(q, (id, w) => {
      q.complete(id, w, { summary: 'Mineração de teste concluída', status: 'done' });
      return { status: 'done', exitCode: 0, output: 'ok', costUsd: 0.05, turns: 4 };
    });
    const r = await dispatchOnce(q, agents, ex, { workerId: 'w1', limits: limits(), timeoutMs: 60_000 });
    assert.deepEqual(r.succeeded, [t.id]);
    assert.equal(r.costUsd, 0.05);
    const call = ex.calls[0];
    assert.equal(call?.agent, 'offer-hunter');
    assert.equal(call?.opts.maxBudgetUsd, 1);
    assert.ok(call?.opts.allowedTools?.includes('Bash(npm run me -- *)'));
    assert.match(call?.prompt ?? '', /tasks complete/);
    assert.equal(q.usageSummary(q.dayStartIso())[0]?.costUsd, 0.05);
    q.close();
  });

  test('entrega com revisor conta como sucesso e o próximo despacho aciona o revisor', async () => {
    const q = new TaskQueue({ dbPath: ':memory:', agents, limits: limits() });
    const t = q.submit(
      {
        agent: 'product-developer',
        type: 'product.component',
        title: 'Componente TESTE',
        reviewer: 'auditor',
      },
      'luis',
    );
    const ex = new TestExecutor(q, (id, w) => {
      q.complete(id, w, { summary: 'Componente de teste entregue', status: 'done' });
      return { status: 'done', exitCode: 0, output: 'ok', costUsd: 0.01, turns: 2 };
    });
    const r = await dispatchOnce(q, agents, ex, { workerId: 'w1', limits: limits(), timeoutMs: 60_000 });
    assert.deepEqual(r.succeeded, [t.id]);
    assert.equal(q.get(t.id).status, 'in_review');
    await dispatchOnce(q, agents, ex, { workerId: 'w1', limits: limits(), timeoutMs: 60_000 });
    assert.equal(ex.calls[1]?.agent, 'auditor', 'revisor acionado no despacho seguinte');
    q.close();
  });

  test('corte pela sobra do teto diário devolve a tarefa sem gastar tentativa', async () => {
    const lim = limits((l) => {
      l.execution.dailyBudgetUsd = 1.2;
    });
    const q = new TaskQueue({ dbPath: ':memory:', agents, limits: lim });
    const done = q.submit({ agent: 'offer-hunter', type: 'offer.mine', title: 'Minerar TESTE A' }, 'luis');
    q.recordUsage(done.id, { executor: 'x', costUsd: 1, turns: 1, durationMs: 1, outcome: 'succeeded' });
    const t = q.submit({ agent: 'copywriter', type: 'copy.ad', title: 'Anúncio TESTE' }, 'luis');
    const ex = new TestExecutor(q, () => ({
      status: 'failed',
      exitCode: 1,
      output: '[error_max_budget_usd] {"total_cost_usd":0.2}',
      costUsd: 0.2,
    }));
    const r = await dispatchOnce(q, agents, ex, {
      workerId: 'w1',
      limits: lim,
      timeoutMs: 60_000,
      agents: ['copywriter'],
    });
    assert.deepEqual(r.released, [t.id]);
    assert.match(r.stoppedBy ?? '', /teto diário/);
    assert.equal(q.get(t.id).attempts, 0, 'tentativa devolvida');
    q.close();
  });

  test('executor terminou sem resultado registrado: falha com nova tentativa', async () => {
    const q = new TaskQueue({ dbPath: ':memory:', agents, limits: limits() });
    const t = q.submit({ agent: 'copywriter', type: 'copy.ad', title: 'Anúncio TESTE' }, 'luis');
    const ex = new TestExecutor(q, () => ({
      status: 'done',
      exitCode: 0,
      output: 'falei mas não registrei',
    }));
    const r = await dispatchOnce(q, agents, ex, { workerId: 'w1', limits: limits(), timeoutMs: 60_000 });
    assert.deepEqual(r.failed, [t.id]);
    const after = q.get(t.id);
    assert.equal(after.status, 'ready');
    assert.match(after.lastError ?? '', /sem registrar o resultado/);
    q.close();
  });

  test('aguardando pessoa no executor não gera nova tentativa automática', async () => {
    const q = new TaskQueue({ dbPath: ':memory:', agents, limits: limits() });
    const t = q.submit({ agent: 'designer', type: 'design.ui', title: 'Tela TESTE' }, 'luis');
    const ex = new TestExecutor(q, () => ({ status: 'needs_person', exitCode: 3, output: '' }));
    await dispatchOnce(q, agents, ex, { workerId: 'w1', limits: limits(), timeoutMs: 60_000 });
    assert.equal(q.get(t.id).status, 'failed');
    q.close();
  });

  test('pausa, teto diário de IA e limite de execuções por agente impedem novas execuções', async () => {
    const q = new TaskQueue({ dbPath: ':memory:', agents, limits: limits() });
    const t = q.submit({ agent: 'auditor', type: 'audit.data', title: 'Auditar TESTE' }, 'luis');
    const ex = new TestExecutor(q, (id, w) => {
      q.complete(id, w, { summary: 'auditoria de teste', status: 'done' });
      return { status: 'done', exitCode: 0, output: '', costUsd: 5, turns: 1 };
    });
    q.pause('luis', 'teste de pausa');
    assert.equal(
      (await dispatchOnce(q, agents, ex, { workerId: 'w', limits: limits(), timeoutMs: 1000 })).paused,
      true,
    );
    q.resume('luis');
    await dispatchOnce(q, agents, ex, { workerId: 'w', limits: limits(), timeoutMs: 1000 });
    assert.equal(q.get(t.id).status, 'succeeded');
    q.submit({ agent: 'auditor', type: 'audit.data', title: 'Auditar TESTE 2' }, 'luis');
    const r = await dispatchOnce(q, agents, ex, { workerId: 'w', limits: limits(), timeoutMs: 1000 });
    assert.match(r.stoppedBy ?? '', /teto diário/);
    assert.equal(r.claimed, 0);
    const r2 = await dispatchOnce(q, agents, ex, {
      workerId: 'w',
      agents: ['auditor'],
      limits: limits((l) => {
        l.execution.dailyBudgetUsd = 100;
        l.execution.maxRunsPerAgentPerDay = 1;
      }),
      timeoutMs: 1000,
    });
    assert.match(r2.stoppedBy ?? '', /limite diário de execuções/);
    q.close();
  });

  test('paralelo divide o teto restante entre as execuções', async () => {
    const q = new TaskQueue({ dbPath: ':memory:', agents, limits: limits() });
    q.submit({ agent: 'offer-hunter', type: 'offer.mine', title: 'Minerar A TESTE' }, 'luis');
    q.submit({ agent: 'copywriter', type: 'copy.ad', title: 'Anúncio B TESTE' }, 'luis');
    const ex = new TestExecutor(q, (id, w) => {
      q.complete(id, w, { summary: 'execução paralela de teste', status: 'done' });
      return { status: 'done', exitCode: 0, output: '', costUsd: 0.01, turns: 1 };
    });
    const l = limits((x) => {
      x.execution.dailyBudgetUsd = 1;
    });
    const r = await dispatchOnce(q, agents, ex, {
      workerId: 'w',
      limits: l,
      timeoutMs: 1000,
      limit: 2,
      parallel: true,
    });
    assert.equal(r.succeeded.length, 2);
    assert.ok(ex.calls.every((c) => c.opts.maxBudgetUsd === 0.5));
    q.close();
  });
});

describe('Limite de uso do provedor', () => {
  test('tarefa volta à fila sem gastar tentativa e o ciclo para', async () => {
    const q = new TaskQueue({ dbPath: ':memory:', agents, limits: limits() });
    const a = q.submit({ agent: 'offer-hunter', type: 'offer.mine', title: 'Minerar LIMITE TESTE' }, 'luis');
    const b = q.submit({ agent: 'copywriter', type: 'copy.ad', title: 'Anúncio LIMITE TESTE' }, 'luis');
    const ex = new TestExecutor(q, () => ({
      status: 'rate_limited',
      exitCode: 1,
      output: "You've hit your 5-hour limit",
    }));
    const r = await dispatchOnce(q, agents, ex, {
      workerId: 'w',
      limits: limits(),
      timeoutMs: 1000,
      limit: 2,
    });
    assert.equal(ex.calls.length, 1, 'segunda tarefa não é enviada depois do limite');
    assert.deepEqual(r.released.sort(), [a.id, b.id].sort());
    assert.match(r.stoppedBy ?? '', /limite de uso/);
    for (const id of [a.id, b.id]) {
      const t = q.get(id);
      assert.equal(t.status, 'ready');
      assert.equal(t.attempts, 0, 'tentativa não consumida');
      assert.ok(t.runAfter);
    }
    q.close();
  });
  test('mensagem de limite do Claude Code vira rate_limited', () => {
    const r = ClaudeCodeExecutor.parse(
      1,
      JSON.stringify({
        subtype: 'success',
        is_error: true,
        result: "You've hit your 5-hour limit · resets 4am",
      }),
      '',
    );
    assert.equal(r.status, 'rate_limited');
  });
});

describe('ClaudeCodeExecutor (sem chamar o Claude)', () => {
  test('argumentos: agente, JSON, sem prompts de permissão, teto de custo e ferramentas listadas', () => {
    const a = ClaudeCodeExecutor.args('offer-hunter', {
      timeoutMs: 1,
      maxBudgetUsd: 0.5,
      allowedTools: ['Read', 'Bash(npm run me -- *)'],
    });
    assert.deepEqual(a.slice(0, 7), [
      '-p',
      '--agent',
      'offer-hunter',
      '--output-format',
      'json',
      '--permission-prompts',
      'none',
    ]);
    assert.ok(!a.some((x) => /dangerously|bypassPermissions/.test(x)), 'nunca modo irrestrito');
    assert.deepEqual(a.slice(-4), [
      '--max-budget-usd',
      '0.5',
      '--allowedTools',
      'Read,Bash(npm run me -- *)',
    ]);
  });
  test('interpreta a saída JSON, inclusive erro e limite de custo', () => {
    const ok = ClaudeCodeExecutor.parse(
      0,
      JSON.stringify({
        type: 'result',
        subtype: 'success',
        is_error: false,
        result: 'feito',
        total_cost_usd: 0.031,
        num_turns: 5,
      }),
      '',
    );
    assert.deepEqual([ok.status, ok.costUsd, ok.turns, ok.output], ['done', 0.031, 5, 'feito']);
    const budget = ClaudeCodeExecutor.parse(
      1,
      JSON.stringify({ subtype: 'error_max_budget_usd', is_error: true, total_cost_usd: 0.5 }),
      '',
    );
    assert.equal(budget.status, 'failed');
    assert.match(budget.output, /error_max_budget_usd/);
    assert.equal(ClaudeCodeExecutor.parse(124, '', '').status, 'timed_out');
    assert.equal(ClaudeCodeExecutor.parse(0, 'não é json', '').status, 'failed');
  });
  test('executável ausente: indisponível, sem execução', async () => {
    const ex = new ClaudeCodeExecutor({
      claudePath: path.join(os.tmpdir(), 'nao-existe-claude.exe'),
      cwd: root,
    });
    assert.equal((await ex.isAvailable()).available, false);
    assert.equal((await ex.run('offer-hunter', 'x', { timeoutMs: 1000 })).status, 'unreachable');
  });
  test('--version sozinho não conta como login; só loggedIn é lido', async () => {
    // Arquivo existente qualquer; as respostas do Claude são simuladas, nada é executado.
    const fake = (version: { code: number; out: string }, auth: { code: number; out: string }) => {
      class Fake extends ClaudeCodeExecutor {
        protected override probe(args: string[]) {
          return Promise.resolve(args[0] === '--version' ? version : auth);
        }
      }
      return new Fake({ claudePath: path.join(root, 'package.json'), cwd: root }).isAvailable();
    };
    const v = { code: 0, out: '2.1.314 (Claude Code)\n' };
    const loggedOut = await fake(v, { code: 1, out: '{"loggedIn": false, "authMethod": "none"}' });
    assert.equal(loggedOut.available, false);
    assert.equal(loggedOut.installed, true);
    assert.equal(loggedOut.loggedIn, false);
    assert.match(loggedOut.detail, /sem login/);
    const secret = '{"loggedIn": true, "email": "pessoa@example.com", "orgName": "Org X"}';
    const loggedIn = await fake(v, { code: 0, out: secret });
    assert.equal(loggedIn.available, true);
    assert.match(loggedIn.detail, /login confirmado · invocação não comprovada/);
    assert.doesNotMatch(JSON.stringify(loggedIn), /pessoa@|Org X/);
    const unknown = await fake(v, { code: 0, out: 'Logged in' });
    assert.equal(unknown.available, false);
    assert.equal(unknown.loggedIn, null);
    const broken = await fake({ code: 1, out: '' }, { code: 0, out: '{"loggedIn": true}' });
    assert.equal(broken.available, false);
    assert.equal(broken.installed, false);
  });
});

describe('OpenBot: preparação e instalação dos agentes', () => {
  test('gera AGENTS.md e skills por agente e instala só em workspaces encontrados', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'me-openbot-'));
    const prepared = path.join(tmp, 'prepared');
    const ws = path.join(tmp, 'workspaces');
    const { files } = prepareOpenBot(agents, { rootDir: root, outDir: prepared });
    assert.equal(files.filter((f) => f.endsWith('AGENTS.md')).length, 12);
    assert.ok(
      fs.readFileSync(path.join(prepared, 'CRIAR-AGENTES.md'), 'utf8').includes('MoneyEngine Offer Hunter'),
    );
    const found = parseOpenBotList(
      JSON.stringify({
        ok: true,
        agents: [
          { id: 'agent-1', name: 'MoneyEngine Offer Hunter' },
          { id: 'agent-9', name: 'Outro projeto' },
        ],
      }),
    );
    const matches = matchOpenBotAgents(agents, found);
    assert.equal(matches.find((m) => m.agentId === 'offer-hunter')?.openbotId, 'agent-1');
    assert.equal(matches.filter((m) => m.openbotId).length, 1, 'agente de outro projeto ignorado');
    fs.mkdirSync(path.join(ws, 'agent-1'), { recursive: true });
    const dry = installOpenBot(agents, matches, { preparedDir: prepared, workspacesDir: ws, apply: false });
    assert.equal(dry.find((r) => r.agentId === 'offer-hunter')?.action, 'instalaria AGENTS.md e skills');
    assert.ok(!fs.existsSync(path.join(ws, 'agent-1', 'AGENTS.md')), 'simulação não escreve');
    installOpenBot(agents, matches, { preparedDir: prepared, workspacesDir: ws, apply: true });
    assert.ok(fs.existsSync(path.join(ws, 'agent-1', '.claude', 'skills', 'moneyengine-tasks', 'SKILL.md')));
    // AGENTS.md escrito por outra pessoa nunca é sobrescrito
    fs.writeFileSync(path.join(ws, 'agent-1', 'AGENTS.md'), 'instruções do Luis');
    assert.throws(
      () => installOpenBot(agents, matches, { preparedDir: prepared, workspacesDir: ws, apply: true }),
      /não foi gerado pelo MoneyEngine/,
    );
  });
  test('lista de agentes do CLI simulado', async () => {
    const r = await new OpenBotExecutor({
      cliPath: path.join(import.meta.dirname, 'fake-openbot-cli.mjs'),
    }).listAgents();
    assert.equal(r.ok, true);
    assert.equal(parseOpenBotList(r.out).length, 2);
  });
});
