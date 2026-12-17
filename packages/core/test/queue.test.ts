import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import {
  ConflictError,
  findRootDir,
  LimitExceededError,
  PermissionDeniedError,
  parseLimits,
  ValidationError,
} from '../../shared/src/index.ts';
import {
  AgentRegistry,
  NonRetryableError,
  parseWorkflow,
  planWorkflow,
  runOnce,
  TaskQueue,
} from '../src/index.ts';

const root = findRootDir();
const agents = AgentRegistry.load(root);
const baseLimits = () => JSON.parse(fs.readFileSync(path.join(root, 'configs', 'operation.json'), 'utf8'));

function setup(overrides: (l: ReturnType<typeof baseLimits>) => void = () => {}, dbPath = ':memory:') {
  const raw = baseLimits();
  overrides(raw);
  const clock = { t: new Date('2026-12-13T12:00:00Z').getTime() };
  const q = new TaskQueue({ dbPath, agents, limits: parseLimits(raw), now: () => new Date(clock.t) });
  const advance = (s: number) => {
    clock.t += s * 1000;
  };
  return { q, advance };
}

const research = { agent: 'market-researcher', type: 'market.research', title: 'Pesquisar nicho X' };

describe('Agentes', () => {
  test('12 agentes válidos, cada tipo de tarefa com um único dono', () => {
    assert.equal(agents.list().length, 12);
    assert.equal(agents.ownerOfTaskType('offer.mine')?.id, 'offer-hunter');
    assert.equal(agents.ownerOfTaskType('finance.report')?.id, 'financial-analyst');
    for (const a of agents.list()) assert.ok(a.permissions.humanApprovalRequiredFor.includes('spend_money'));
  });
});

describe('Fila: criação e validação', () => {
  test('tarefa simples fica pronta; agente/tipo incompatíveis são recusados', () => {
    const { q } = setup();
    const t = q.submit(research, 'luis');
    assert.equal(t.status, 'ready');
    assert.equal(t.approval, 'not_required');
    assert.throws(() => q.submit({ ...research, type: 'offer.mine' }, 'luis'), ValidationError);
    assert.throws(() => q.submit({ ...research, agent: 'inexistente' }, 'luis'));
    assert.throws(() => q.submit({ ...research, sensitiveActions: ['hackear'] }, 'luis'), ValidationError);
  });
  test('dependência inexistente é recusada (ciclos impossíveis por construção)', () => {
    const { q } = setup();
    assert.throws(() => q.submit({ ...research, dependsOn: ['tsk_naoexiste'] }, 'luis'));
  });
  test('idempotência: mesma chave devolve a mesma tarefa', () => {
    const { q } = setup();
    const a = q.submit({ ...research, idempotencyKey: 'k1' }, 'luis');
    const b = q.submit({ ...research, idempotencyKey: 'k1' }, 'luis');
    assert.equal(a.id, b.id);
    assert.equal(q.list().length, 1);
  });
});

describe('Fila: aprovação humana', () => {
  test('ação sensível ou custo > 0 exige aprovação; só o Luis aprova', () => {
    const { q } = setup();
    const t = q.submit(
      {
        agent: 'traffic-manager',
        type: 'ads.propose_budget',
        title: 'Ativar campanha',
        sensitiveActions: ['spend_money'],
      },
      'luis',
    );
    assert.equal(t.status, 'awaiting_approval');
    const c = q.submit({ ...research, estimatedCostCents: 1 }, 'luis');
    assert.equal(c.status, 'awaiting_approval');
    assert.equal(q.approvals({ pendingOnly: true }).length, 2);
    assert.throws(() => q.approve(t.id, 'orchestrator'), PermissionDeniedError);
    // Achado A2 (17/12/2026): agente não tira da fila uma decisão que é do Luis.
    assert.throws(() => q.cancel(t.id, 'traffic-manager', 'agente tentando'), PermissionDeniedError);
    assert.equal(q.get(t.id).status, 'awaiting_approval');
    assert.equal(q.approve(t.id, 'luis', 'ok').status, 'ready');
    assert.equal(q.reject(c.id, 'luis', 'caro').status, 'blocked');
    assert.equal(q.approvals({ pendingOnly: true }).length, 0);
    assert.throws(() => q.approve(t.id, 'luis'), ConflictError);
  });
  test('tarefa aguardando aprovação nunca é executada', () => {
    const { q } = setup();
    q.submit({ ...research, requiresApproval: true }, 'luis');
    assert.equal(q.claim('w1', { agents: ['market-researcher'] }).length, 0);
  });
});

