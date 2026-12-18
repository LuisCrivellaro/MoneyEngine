import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import {
  ConflictError,
  findRootDir,
  PermissionDeniedError,
  parseLimits,
  ValidationError,
} from '../../shared/src/index.ts';
import {
  AgentRegistry,
  checkRoutines,
  checkToolUse,
  errorPattern,
  loadRoutines,
  loadWorkflows,
  parseRoutines,
  periodKeys,
  planRoutine,
  planWorkflow,
  STATUS_LABELS,
  scanImprovements,
  TASK_STATUSES,
  TaskQueue,
  taskEnvelope,
  workflowRunStatus,
} from '../src/index.ts';

const root = findRootDir();
const agents = AgentRegistry.load(root);
const workflows = loadWorkflows(root, agents);
const rawLimits = () => JSON.parse(fs.readFileSync(path.join(root, 'configs', 'operation.json'), 'utf8'));

function setup(dbPath = ':memory:', start = '2026-12-14T12:00:00Z') {
  const clock = { t: new Date(start).getTime() };
  const q = new TaskQueue({ dbPath, agents, limits: parseLimits(rawLimits()), now: () => new Date(clock.t) });
  return { q, advance: (s: number) => (clock.t += s * 1000), clock };
}

const research = { agent: 'market-researcher', type: 'market.research', title: 'Pesquisar nicho X' };

describe('Estados da Etapa 05', () => {
  test('todos os estados têm nome em português, incluindo revisão e pausa', () => {
    for (const s of TASK_STATUSES) assert.ok(STATUS_LABELS[s], s);
    assert.equal(STATUS_LABELS.in_review, 'Em revisão');
    assert.equal(STATUS_LABELS.paused, 'Pausada');
    assert.equal(STATUS_LABELS.pending, 'Aguardando dependência');
  });
});

describe('Revisão por outro agente', () => {
  test('entrega vai para revisão; só depois de aceita libera a dependente', () => {
    const { q } = setup();
    const build = q.submit(
      { agent: 'product-developer', type: 'product.component', title: 'Componente X', reviewer: 'auditor' },
      'luis',
    );
    const next = q.submit({ ...research, dependsOn: [build.id] }, 'luis');
    const [t] = q.claim('w1', { agents: ['product-developer'] });
    assert.equal(
      q.complete(t?.id ?? '', 'w1', { summary: 'feito e testado', status: 'done' }).status,
      'in_review',
    );
    assert.equal(q.get(next.id).status, 'pending', 'dependente espera a revisão');
    assert.throws(
      () => q.review(build.id, 'product-developer', 'accept', 'eu mesmo aprovo'),
      PermissionDeniedError,
    );
    assert.throws(
      () => q.review(build.id, 'copywriter', 'accept', 'não sou o revisor'),
      PermissionDeniedError,
    );
    assert.equal(q.review(build.id, 'auditor', 'accept', 'testes conferidos').status, 'succeeded');
    assert.equal(q.get(next.id).status, 'ready');
    q.close();
  });

  test('revisão recusada volta para a fila com o motivo; sem tentativas, falha e bloqueia dependentes', () => {
    const { q } = setup();
    const t0 = q.submit(
      {
        agent: 'creative-producer',
        type: 'creative.image',
        title: 'Criativo X',
        reviewer: 'designer',
        maxAttempts: 2,
      },
      'luis',
    );
    const dep = q.submit({ ...research, dependsOn: [t0.id] }, 'luis');
    for (let i = 0; i < 2; i++) {
      const [t] = q.claim(`w${i}`, { agents: ['creative-producer'] });
      q.complete(t?.id ?? '', `w${i}`, { summary: 'criativo entregue', status: 'done' });
      const r = q.review(t0.id, 'designer', 'reject', 'contraste abaixo de AA no CTA');
      if (i === 0) {
        assert.equal(r.status, 'ready');
        assert.match(r.lastError ?? '', /contraste/);
      } else assert.equal(r.status, 'failed');
    }
    assert.equal(q.get(dep.id).status, 'blocked');
    q.close();
  });

  test('agente não pode ser revisor da própria tarefa', () => {
    const { q } = setup();
    assert.throws(() => q.submit({ ...research, reviewer: 'market-researcher' }, 'luis'), ValidationError);
    assert.throws(() => q.submit({ ...research, reviewer: 'fantasma' }, 'luis'), ValidationError);
    q.close();
  });
});

