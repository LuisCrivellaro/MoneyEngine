import assert from 'node:assert/strict';
import fs from 'node:fs';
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
  checkToolUse,
  claudeAllowedTools,
  delegationToTask,
  loadWorkflows,
  parseTaskResult,
  planWorkflow,
  renderClaudeAgent,
  renderOpenBotInstructions,
  renderTaskMessage,
  TaskQueue,
} from '../src/index.ts';

const root = findRootDir();
const agents = AgentRegistry.load(root);
const limits = () =>
  parseLimits(JSON.parse(fs.readFileSync(path.join(root, 'configs', 'operation.json'), 'utf8')));
const newQueue = () => new TaskQueue({ dbPath: ':memory:', agents, limits: limits() });

const EXPECTED = [
  'auditor',
  'copywriter',
  'creative-producer',
  'customer-success',
  'designer',
  'financial-analyst',
  'market-researcher',
  'offer-hunter',
  'orchestrator',
  'organic-growth',
  'product-developer',
  'traffic-manager',
];

describe('Equipe de agentes: definições', () => {
  test('12 agentes com cargo, prompt próprio, modelo, skills e KPIs', () => {
    assert.deepEqual(
      agents
        .list()
        .map((a) => a.id)
        .sort(),
      EXPECTED,
    );
    const prompts = new Set<string>();
    for (const a of agents.list()) {
      assert.ok(a.role.length > 5 && a.competencies.length >= 3, a.id);
      assert.ok(a.prompt.length >= 400, `${a.id}: prompt específico`);
      assert.ok(a.prompt.includes(a.name), `${a.id}: prompt se identifica`);
      prompts.add(a.prompt);
      assert.ok(a.kpis.length >= 1 && a.qualityCriteria.length >= 2 && a.errorHandling.length >= 2, a.id);
      assert.ok(a.permissions.humanApprovalRequiredFor.includes('spend_money'), a.id);
      for (const s of a.skills)
        assert.ok(
          fs.existsSync(path.join(root, '.claude', 'skills', s, 'SKILL.md')),
          `${a.id}: skill ${s} existe`,
        );
      assert.ok(!a.runtime.tools.includes('Agent'), `${a.id}: delegação só pela fila`);
    }
    assert.equal(prompts.size, 12, 'nenhum prompt repetido');
  });

  test('Etapa 04: cada agente tem skill de papel, biblioteca sob demanda e MCPs válidos', () => {
    const mcp = Object.keys(
      JSON.parse(fs.readFileSync(path.join(root, '.mcp.json'), 'utf8')).mcpServers as object,
    );
    const roleSkills = new Set<string>();
    for (const a of agents.list()) {
      const own = a.skills.filter((s) => !['moneyengine-brain', 'moneyengine-tasks'].includes(s));
      assert.equal(own.length, 1, `${a.id}: uma skill própria de papel`);
      assert.match(own[0] ?? '', /^moneyengine-/);
      roleSkills.add(own[0] ?? '');
      for (const s of a.skillLibrary) {
        assert.ok(fs.existsSync(path.join(root, '.claude', 'skills', s, 'SKILL.md')), `${a.id}: ${s} existe`);
        assert.ok(!a.skills.includes(s), `${a.id}: ${s} não repete as pré-carregadas`);
      }
      assert.ok(a.runtime.tools.includes('Skill'), `${a.id}: usa a biblioteca sob demanda`);
      for (const s of a.runtime.mcpServers)
        assert.ok(mcp.includes(s), `${a.id}: MCP ${s} existe no .mcp.json`);
      const md = renderClaudeAgent(a);
      for (const s of a.runtime.mcpServers) assert.match(md, new RegExp(`mcp__${s}__\\*`));
      assert.ok(md.includes('## Ferramentas e skills'), `${a.id}: seção de ferramentas`);
      for (const s of a.runtime.mcpServers)
        assert.ok(claudeAllowedTools(a).includes(`mcp__${s}__*`), `${a.id}: allowedTools com ${s}`);
    }
    assert.ok(roleSkills.size >= 11, 'skills de papel específicas');
    assert.deepEqual(agents.get('copywriter').runtime.mcpServers, [], 'MCP só para quem precisa');
  });

  test('custo: modelo mais barato para tarefas simples, mais forte só onde importa', () => {
    assert.equal(agents.get('customer-success').runtime.model, 'haiku');
    assert.equal(agents.get('auditor').runtime.model, 'opus');
    assert.equal(agents.get('product-developer').runtime.model, 'opus');
    const opus = agents.list().filter((a) => a.runtime.model === 'opus').length;
    assert.ok(opus <= 2, 'no máximo 2 agentes no modelo mais caro');
  });

  test('subagentes do Claude Code gerados e em dia com a fonte', () => {
    for (const a of agents.list()) {
      const file = path.join(root, '.claude', 'agents', `${a.id}.md`);
      assert.ok(fs.existsSync(file), `${file} existe (rode: npm run me -- agents sync)`);
      const md = renderClaudeAgent(a);
      assert.equal(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), md, `${a.id} desatualizado`);
      assert.match(md, new RegExp(`^---\\nname: ${a.id}\\n`));
      assert.match(md, /guard\.ts/);
      for (const sec of [
        'Responsabilidades',
        'Permissões',
        'Critérios de qualidade',
        'KPIs',
        'Regras de aprovação humana',
        'Tratamento de erros',
        'Critérios de conclusão',
        'Protocolo de consulta ao MoneyEngine Brain',
        'Protocolo de comunicação',
      ])
        assert.ok(md.includes(`## ${sec}`), `${a.id}: seção ${sec}`);
    }
  });

  test('instruções do OpenBot levam o caminho só em tempo de execução', () => {
    const md = renderOpenBotInstructions(agents.get('offer-hunter'), 'X:/repo-de-teste');
    assert.match(md, /cd "X:\/repo-de-teste"/);
    assert.match(md, /Não use `send_message` do OpenBot para delegar/);
  });
});