describe('Fila: dependências, execução e falhas', () => {
  test('dependente só fica pronta quando a dependência conclui', () => {
    const { q } = setup();
    const a = q.submit(research, 'luis');
    const b = q.submit(
      { agent: 'market-researcher', type: 'offer.validate', title: 'Validar', dependsOn: [a.id] },
      'luis',
    );
    assert.equal(b.status, 'pending');
    const [claimed] = q.claim('w1', { agents: ['market-researcher'], limit: 5 });
    assert.equal(claimed?.id, a.id, 'só a tarefa pronta é reservada');
    q.complete(a.id, 'w1', { nota: 'x' });
    assert.equal(q.get(b.id).status, 'ready');
  });
  test('reserva restrita a uma rodada não pega tarefa pronta de outra rodada do mesmo agente', () => {
    const { q } = setup();
    const antiga = q.submit({ ...research, title: 'Rodada antiga', inputs: { runId: 'run_antiga' } }, 'luis');
    const nova = q.submit({ ...research, title: 'Rodada nova', inputs: { runId: 'run_nova' } }, 'luis');
    const [r] = q.claim('w1', { agents: ['market-researcher'], limit: 5, runId: 'run_nova' });
    assert.equal(r?.id, nova.id);
    assert.equal(q.get(antiga.id).status, 'ready', 'a tarefa da outra rodada continua na fila');
    assert.equal(q.claim('w1', { agents: ['market-researcher'], runId: 'run_inexistente' }).length, 0);
  });
  test('falha com nova tentativa e espera crescente; depois falha de vez e bloqueia dependentes', () => {
    const { q, advance } = setup();
    const a = q.submit({ ...research, maxAttempts: 2 }, 'luis');
    const b = q.submit(
      { agent: 'market-researcher', type: 'offer.validate', title: 'Validar', dependsOn: [a.id] },
      'luis',
    );
    q.claim('w1', { agents: ['market-researcher'] });
    const r1 = q.fail(a.id, 'w1', `erro temporário ${['token', 'abc123456789xyz'].join('=')}`);
    assert.equal(r1.status, 'ready');
    assert.ok(r1.runAfter);
    assert.ok(!r1.lastError?.includes('abc123456789xyz'), 'erro registrado sem segredo');
    assert.equal(q.claim('w1', { agents: ['market-researcher'] }).length, 0, 'respeita a espera');
    advance(3600);
    q.claim('w1', { agents: ['market-researcher'] });
    assert.equal(q.fail(a.id, 'w1', 'erro de novo').status, 'failed');
    assert.equal(q.get(b.id).status, 'blocked');
    assert.equal(q.requeue(a.id, 'luis', 'corrigido').status, 'ready');
  });
  test('worker que caiu: lease vence e a tarefa volta para a fila', () => {
    const { q, advance } = setup();
    const a = q.submit(research, 'luis');
    q.claim('w-caiu', { agents: ['market-researcher'] });
    assert.equal(q.recoverExpiredLeases().length, 0);
    advance(60 * 60);
    const [rec] = q.recoverExpiredLeases();
    assert.equal(rec?.id, a.id);
    assert.equal(rec?.status, 'ready');
    assert.throws(() => q.complete(a.id, 'w-caiu', {}), ConflictError, 'worker antigo não pode concluir');
  });
  test('cancelamento em cascata', () => {
    const { q } = setup();
    const a = q.submit(research, 'luis');
    const b = q.submit(
      { agent: 'market-researcher', type: 'offer.validate', title: 'Validar', dependsOn: [a.id] },
      'luis',
    );
    q.cancel(a.id, 'luis', 'mudou o plano');
    assert.equal(q.get(b.id).status, 'blocked');
    assert.throws(() => q.cancel(a.id, 'luis', 'de novo'), ConflictError);
    assert.ok(q.events(b.id).some((e) => e.kind === 'blocked'));
  });
  test('pausa da operação impede reservas; só humano pausa', () => {
    const { q } = setup();
    q.submit(research, 'luis');
    assert.throws(() => q.pause('offer-hunter', 'motivo de teste'), PermissionDeniedError);
    q.pause('luis', 'revisão');
    assert.equal(q.claim('w1', { agents: ['market-researcher'] }).length, 0);
    q.resume('luis');
    assert.equal(q.claim('w1', { agents: ['market-researcher'] }).length, 1);
  });
  test('concorrência global limitada', () => {
    const { q } = setup((l) => {
      l.tasks.maxGlobalConcurrency = 2;
    });
    for (let i = 0; i < 4; i++)
      q.submit({ agent: 'offer-hunter', type: 'offer.mine', title: `Minerar ${i}` }, 'luis');
    for (let i = 0; i < 4; i++)
      q.submit({ agent: 'copywriter', type: 'copy.ad', title: `Anúncio ${i}` }, 'luis');
    const got = q.claim('w1', { agents: ['offer-hunter', 'copywriter'], limit: 10 });
    assert.equal(got.length, 2);
  });
});