describe('Pausa e retomada de tarefa', () => {
  test('tarefa pausada não é reservada; retomada recalcula o estado', () => {
    const { q } = setup();
    const t = q.submit(research, 'luis');
    assert.throws(() => q.pauseTask(t.id, 'copywriter', 'quero pausar'), PermissionDeniedError);
    assert.equal(q.pauseTask(t.id, 'orchestrator', 'aguardar decisão de nicho').status, 'paused');
    assert.equal(q.claim('w', { agents: ['market-researcher'] }).length, 0);
    assert.throws(() => q.resumeTask(t.id, 'auditor'), PermissionDeniedError);
    assert.equal(q.resumeTask(t.id, 'luis').status, 'ready');
    assert.equal(q.claim('w', { agents: ['market-researcher'] }).length, 1);
    assert.throws(() => q.pauseTask(t.id, 'luis', 'pausar em execução'), ConflictError);
    q.close();
  });

  test('pausa preserva a aprovação pendente', () => {
    const { q } = setup();
    const t = q.submit({ ...research, sensitiveActions: ['publish'] }, 'luis');
    assert.equal(t.status, 'awaiting_approval');
    q.pauseTask(t.id, 'luis', 'rever depois');
    assert.equal(q.resumeTask(t.id, 'luis').status, 'awaiting_approval');
    q.close();
  });
});

describe('Controle de autonomia', () => {
  test('nível 3 é recusado mesmo pedindo aprovação; nível 2 exige aprovação', () => {
    const { q } = setup();
    for (const a of [
      'move_money',
      'refund',
      'delete_data',
      'change_permissions',
      'change_finance_rules',
      'disable_security',
    ])
      assert.throws(
        () =>
          q.submit(
            { ...research, title: `Tentativa ${a}`, sensitiveActions: [a], requiresApproval: true },
            'luis',
          ),
        PermissionDeniedError,
        a,
      );
    for (const a of [
      'publish',
      'spend_money',
      'change_price',
      'activate_integration',
      'deploy',
      'send_email',
    ]) {
      const t = q.submit({ ...research, title: `Ação ${a}`, sensitiveActions: [a] }, 'luis');
      assert.equal(t.status, 'awaiting_approval', a);
    }
    assert.throws(
      () => q.approve(q.list({ status: 'awaiting_approval' })[0]?.id ?? '', 'orchestrator'),
      PermissionDeniedError,
    );
    q.close();
  });

  test('configuração: uma ação não pode estar nos níveis 2 e 3 ao mesmo tempo', () => {
    const raw = rawLimits();
    raw.approval.restrictedActions.push('publish');
    assert.throws(() => parseLimits(raw), /nível 2 e 3/);
  });

  test('nenhum agente escreve em permissões, guarda, limites ou núcleo, mesmo com escopo amplo', () => {
    const protectedFiles = [
      'configs/operation.json',
      'configs/finance-policy.json',
      'agents/auditor/agent.json',
      '.claude/settings.json',
      'packages/core/src/queue.ts',
      'packages/cli/src/guard.ts',
      'packages/shared/src/config.ts',
      'package.json',
      '.mcp.json',
    ];
    for (const a of agents.list()) {
      for (const scope of a.permissions.repoWrite)
        assert.ok(!/^(configs|agents|\.claude|\.env|tests)(\/|$)/.test(scope), `${a.id} escreve em ${scope}`);
      for (const file of protectedFiles)
        assert.equal(checkToolUse(a, 'Write', { file_path: file }, root).allow, false, `${a.id} → ${file}`);
    }
    const dev = agents.get('product-developer');
    assert.equal(
      checkToolUse(dev, 'Write', { file_path: 'packages/novo-componente/src/index.ts' }, root).allow,
      true,
    );
    assert.equal(checkToolUse(dev, 'Write', { file_path: 'products/x/src/app.ts' }, root).allow, true);
  });
});