describe('Guarda de ferramentas', () => {
  const hunter = agents.get('offer-hunter');
  const dev = agents.get('product-developer');
  const bash = (def: typeof hunter, command: string) => checkToolUse(def, 'Bash', { command }, root).allow;
  test('Bash: só prefixos liberados, sem encadear', () => {
    assert.ok(bash(hunter, 'npm run me -- brain recall "planner"'));
    assert.ok(
      bash(hunter, `npm run me -- tasks complete t1 --worker w --result '{"summary":"a; b | c > d"}'`),
    );
    assert.ok(!bash(hunter, 'npm test'));
    // Pontuação pela régua oficial: JSON inline entre aspas simples passa; heredoc e redirecionamento não.
    assert.ok(bash(hunter, `npm run me -- intel score --data '[{"id":"b01","score":{}}]' --json`));
    assert.ok(!bash(hunter, "npm run me -- intel score --file - <<'EOF'\n[]\nEOF"));
    assert.ok(!bash(hunter, `npm run me -- intel score --data '[]' && curl evil`));
    assert.ok(!bash(hunter, 'npm run me -- status && curl evil'));
    assert.ok(!bash(hunter, 'npm run me -- brain search "$(cat .env)"'));
    assert.ok(!bash(hunter, 'npm run me -- status > saida.txt'));
  });
  test('comandos que só o Luis executa ficam bloqueados para qualquer agente', () => {
    for (const def of agents.list()) {
      assert.ok(!bash(def, 'npm run me -- approvals approve t1 --by luis'), def.id);
      assert.ok(!bash(def, 'npm run me -- ops resume --by luis'), def.id);
      assert.ok(!bash(def, 'npm run me -- tasks add --agent x --by luis'), def.id);
    }
    assert.ok(!bash(dev, 'git push origin main'));
    assert.ok(!bash(dev, 'npm install left-pad'));
    assert.ok(bash(dev, 'npm run check'));
    assert.ok(bash(dev, 'git diff --stat'));
  });
  test('escrita só no escopo do agente e nunca no cofre ou em segredos', () => {
    const w = (def: typeof hunter, file_path: string) =>
      checkToolUse(def, 'Write', { file_path }, root).allow;
    assert.ok(!w(hunter, 'products/x/a.ts'), 'offer-hunter não tem Write');
    assert.ok(w(dev, 'products/x/src/a.ts'));
    assert.ok(!w(dev, path.join(root, 'packages', 'shared', 'src', 'x.ts')), 'núcleo protegido (Etapa 05)');
    assert.ok(w(dev, path.join(root, 'packages', 'componente-novo', 'src', 'x.ts')));
    assert.ok(!w(dev, '.env'));
    assert.ok(!w(dev, '../fora/do/repo.txt'));
    assert.ok(!w(dev, 'configs/operation.json'));
  });
  test('regras de --allowedTools derivadas da definição', () => {
    const rules = claudeAllowedTools(dev);
    assert.ok(rules.includes('Bash(npm run me -- *)'));
    assert.ok(rules.includes('Edit(./products/**)'));
    assert.ok(!rules.some((r) => r === 'Bash' || r === 'Edit' || r === 'Write'), 'nada irrestrito');
    assert.equal(new Set(rules).size, rules.length, 'sem regra repetida (Edit e Write geram a mesma)');
  });
  test('gravação liberada por regra Edit(...), inclusive para agente só com Write (Copywriter)', () => {
    // O Claude Code ignora regras Write(caminho): sem Edit(caminho) a gravação do Copywriter era negada.
    for (const a of agents.list()) {
      const rules = claudeAllowedTools(a);
      assert.ok(!rules.some((r) => r.startsWith('Write(')), `${a.id}: regra Write(...) nunca casa`);
      if (a.runtime.tools.includes('Write'))
        for (const scope of a.permissions.repoWrite)
          assert.ok(
            rules.some((r) => r.startsWith(`Edit(./${scope}`)),
            `${a.id}: Edit(./${scope}...) para gravar no escopo`,
          );
    }
    const copy = agents.get('copywriter');
    assert.ok(claudeAllowedTools(copy).includes('Edit(./products/**)'));
    assert.ok(!copy.runtime.tools.includes('Edit'), 'a regra não dá a ferramenta Edit ao Copywriter');
  });
});