describe('Fila: anti-loop', () => {
  test('agente só delega para quem pode, sempre com tarefa-mãe, até a profundidade máxima', () => {
    const { q } = setup((l) => {
      l.tasks.maxDelegationDepth = 1;
    });
    const parent = q.submit({ agent: 'orchestrator', type: 'ops.plan', title: 'Plano' }, 'luis');
    assert.throws(() => q.submit({ ...research }, 'orchestrator'), ValidationError, 'sem parentId');
    const child = q.submit({ ...research, parentId: parent.id }, 'orchestrator');
    assert.equal(child.depth, 1);
    assert.throws(
      () =>
        q.submit(
          { agent: 'market-researcher', type: 'offer.validate', title: 'Neto', parentId: child.id },
          'market-researcher',
        ),
      LimitExceededError,
    );
    assert.throws(
      () =>
        q.submit(
          { agent: 'traffic-manager', type: 'ads.plan', title: 'Plano de anúncios', parentId: parent.id },
          'customer-success',
        ),
      PermissionDeniedError,
    );
  });
  test('limite de subtarefas e limite diário', () => {
    const { q } = setup((l) => {
      l.tasks.maxChildrenPerTask = 2;
      l.tasks.maxTasksCreatedPerDay = 4;
    });
    const p = q.submit({ agent: 'orchestrator', type: 'ops.plan', title: 'Plano' }, 'luis');
    q.submit({ ...research, title: 'Pesquisar A', parentId: p.id }, 'orchestrator');
    q.submit({ ...research, title: 'Pesquisar B', parentId: p.id }, 'orchestrator');
    assert.throws(
      () => q.submit({ ...research, title: 'Pesquisar C', parentId: p.id }, 'orchestrator'),
      LimitExceededError,
    );
    q.submit(research, 'luis');
    assert.throws(() => q.submit(research, 'luis'), LimitExceededError);
  });
});

describe('Runner', () => {
  test('executa só agentes com executor real, em paralelo, com tempo limite e erro não-retentável', async () => {
    const { q } = setup();
    const ok = q.submit({ agent: 'offer-hunter', type: 'offer.mine', title: 'Minerar' }, 'luis');
    const bad = q.submit({ agent: 'copywriter', type: 'copy.ad', title: 'Anúncio' }, 'luis');
    const slow = q.submit({ agent: 'designer', type: 'design.ui', title: 'Tela' }, 'luis');
    const untouched = q.submit({ agent: 'auditor', type: 'audit.security', title: 'Auditoria' }, 'luis');
    const rep = await runOnce(q, {
      workerId: 'w1',
      limit: 10,
      timeoutMs: 50,
      handlers: {
        'offer-hunter': async () => ({ result: { notas: 1 } }),
        copywriter: async () => {
          throw new NonRetryableError('entrada inválida');
        },
        designer: () => new Promise(() => {}),
      },
    });
    assert.equal(rep.claimed, 3);
    assert.equal(q.get(ok.id).status, 'succeeded');
    assert.equal(q.get(bad.id).status, 'failed');
    assert.equal(q.get(slow.id).status, 'ready', 'tempo esgotado gera nova tentativa');
    assert.match(q.get(slow.id).lastError ?? '', /Tempo limite/);
    assert.equal(q.get(untouched.id).status, 'ready', 'sem executor, nada é simulado');
  });
  test('pausado: runner não reserva nada', async () => {
    const { q } = setup();
    q.submit(research, 'luis');
    q.pause('luis', 'teste');
    const rep = await runOnce(q, {
      workerId: 'w',
      timeoutMs: 100,
      handlers: { 'market-researcher': async () => ({ result: {} }) },
    });
    assert.equal(rep.paused, true);
    assert.equal(rep.claimed, 0);
  });
});