describe('Envelope do protocolo', () => {
  test('tarefa expõe os campos do protocolo com custo realizado e bloqueios', () => {
    const { q } = setup();
    const dep = q.submit(research, 'luis');
    const t = q.submit(
      {
        agent: 'financial-analyst',
        type: 'finance.viability',
        title: 'Viabilidade X',
        productId: 'produto-x',
        dependsOn: [dep.id],
        inputs: { objective: 'Calcular viabilidade', context: 'nicho X', files: ['products/x/README.md'] },
        expectedResult: 'Cenários',
        acceptanceCriteria: ['premissas explícitas'],
        estimatedCostCents: 0,
      },
      'luis',
    );
    const env = taskEnvelope(t, q.events(t.id), STATUS_LABELS, (d) => q.get(d).status);
    const fields = [
      'id',
      'requester',
      'owner',
      'product',
      'objective',
      'priority',
      'context',
      'files',
      'dependencies',
      'expectedResult',
      'acceptanceCriteria',
      'status',
      'history',
      'estimatedCostCents',
      'actualCostUsd',
      'approval',
      'blockers',
      'nextAction',
    ];
    for (const f of fields) assert.ok(f in env, f);
    assert.equal(env.requester, 'luis');
    assert.equal(env.owner, 'financial-analyst');
    assert.deepEqual(env.files, ['products/x/README.md']);
    assert.equal(env.actualCostUsd, null, 'sem execução, custo não informado (nunca zero inventado)');
    assert.match(env.blockers.join(' '), /Pendente|dependência/);
    const [r] = q.claim('w', { agents: ['market-researcher'] });
    q.recordUsage(r?.id ?? '', {
      executor: 'x',
      costUsd: 0.25,
      turns: 3,
      durationMs: 1000,
      outcome: 'succeeded',
    });
    const e2 = taskEnvelope(q.get(dep.id), q.events(dep.id), STATUS_LABELS, (d) => q.get(d).status);
    assert.equal(e2.actualCostUsd, 0.25);
    assert.equal(e2.runs, 1);
    q.close();
  });
});