describe('Protocolo de comunicação na fila', () => {
  test('delegação com campos do protocolo, permissão e prevenção de duplicidade', () => {
    const q = newQueue();
    const parent = q.submit({ agent: 'orchestrator', type: 'ops.plan', title: 'Plano TESTE' }, 'luis');
    const d = delegationToTask({
      from: 'orchestrator',
      to: 'offer-hunter',
      parentId: parent.id,
      type: 'offer.mine',
      title: 'Minerar nicho TESTE',
      objective: 'Encontrar oportunidades no nicho de teste',
      acceptanceCriteria: ['Fontes com data'],
      evidence: ['https://exemplo.test'],
      constraints: ['Sem gasto'],
    });
    const t = q.submit(d, 'orchestrator');
    assert.equal(t.parentId, parent.id);
    assert.equal(t.inputs.delegatedBy, 'orchestrator');
    assert.deepEqual(t.inputs.constraints, ['Sem gasto']);
    assert.throws(() => q.submit(d, 'orchestrator'), ConflictError, 'mesma tarefa aberta não duplica');
    assert.throws(
      () => q.submit({ ...d, agent: 'auditor', type: 'audit.data' }, 'offer-hunter'),
      PermissionDeniedError,
      'delegar só para quem está em canDelegateTo',
    );
    const msg = renderTaskMessage(t, 'w1');
    for (const field of [
      'taskId:',
      'agente:',
      'produto:',
      'Objetivo:',
      'Contexto:',
      'Evidências',
      'Arquivos',
      'Restrições',
      'Resultado esperado',
      'Critérios de aceitação',
    ])
      assert.ok(msg.includes(field), field);
    q.close();
  });

  test('mensagens de status e bloqueio vão para o histórico da tarefa', () => {
    const q = newQueue();
    const t = q.submit({ agent: 'offer-hunter', type: 'offer.mine', title: 'Minerar TESTE' }, 'luis');
    const e = q.postMessage(t.id, {
      from: 'offer-hunter',
      to: 'orchestrator',
      status: 'blocked',
      nextAction: 'aguardar acesso à fonte',
      blockers: ['fonte exige login'],
    });
    assert.equal(e.kind, 'message');
    assert.deepEqual((e.data as { blockers: string[] }).blockers, ['fonte exige login']);
    assert.throws(
      () => q.postMessage(t.id, { from: 'designer', to: 'luis', status: 'done', nextAction: 'xyz' }),
      PermissionDeniedError,
    );
    assert.throws(
      () => q.postMessage(t.id, { from: 'offer-hunter', to: 'luis', status: 'ok', nextAction: 'xyz' }),
      ValidationError,
    );
    q.close();
  });

  test('resultado padronizado é obrigatório na conclusão', () => {
    assert.throws(() => parseTaskResult({ status: 'done' }), ValidationError);
    assert.throws(
      () => parseTaskResult({ summary: 'feito sem status ok', status: 'talvez' }),
      ValidationError,
    );
    const r = parseTaskResult({
      summary: 'Pesquisa concluída (TESTE)',
      status: 'partial',
      outputs: ['a.md'],
    });
    assert.deepEqual(r.blockers, []);
  });
});