describe('Workflows', () => {
  test('workflow vira tarefas com dependências e é idempotente por run', () => {
    const { q } = setup();
    const wf = parseWorkflow(
      JSON.parse(fs.readFileSync(path.join(root, 'workflows', 'market-validation', 'workflow.json'), 'utf8')),
      agents,
    );
    const p1 = planWorkflow(q, wf, { params: { oferta: 'Planner' }, createdBy: 'luis', runId: 'run_teste' });
    const p2 = planWorkflow(q, wf, { params: { oferta: 'Planner' }, createdBy: 'luis', runId: 'run_teste' });
    assert.deepEqual(
      p1.tasks.map((t) => t.id),
      p2.tasks.map((t) => t.id),
    );
    assert.equal(q.list().length, wf.steps.length);
    const validate = p1.tasks.find((t) => t.type === 'offer.validate');
    assert.equal(validate?.dependsOn.length, 2);
    assert.match(validate?.title ?? '', /Planner/);
    assert.throws(() => planWorkflow(q, wf, { createdBy: 'luis' }), ValidationError);
  });
  test('workflow com dependência para frente (ciclo) ou tipo errado é recusado', () => {
    const base = { id: 'x', name: 'X', description: 'Workflow de teste', params: [] };
    const step = {
      agent: 'market-researcher',
      type: 'market.research',
      title: 'Etapa',
      expectedResult: 'Algo útil',
      acceptanceCriteria: ['ok'],
    };
    assert.throws(
      () =>
        parseWorkflow(
          {
            ...base,
            steps: [
              { ...step, key: 'a', dependsOn: ['b'] },
              { ...step, key: 'b' },
            ],
          },
          agents,
        ),
      ValidationError,
    );
    assert.throws(
      () => parseWorkflow({ ...base, steps: [{ ...step, key: 'a', type: 'ads.plan' }] }, agents),
      ValidationError,
    );
  });
});

describe('Persistência', () => {
  test('fila sobrevive a reinício do processo (arquivo SQLite)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'me-db-'));
    const file = path.join(dir, 'q.db');
    const s1 = setup(() => {}, file);
    const t = s1.q.submit(research, 'luis');
    s1.q.close();
    const s2 = setup(() => {}, file);
    assert.equal(s2.q.get(t.id).title, research.title);
    assert.ok(s2.q.events(t.id).length >= 1);
    s2.q.close();
  });
});

describe('Homologação local sem executor externo', () => {
  for (const agent of agents.list())
    test(`${agent.id} recebe tarefa própria e não pode liberar gasto`, () => {
      const { q } = setup();
      try {
        const type = agent.permissions.taskTypes[0];
        assert.ok(type);
        const input = { agent: agent.id, type, title: 'Simulação local de roteamento' };
        const blocked = q.submit({ ...input, sensitiveActions: ['spend_money'] }, 'system');
        assert.equal(blocked.status, 'awaiting_approval');
        assert.throws(() => q.approve(blocked.id, agent.id), PermissionDeniedError);
        const ready = q.submit({ ...input, title: 'Simulação sem custo' }, 'system');
        assert.equal(ready.status, 'ready');
        const claimed = q.claim('teste', { agents: [agent.id], limit: 2 });
        assert.deepEqual(
          claimed.map((x) => x.id),
          [ready.id],
        );
      } finally {
        q.close();
      }
    });
});