describe('Workflows da Etapa 05', () => {
  test('os 9 workflows pedidos existem e seguem a ordem dos departamentos', () => {
    const flow = (id: string) => workflows.find((w) => w.id === id)?.steps.map((s) => s.agent);
    assert.deepEqual(flow('offer-mining'), [
      'offer-hunter',
      'market-researcher',
      'financial-analyst',
      'auditor',
      'orchestrator',
      'orchestrator',
    ]);
    assert.deepEqual(flow('product-development'), [
      'product-developer',
      'designer',
      'financial-analyst',
      'product-developer',
      'auditor',
      'orchestrator',
    ]);
    assert.deepEqual(flow('funnel-creation')?.slice(0, 6), [
      'market-researcher',
      'copywriter',
      'designer',
      'product-developer',
      'financial-analyst',
      'auditor',
    ]);
    assert.deepEqual(flow('creative-production'), [
      'market-researcher',
      'copywriter',
      'creative-producer',
      'creative-producer',
      'traffic-manager',
      'auditor',
    ]);
    assert.deepEqual(flow('campaign-management'), [
      'financial-analyst',
      'traffic-manager',
      'creative-producer',
      'auditor',
      'orchestrator',
    ]);
    assert.deepEqual(flow('organic-growth')?.slice(0, 5), [
      'organic-growth',
      'copywriter',
      'creative-producer',
      'auditor',
      'orchestrator',
    ]);
    for (const id of ['sales', 'financial-analysis', 'continuous-improvement']) assert.ok(flow(id), id);
  });

  test('o que publica, gasta ou ativa integração termina em aprovação do Luis', () => {
    for (const w of workflows)
      for (const s of w.steps)
        if (s.sensitiveActions.some((a) => ['publish', 'spend_money', 'activate_integration'].includes(a)))
          assert.equal(s.agent, 'orchestrator', `${w.id}/${s.key}`);
    const q = setup().q;
    const wf = workflows.find((w) => w.id === 'campaign-management');
    assert.ok(wf);
    const plan = planWorkflow(q, wf, { params: { produto: 'x', plataforma: 'meta' }, createdBy: 'luis' });
    const last = plan.tasks.at(-1);
    assert.match(last?.approvalReason ?? '', /spend_money/);
    q.close();
  });

  test('roteiro do teste integrado: 17 etapas, 12 agentes, nenhuma ação sensível', () => {
    const wf = workflows.find((w) => w.id === 'e2e-drill');
    assert.ok(wf);
    assert.equal(wf.steps.length, 17);
    assert.equal(new Set(wf.steps.map((s) => s.agent)).size, 12);
    assert.ok(wf.steps.every((s) => s.sensitiveActions.length === 0 && !s.requiresApproval));
    const { q } = setup();
    const run = planWorkflow(q, wf, { params: { tema: 'teste' }, createdBy: 'luis', runId: 'run_e2e' });
    const st = workflowRunStatus(q, 'run_e2e');
    assert.equal(st.total, 17);
    assert.equal(st.steps.filter((s) => s.status === 'ready').length, 1);
    assert.equal(q.get(run.tasks[6]?.id ?? '').reviewer, 'auditor', 'funcionalidade revisada pelo Auditor');
    // Entrega declarada parcial pelo agente segue o fluxo, mas aparece como parcial (reauditoria de 18/12/2026).
    const first = run.tasks[0];
    assert.ok(first);
    const [claimed] = q.claim('w-parcial', { agents: [first.agent], runId: 'run_e2e' });
    assert.equal(claimed?.id, first.id);
    q.complete(first.id, 'w-parcial', { status: 'partial', summary: 'faltou medir' });
    const after = workflowRunStatus(q, 'run_e2e');
    assert.equal(after.done, 1);
    assert.equal(after.partial, 1);
    assert.equal(after.steps.find((s) => s.taskId === first.id)?.partial, true);
    assert.ok(q.events(first.id).some((e) => /entrega parcial/.test(e.message ?? '')));
    q.close();
  });
});