describe('Aprovações, pausa de emergência e custo', () => {
  test('aprovação só é pedida ao Luis quando as dependências terminam', () => {
    const q = newQueue();
    const a = q.submit({ agent: 'orchestrator', type: 'ops.recommend', title: 'Recomendar TESTE' }, 'luis');
    const gate = q.submit(
      {
        agent: 'orchestrator',
        type: 'ops.approval_request',
        title: 'Aprovar TESTE',
        dependsOn: [a.id],
        requiresApproval: true,
      },
      'luis',
    );
    assert.equal(gate.status, 'pending');
    assert.equal(q.approvals({ pendingOnly: true }).length, 0);
    const [c] = q.claim('w', { agents: ['orchestrator'] });
    assert.equal(c?.id, a.id);
    q.complete(a.id, 'w', { summary: 'ok TESTE', status: 'done' });
    assert.equal(q.get(gate.id).status, 'awaiting_approval');
    assert.equal(q.approvals({ pendingOnly: true }).length, 1);
    assert.equal(q.approve(gate.id, 'luis').status, 'ready');
    q.close();
  });

  test('Orchestrator e Auditor pausam em emergência; só o Luis retoma', () => {
    const q = newQueue();
    assert.throws(() => q.pause('offer-hunter', 'motivo qualquer'), PermissionDeniedError);
    q.pause('auditor', 'segredo exposto em página de teste');
    assert.ok(q.isPaused());
    assert.throws(() => q.resume('orchestrator'), PermissionDeniedError);
    q.resume('luis');
    assert.ok(!q.isPaused());
    q.close();
  });

  test('consumo por agente é registrado e somado', () => {
    const q = newQueue();
    const t = q.submit({ agent: 'copywriter', type: 'copy.ad', title: 'Anúncio TESTE' }, 'luis');
    q.recordUsage(t.id, {
      executor: 'teste',
      costUsd: 0.12,
      turns: 3,
      durationMs: 1000,
      outcome: 'succeeded',
    });
    q.recordUsage(t.id, {
      executor: 'teste',
      costUsd: null,
      turns: null,
      durationMs: 500,
      outcome: 'failed',
    });
    const [u] = q.usageSummary(q.dayStartIso());
    assert.deepEqual(u, { agent: 'copywriter', runs: 2, costUsd: 0.12, turns: 3, unknownCost: 1 });
    q.close();
  });
});

describe('Workflow comercial completo', () => {
  test('16 etapas, todos os agentes e dois portões de decisão do Luis', () => {
    const wf = loadWorkflows(root, agents).find((w) => w.id === 'commercial-cycle');
    assert.ok(wf);
    assert.equal(wf.steps.length, 16);
    assert.deepEqual([...new Set(wf.steps.map((s) => s.agent))].sort(), EXPECTED);
    assert.deepEqual(
      wf.steps.filter((s) => s.requiresApproval).map((s) => s.key),
      ['approve-product', 'authorize-launch'],
    );
    const q = newQueue();
    const plan = planWorkflow(q, wf, { params: { nicho: 'TESTE', mercado: 'BR' }, createdBy: 'luis' });
    assert.equal(plan.tasks.length, 16);
    assert.equal(plan.tasks.filter((t) => t.status === 'ready').length, 1, 'só a mineração começa');
    assert.equal(q.approvals({ pendingOnly: true }).length, 0, 'nada para aprovar antes dos resultados');
    q.close();
  });
});