describe('Rotinas', () => {
  const cfg = loadRoutines(root, agents, workflows);
  const on = (id: string) => ({
    ...cfg,
    routines: cfg.routines.map((r) => (r.id === id ? { ...r, enabled: true } : r)),
  });

  test('todas nascem desligadas e validam contra agentes e workflows', () => {
    assert.ok(cfg.routines.length >= 10);
    assert.ok(cfg.routines.every((r) => !r.enabled));
    const cadences = new Set(cfg.routines.map((r) => r.cadence));
    assert.deepEqual([...cadences].sort(), ['daily', 'monthly', 'weekly']);
    assert.throws(
      () =>
        parseRoutines(
          {
            timezone: 'America/Sao_Paulo',
            routines: [
              {
                id: 'x',
                name: 'x',
                cadence: 'daily',
                at: '25:00',
                description: 'descrição longa',
                workflow: 'offer-mining',
                params: {},
              },
            ],
          },
          agents,
          workflows,
        ),
      ValidationError,
    );
  });

  test('chaves de período no fuso de São Paulo', () => {
    // 2026-12-14T02:00Z = 13/12 23:00 em São Paulo
    assert.deepEqual(periodKeys('daily', new Date('2026-12-14T02:00:00Z'), 'America/Sao_Paulo'), {
      period: '2026-12-13',
      previousPeriod: '2026-12-12',
    });
    assert.equal(
      periodKeys('weekly', new Date('2026-12-14T15:00:00Z'), 'America/Sao_Paulo').period,
      '2026-W51',
    );
    assert.deepEqual(periodKeys('monthly', new Date('2026-01-10T15:00:00Z'), 'America/Sao_Paulo'), {
      period: '2026-01',
      previousPeriod: '2025-12',
    });
  });

  test('vence no horário, planeja uma vez por período e pula integração desconectada', () => {
    const { q } = setup();
    const c = on('daily-problems'); // 18:00
    const before = new Date('2026-12-14T19:00:00Z'); // 16:00 SP
    const after = new Date('2026-12-14T21:30:00Z'); // 18:30 SP
    const find = (now: Date, conf = c) =>
      checkRoutines(conf, q, now, () => false).find((x) => x.routine.id === 'daily-problems');
    assert.equal(find(before)?.due, false);
    assert.equal(find(after)?.due, true);
    const r = c.routines.find((x) => x.id === 'daily-problems');
    assert.ok(r);
    const p1 = planRoutine(q, c, r, workflows, after);
    const p2 = planRoutine(q, c, r, workflows, after);
    assert.equal(p1.tasks[0]?.id, p2.tasks[0]?.id, 'idempotente no período');
    assert.equal(find(after)?.due, false);
    assert.match(find(after)?.reason ?? '', /já planejada/);
    const sales = checkRoutines(on('daily-sales'), q, after, () => false).find(
      (x) => x.routine.id === 'daily-sales',
    );
    assert.match(sales?.reason ?? '', /hotmart/);
    q.close();
  });

  test('rotina de workflow usa o período anterior nos parâmetros', () => {
    const { q } = setup();
    const c = on('weekly-finance');
    const r = c.routines.find((x) => x.id === 'weekly-finance');
    assert.ok(r);
    const p = planRoutine(q, c, r, workflows, new Date('2026-12-14T15:00:00Z'));
    assert.equal(p.tasks.length, 5);
    assert.match(p.tasks[0]?.title ?? '', /2026-W50/);
    assert.equal(p.tasks[0]?.createdBy, 'system');
    q.close();
  });
});

describe('Interrupção, retomada e recuperação', () => {
  test('estado sobrevive ao fechamento do processo e lease vencido volta para a fila', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'me-orq-'));
    const db = path.join(dir, 'fila.db');
    const s1 = setup(db);
    const wf = workflows.find((w) => w.id === 'offer-mining');
    assert.ok(wf);
    planWorkflow(s1.q, wf, {
      params: { nicho: 'teste', mercado: 'BR' },
      createdBy: 'luis',
      runId: 'run_int',
    });
    const [t] = s1.q.claim('worker-que-caiu', { agents: ['offer-hunter'] });
    assert.equal(t?.status, 'running');
    s1.q.close(); // "o computador desligou"
    const s2 = setup(db, '2026-12-14T13:00:00Z'); // uma hora depois
    assert.equal(workflowRunStatus(s2.q, 'run_int').total, 6, 'nada se perdeu');
    const rec = s2.q.recoverExpiredLeases();
    assert.equal(rec.length, 1);
    assert.equal(rec[0]?.status, 'ready');
    assert.match(rec[0]?.lastError ?? '', /Lease expirado/);
    const again = planWorkflow(s2.q, wf, {
      params: { nicho: 'teste', mercado: 'BR' },
      createdBy: 'luis',
      runId: 'run_int',
    });
    assert.equal(again.tasks[0]?.id, t?.id, 'replanejar o mesmo run não duplica');
    s2.q.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('Melhoria contínua', () => {
  test('agrupa erros recorrentes e aponta tarefas paradas', () => {
    const { q, advance } = setup();
    for (let i = 0; i < 3; i++) {
      const t = q.submit({ ...research, title: `Pesquisa ${i}`, maxAttempts: 1 }, 'luis');
      const [c] = q.claim(`w${i}`, { agents: ['market-researcher'] });
      q.fail(c?.id ?? t.id, `w${i}`, `Timeout após ${100 + i}s na tarefa ${t.id}`);
    }
    q.submit({ ...research, title: 'Publicar X', sensitiveActions: ['publish'] }, 'luis');
    advance(50 * 3600);
    const scan = scanImprovements(q, '2026-12-01T00:00:00Z', new Date('2026-12-16T15:00:00Z'));
    assert.equal(scan.recurringErrors[0]?.count, 3);
    assert.ok(scan.findings.some((f) => /Erro recorrente/.test(f)));
    assert.ok(scan.stuck.some((s) => s.status === 'awaiting_approval'));
    assert.ok(scan.hypotheses.every((h) => h.startsWith('HIPÓTESE')));
    assert.equal(errorPattern('Erro em tsk_abc123 após 30s'), 'Erro em <tarefa> após Ns');
    q.close();
  });
});

describe('Quem abre workflows', () => {
  test('Orchestrator abre workflow oficial; outro agente não; tarefa avulsa de agente segue exigindo mãe', () => {
    const { q } = setup();
    const wf = workflows.find((w) => w.id === 'e2e-drill');
    assert.ok(wf);
    const run = planWorkflow(q, wf, { params: { tema: 't' }, createdBy: 'orchestrator', runId: 'run_orq' });
    assert.equal(run.tasks.length, 17);
    assert.ok(run.tasks.every((t) => t.createdBy === 'orchestrator'));
    assert.throws(
      () => planWorkflow(q, wf, { params: { tema: 't' }, createdBy: 'copywriter', runId: 'run_x' }),
      (e: unknown) => e instanceof ValidationError || e instanceof PermissionDeniedError,
    );
    assert.throws(() => q.submit(research, 'orchestrator'), /parentId/);
    q.close();
  });
});

describe('Tarefa de revisão automática', () => {
  test('entrega em revisão abre uma tarefa para o agente revisor, uma vez por tentativa', () => {
    const { q } = setup();
    const t0 = q.submit(
      { agent: 'creative-producer', type: 'creative.image', title: 'Criativo Y', reviewer: 'designer' },
      'luis',
    );
    const deliver = (w: string) => {
      const [t] = q.claim(w, { agents: ['creative-producer'] });
      q.complete(t?.id ?? '', w, { summary: 'entregue', status: 'done' });
    };
    deliver('w1');
    const [rv] = q.ensureReviewTasks();
    assert.equal(rv?.agent, 'designer');
    assert.equal(rv?.type, 'design.review');
    assert.equal(rv?.parentId, t0.id);
    assert.match(String(rv?.inputs.objective), /tasks review/);
    assert.equal(q.ensureReviewTasks().length, 0, 'idempotente');
    q.review(t0.id, 'designer', 'reject', 'falta versão 9:16');
    deliver('w2');
    assert.equal(q.ensureReviewTasks().length, 1, 'nova entrega, nova revisão');
    q.close();
  });
});

describe('Reenfileirar depois de falha', () => {
  test('requeue pelo Luis desbloqueia a cadeia de dependentes; bloqueio por recusa continua', () => {
    const { q } = setup();
    const a = q.submit({ ...research, title: 'Tarefa A', maxAttempts: 1 }, 'luis');
    const b = q.submit({ ...research, title: 'Tarefa B', dependsOn: [a.id] }, 'luis');
    const c = q.submit({ ...research, title: 'Tarefa C', dependsOn: [b.id] }, 'luis');
    const [t] = q.claim('w', { agents: ['market-researcher'] });
    q.fail(t?.id ?? '', 'w', 'arquivo de entrada ausente', { retryable: false });
    assert.equal(q.get(c.id).status, 'blocked');
    assert.throws(() => q.requeue(a.id, 'orchestrator', 'tentar de novo'), PermissionDeniedError);
    q.requeue(a.id, 'luis', 'entrada corrigida');
    assert.equal(q.get(a.id).status, 'ready');
    assert.equal(q.get(b.id).status, 'pending');
    assert.equal(q.get(c.id).status, 'pending');
    q.close();
  });
});
