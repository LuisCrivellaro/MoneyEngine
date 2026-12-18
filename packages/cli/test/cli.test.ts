import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { makeVault } from '../../memory/test/fixture.ts';

const main = path.join(import.meta.dirname, '..', 'src', 'main.ts');
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'me-cli-'));
const vault = makeVault();
const env = {
  ...process.env,
  MONEYENGINE_SKIP_DOTENV: '1',
  MONEYENGINE_ENV: 'test',
  MONEYENGINE_DATA_DIR: dataDir,
  MONEYENGINE_LOG_DIR: path.join(dataDir, 'logs'),
  MONEYENGINE_BRAIN_PATH: vault,
};
const me = (...args: string[]) => {
  const r = spawnSync(process.execPath, [main, ...args], { env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};

describe('CLI me', () => {
  test('versão, ajuda e diagnóstico', () => {
    assert.match(me('--version').out, /^\d+\.\d+\.\d+/);
    // --version depois de um comando é opção do comando (ex.: products build), não a versão da CLI.
    const b = me('products', 'build', 'nao-existe-xyz', '--version', 'v1');
    assert.doesNotMatch(b.out, /^\d+\.\d+\.\d+\s*$/);
    assert.notEqual(b.code, 0);
    assert.match(me('help').out, /Discover\. Build\. Sell\. Scale\./);
    const d = me('doctor', '--strict');
    assert.equal(d.code, 0, d.out + d.err);
    assert.doesNotMatch(d.out, /FALHA/);
  });
  test('fila: tarefa sensível aguarda aprovação; agente não aprova; Luis aprova', () => {
    const add = me(
      'tasks',
      'add',
      '--agent',
      'traffic-manager',
      '--type',
      'ads.propose_budget',
      '--title',
      'Orçamento teste',
      '--sensitive',
      'spend_money',
    );
    assert.equal(add.code, 0, add.err);
    const id = add.out.split(' ')[0] as string;
    assert.match(add.out, /awaiting_approval/);
    assert.match(me('approvals', 'list').out, new RegExp(id));
    const denied = me('approvals', 'approve', id, '--by', 'orchestrator');
    assert.equal(denied.code, 2);
    assert.match(denied.err, /PERMISSION_DENIED/);
    assert.match(me('approvals', 'approve', id, '--by', 'luis').out, /ready/);
    assert.match(me('tasks', 'show', id).out, /approved/);
  });
  test('cofre: criar nota, buscar e registrar checkpoint', () => {
    assert.match(
      me('brain', 'new', 'aprendizado', 'Teste da CLI', '--agent', 'offer-hunter').out,
      /Criada: 13 - Collective Memory/,
    );
    assert.match(me('brain', 'search', 'Teste da CLI').out, /Teste da CLI/);
    assert.equal(me('brain', 'new', 'aprendizado', 'Teste da CLI').code, 2, 'não sobrescreve');
    assert.match(
      me('brain', 'checkpoint', '--summary', 'teste', '--agent', 'auditor').out,
      /Checkpoint registrado/,
    );
    assert.match(
      fs.readFileSync(path.join(vault, '00 - Command Center', 'CHECKPOINT.md'), 'utf8'),
      /\| Auditor \| teste \|/,
    );
  });
  test('novo produto pelo template: nome validado, marcadores trocados, build funciona', () => {
    const id = `zz-tmpl-${process.pid}`;
    const dir = path.join(import.meta.dirname, '..', '..', '..', 'products', id);
    try {
      assert.equal(me('products', 'new', id, '--name', '<script>').code, 2, 'nome com HTML é recusado');
      assert.equal(fs.existsSync(dir), false);
      const n = me('products', 'new', id, '--name', 'Produto de Teste');
      assert.equal(n.code, 0, n.err);
      // Ícones de mentira no lugar do Edge: o build só confere que existem.
      for (const f of ['icon-192.png', 'icon-512.png']) fs.writeFileSync(path.join(dir, 'public', f), 'png');
      const b = me('products', 'build', id, '--version', 'v1');
      assert.equal(b.code, 0, b.out + b.err);
      const dist = path.join(dir, 'dist');
      for (const f of [
        'index.html',
        'sw.js',
        'manifest.webmanifest',
        'icon.svg',
        `app/products/${id}/src/main.js`,
      ])
        assert.ok(fs.existsSync(path.join(dist, f)), f);
      const all = ['index.html', 'manifest.webmanifest', `app/products/${id}/src/main.js`]
        .map((f) => fs.readFileSync(path.join(dist, f), 'utf8'))
        .join('\n');
      assert.doesNotMatch(all, /__PRODUCT_|__SHORT_NAME__/);
      assert.match(all, /Produto de Teste/);
      assert.equal(
        JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8')).short_name,
        'Produto de T',
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('licenças de teste: gera chave, emite e cancela sem gravar e-mail', () => {
    const k = me('products', 'license', 'keygen', 'demo-lic');
    assert.equal(k.code, 0, k.err);
    const pub = /Chave pública \(vai no app\): (\S+)/.exec(k.out)?.[1];
    assert.ok(pub);
    assert.equal(me('products', 'license', 'keygen', 'demo-lic').code, 2, 'não troca a chave sem --force');
    const keyFile = fs.readFileSync(path.join(dataDir, 'keys', 'demo-lic-teste.json'), 'utf8');
    assert.match(keyFile, /"environment": "teste"/);
    const i = me(
      'products',
      'license',
      'issue',
      'demo-lic',
      '--buyer',
      'pessoa@teste.local',
      '--order',
      'T1',
    );
    assert.equal(i.code, 0, i.err);
    assert.doesNotMatch(i.out, /pessoa@/);
    const lic = /Licença de TESTE (\S+)/.exec(i.out)?.[1] as string;
    const outFile = path.join(dataDir, 'revoked.json');
    const r = me('products', 'license', 'revoke', 'demo-lic', '--lic', lic, '--out', outFile);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(JSON.parse(fs.readFileSync(outFile, 'utf8')), [lic]);
  });
  test('workflows e erros de uso', () => {
    assert.match(
      me('workflows', 'plan', 'offer-mining', '--param', 'nicho=financas', '--param', 'mercado=BR').out,
      /6 tarefa\(s\)/,
    );
    assert.equal(me('workflows', 'plan', 'offer-mining').code, 2, 'parâmetros obrigatórios');
    assert.equal(me('comando-inexistente').code, 2);
    assert.match(
      me('finance', 'summary', '--from', '2026-01-01', '--to', '2026-01-31').out,
      /Sem dados disponíveis/,
    );
  });
});

/**
 * Ciclo comercial de ponta a ponta com DADOS DE TESTE: cada "agente" aqui é o próprio teste usando
 * os comandos do protocolo (tasks next --claim / tasks complete). Nenhum executor real, nenhuma
 * publicação, nenhum gasto. Mostra que fila, dependências, portões do Luis e cofre funcionam juntos.
 */
describe('CLI: equipe e ciclo comercial controlado (dados de TESTE)', () => {
  const eData = fs.mkdtempSync(path.join(os.tmpdir(), 'me-e2e-'));
  const eVault = makeVault();
  const eEnv = {
    ...env,
    MONEYENGINE_DATA_DIR: eData,
    MONEYENGINE_BRAIN_PATH: eVault,
    CLAUDE_CLI_PATH: path.join(eData, 'sem-claude.exe'),
  };
  const run = (...args: string[]) => {
    const r = spawnSync(process.execPath, [main, ...args], { env: eEnv, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  type T = { id: string; agent: string; type: string; status: string; title: string };
  const tasks = (status?: string): T[] =>
    JSON.parse(run('tasks', 'list', '--json', ...(status ? ['--status', status] : [])).out || '[]');

  test('16 etapas executadas na ordem, com os dois portões de decisão do Luis', () => {
    const plan = run(
      'workflows',
      'plan',
      'commercial-cycle',
      '--param',
      'nicho=TESTE-E2E',
      '--param',
      'mercado=BR',
    );
    assert.match(plan.out, /16 tarefa\(s\)/, plan.err);
    const order: string[] = [];
    const gates: string[] = [];
    for (let guard = 0; guard < 40; guard++) {
      const ready = tasks('ready');
      if (!ready.length) {
        const pending = run('approvals', 'list').out;
        const gate = tasks('awaiting_approval')[0];
        if (!gate) break;
        assert.match(pending, new RegExp(gate.id));
        const denied = run('approvals', 'approve', gate.id, '--by', 'orchestrator');
        assert.equal(denied.code, 2, 'agente não aprova');
        assert.match(run('approvals', 'approve', gate.id, '--by', 'luis', '--note', 'TESTE').out, /ready/);
        gates.push(gate.title);
        continue;
      }
      for (const t of ready) {
        const msg = run('tasks', 'next', '--agent', t.agent, '--claim').out;
        const id = /taskId: (\S+)/.exec(msg)?.[1] as string;
        const worker = /worker: (\S+)/.exec(msg)?.[1] as string;
        assert.ok(id && worker, msg);
        if (t.type === 'offer.mine')
          assert.match(
            run('brain', 'new', 'oferta', 'Oferta TESTE E2E', '--agent', 'offer-hunter').out,
            /Criada/,
          );
        if (t.title.includes('autorizar publicação'))
          assert.match(msg, /aprovadas nesta tarefa: publish, spend_money/);
        const bad = run('tasks', 'complete', id, '--worker', worker, '--result', '{"status":"done"}');
        assert.equal(bad.code, 2, 'resultado sem resumo é recusado');
        const res = JSON.stringify({
          summary: `[TESTE] ${t.title}`,
          status: 'done',
          outputs: [],
          evidence: ['dado de teste'],
        });
        assert.match(run('tasks', 'complete', id, '--worker', worker, '--result', res).out, /succeeded/);
        order.push(t.agent);
      }
    }
    assert.equal(tasks('succeeded').length, 16);
    assert.equal(order[0], 'offer-hunter');
    assert.equal(order.at(-1), 'orchestrator');
    assert.equal(order.indexOf('product-developer') > order.indexOf('financial-analyst'), true);
    assert.equal(gates.length, 2);
    assert.ok(
      fs.existsSync(path.join(eVault, '03 - Offer Hunter', 'Ofertas Mineradas', 'Oferta TESTE E2E.md')),
    );
  });

  test('delegação pelo protocolo, duplicidade recusada e mensagens no histórico', () => {
    const parent = run(
      'tasks',
      'add',
      '--agent',
      'orchestrator',
      '--type',
      'ops.plan',
      '--title',
      'Plano TESTE delegação',
    ).out.split(' ')[0] as string;
    const args = [
      'tasks',
      'delegate',
      '--from',
      'orchestrator',
      '--parent',
      parent,
      '--to',
      'market-researcher',
      '--type',
      'market.research',
      '--title',
      'Pesquisar público TESTE',
      '--objective',
      'Entender o público do nicho de teste',
      '--criteria',
      'Fontes com data',
      '--constraints',
      'Sem gasto',
    ];
    const first = run(...args);
    assert.match(first.out, /ready/, first.err);
    const dup = run(...args);
    assert.equal(dup.code, 2);
    assert.match(dup.err, /duplicada/);
    const notAllowed = run(
      'tasks',
      'delegate',
      '--from',
      'offer-hunter',
      '--parent',
      parent,
      '--to',
      'auditor',
      '--type',
      'audit.data',
      '--title',
      'Auditar X',
      '--objective',
      'auditoria fora da permissão',
      '--criteria',
      'x',
    );
    assert.equal(notAllowed.code, 2);
    const id = first.out.split(' ')[0] as string;
    assert.match(
      run(
        'tasks',
        'message',
        id,
        '--from',
        'market-researcher',
        '--to',
        'orchestrator',
        '--status',
        'blocked',
        '--next',
        'aguardar fonte',
        '--blockers',
        'fonte exige login',
      ).out,
      /registrada/,
    );
    assert.match(run('tasks', 'show', id).out, /market-researcher → orchestrator \[blocked\]/);
  });

  test('pausa de emergência, relatório, finanças e executor indisponível', () => {
    assert.match(run('ops', 'pause', '--by', 'auditor', '--reason', 'teste de emergência').out, /PAUSADA/);
    assert.equal(run('ops', 'resume', '--by', 'orchestrator').code, 2);
    assert.match(run('tasks', 'next', '--agent', 'market-researcher', '--claim').out, /pausada/);
    assert.match(run('ops', 'resume', '--by', 'luis').out, /ativa/);
    const rep = run('report');
    assert.match(rep.out, /Relatório da operação/);
    assert.match(rep.out, /Execuções de agentes/);
    assert.match(run('report', '--save').out, /Salvo no cofre: 15 - Reports\/Diarios/);
    assert.match(run('finance', 'policy', 'show').out, /RASCUNHO/);
    const spend = run('finance', 'check-spend', '--amount', '1000', '--cash', '100000');
    assert.equal(spend.code, 1);
    assert.match(spend.out, /BLOQUEADO/);
    assert.match(
      run('finance', 'max-cac', '--price', '9700', '--platform-fee-bps', '999', '--margin-bps', '2000').out,
      /CAC máximo/,
    );
    const ex = run('run', '--executor', 'claude-code');
    assert.equal(ex.code, 3);
    assert.match(ex.err, /Nada foi executado/);
    assert.equal(run('agents', 'sync', '--check').code, 0);
    assert.match(run('agents', 'list').out, /customer-success\s+haiku/);
  });
});

describe('Etapa 05: canal humano, central, rotinas e comércio', () => {
  test('canal humano: executor de agente e processo sem terminal não agem como Luis', async () => {
    const { humanChannel } = await import('../src/human.ts');
    assert.equal(humanChannel({}, true).ok, true);
    assert.equal(humanChannel({ MONEYENGINE_EXECUTOR: 'claude-code' }, true).ok, false);
    assert.equal(humanChannel({}, false).ok, false);
    const tmpQueue = { MONEYENGINE_ENV: 'test', MONEYENGINE_DATA_DIR: path.join(os.tmpdir(), 'me-x') };
    assert.equal(humanChannel({ NODE_TEST_CONTEXT: 'child-v8', ...tmpQueue }, false).ok, true);
    // Achado A1 (17/12/2026): forjar NODE_TEST_CONTEXT não libera agir como Luis na fila real.
    assert.equal(humanChannel({ NODE_TEST_CONTEXT: 'child-v8' }, false).ok, false);
    assert.equal(humanChannel({ NODE_TEST_CONTEXT: '1', MONEYENGINE_ENV: 'test' }, false).ok, false);
    assert.equal(
      humanChannel(
        {
          NODE_TEST_CONTEXT: '1',
          MONEYENGINE_ENV: 'production',
          MONEYENGINE_DATA_DIR: tmpQueue.MONEYENGINE_DATA_DIR,
        },
        false,
      ).ok,
      false,
    );
    assert.equal(
      humanChannel(
        { NODE_TEST_CONTEXT: '1', MONEYENGINE_ENV: 'test', MONEYENGINE_DATA_DIR: path.resolve('data') },
        false,
      ).ok,
      false,
    );
  });

  test('dentro de um executor de agente a CLI recusa aprovar, retomar, cancelar e iniciar workflow como Luis', () => {
    const agentEnv = { ...env, MONEYENGINE_EXECUTOR: 'claude-code' };
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [main, ...args], { env: agentEnv, encoding: 'utf8' });
    const add = me(
      'tasks',
      'add',
      '--agent',
      'market-researcher',
      '--type',
      'market.research',
      '--title',
      'Pesquisa canal humano',
      '--sensitive',
      'publish',
    );
    const id = add.out.split(' ')[0] ?? '';
    for (const args of [
      ['approvals', 'approve', id, '--by', 'luis'],
      ['ops', 'resume', '--by', 'luis'],
      ['tasks', 'cancel', id, '--by', 'luis', '--reason', 'agente tentando'],
      ['workflows', 'plan', 'offer-mining', '--param', 'nicho=x', '--param', 'mercado=BR'],
      [
        'tasks',
        'add',
        '--agent',
        'market-researcher',
        '--type',
        'market.research',
        '--title',
        'Agente como Luis',
      ],
    ]) {
      const r = run(...args);
      assert.equal(r.status, 2, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, /terminal interativo do Luis/);
    }
    assert.match(me('tasks', 'show', id).out, /Aguardando aprovação/);
  });

  test('central, logs, envelope, rotinas e eventos de pagamento de sandbox', () => {
    const c = me('central');
    assert.equal(c.code, 0, c.err);
    assert.match(c.out, /Decisões do Luis/);
    assert.equal(me('logs', '--limit', '5').code, 0);
    const r = me('routines', 'list');
    assert.match(r.out, /daily-opportunities .*desligada/);
    const file = path.join(dataDir, 'eventos.json');
    const buyer = 'a'.repeat(64);
    const evt = (id: string, type: string) => ({
      provider: 'hotmart',
      providerEventId: id,
      type,
      occurredAt: '2026-12-14T10:00:00Z',
      productId: 'p',
      offerCode: null,
      orderId: 'HP-9',
      buyerRef: buyer,
      grossCents: 4700,
      platformFeeCents: 470,
      currency: 'BRL',
      paymentMethod: 'pix',
    });
    fs.writeFileSync(
      file,
      JSON.stringify([
        evt('e1', 'purchase.approved'),
        evt('e1', 'purchase.approved'),
        evt('e2', 'purchase.refunded'),
      ]),
    );
    const real = me('commerce', 'ingest', '--file', file);
    assert.equal(real.code, 2, 'evento real recusado sem integração');
    const sb = me('commerce', 'ingest', '--file', file, '--sandbox');
    assert.equal(sb.code, 0, sb.err);
    assert.match(sb.out, /\[SANDBOX\] purchase\.approved HP-9: 3 ação/);
    assert.match(sb.out, /DUPLICADO/);
    assert.match(me('commerce', 'events').out, /SANDBOX/);
    const tick = me('tick');
    assert.equal(tick.code, 0, tick.err);
    assert.match(tick.out, /Rotinas: nenhuma vencida/);
  });
});

describe('Etapa 05: quem inicia workflows', () => {
  test('Orchestrator inicia workflow; outro agente não; etapa sensível continua esperando o Luis', () => {
    const r = me(
      'workflows',
      'plan',
      'campaign-management',
      '--param',
      'produto=x',
      '--param',
      'plataforma=meta',
      '--by',
      'orchestrator',
    );
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /5 tarefa\(s\)/);
    const bad = me(
      'workflows',
      'plan',
      'offer-mining',
      '--param',
      'nicho=x',
      '--param',
      'mercado=BR',
      '--by',
      'copywriter',
    );
    assert.equal(bad.code, 2);
    assert.match(bad.err, /Só o Luis ou o Orchestrator/);
  });
});

describe('Etapa 05: dados financeiros de sandbox', () => {
  test('fixture de sandbox: duplicados ignorados e recomendação marcada como simulada', () => {
    const fixture = path.join(
      import.meta.dirname,
      '..',
      '..',
      'commerce',
      'fixtures',
      'eventos-sandbox.json',
    );
    const r = me('commerce', 'ingest', '--file', fixture, '--sandbox');
    assert.equal(r.code, 0, r.err);
    assert.equal((r.out.match(/DUPLICADO/g) ?? []).length, 2);
    const rec = me(
      'finance',
      'recommend',
      '--sandbox',
      '--product',
      'produto-teste',
      '--from',
      '2026-12-10',
      '--to',
      '2026-12-12',
    );
    assert.equal(rec.code, 0, rec.err);
    assert.match(rec.out, /\[SANDBOX: dados simulados\] produto-teste/);
    const real = me(
      'finance',
      'recommend',
      '--product',
      'produto-teste',
      '--from',
      '2026-12-10',
      '--to',
      '2026-12-12',
    );
    assert.doesNotMatch(real.out, /SANDBOX/);
  });
});

describe('Etapa 06: me intel', () => {
  test('score ordena, aplica a regra de evidência; diff e dedupe entre rodadas', () => {
    const just = Object.fromEntries(
      [
        'demanda',
        'margem',
        'desenvolvimento',
        'primeiraVenda',
        'aquisicao',
        'investimento',
        'diferenciacao',
        'automacao',
        'escalabilidade',
        'internacional',
      ].map((k) => [k, 'motivo']),
    );
    const parts = {
      demanda: 16,
      margem: 16,
      desenvolvimento: 8,
      primeiraVenda: 8,
      aquisicao: 6,
      investimento: 9,
      diferenciacao: 3,
      automacao: 4,
      escalabilidade: 4,
      internacional: 3,
    };
    const file = path.join(dataDir, 'scores.json');
    fs.writeFileSync(
      file,
      JSON.stringify([
        {
          id: 'forte',
          score: { parts, justifications: just, confidence: 'media' },
          evidence: [
            { url: 'https://a.com/1', kind: 'demanda_observada' },
            { url: 'https://b.com/1', kind: 'intencao_de_compra' },
            { url: 'https://c.com/1', kind: 'compra_comprovada' },
          ],
        },
        { id: 'fraca', score: { parts, justifications: just, confidence: 'baixa' }, evidence: [] },
      ]),
    );
    const r = me('intel', 'score', '--file', file);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, / 77 +media +finalista +forte/);
    assert.match(r.out, /investigar +fraca .*confiança baixa/);
    // Pela entrada padrão (papéis sem escrita no disco): mesmo resultado; lixo vira erro de validação.
    const piped = spawnSync(process.execPath, [main, 'intel', 'score', '--file', '-'], {
      env,
      encoding: 'utf8',
      input: fs.readFileSync(file, 'utf8'),
    });
    assert.equal(piped.status, 0, piped.stderr);
    assert.equal(piped.stdout, r.out);
    const junk = spawnSync(process.execPath, [main, 'intel', 'score', '--file', '-'], {
      env,
      encoding: 'utf8',
      input: 'não é json',
    });
    assert.equal(junk.status, 2);
    assert.match(junk.stderr, /JSON inválido na entrada padrão/);
    // Inline (guarda dos papéis aceita texto entre aspas simples): mesmo resultado.
    const inl = me('intel', 'score', '--data', fs.readFileSync(file, 'utf8'));
    assert.equal(inl.code, 0, inl.err);
    assert.equal(inl.out, r.out);
    assert.match(me('intel', 'score', '--data', '{quebrado').err, /JSON inválido em --data/);
    const prev = path.join(dataDir, 'reg-a.json');
    const next = path.join(dataDir, 'reg-b.json');
    const p = (amountCents: number, capturedAt: string) => ({
      product: 'X',
      url: 'u',
      amountCents,
      currency: 'BRL',
      capturedAt,
    });
    fs.writeFileSync(
      prev,
      JSON.stringify([
        { id: 'a', name: 'Gerador de recibos', updatedAt: '2026-12-01', prices: [p(1000, '2026-12-01')] },
      ]),
    );
    fs.writeFileSync(
      next,
      JSON.stringify({
        opportunities: [
          { id: 'a', name: 'Gerador de recibos', updatedAt: '2026-12-13', prices: [p(1500, '2026-12-13')] },
          { id: 'b', name: 'Gerador recibos', updatedAt: '2026-12-13' },
        ],
      }),
    );
    const d = me('intel', 'diff', '--prev', prev, '--next', next);
    assert.equal(d.code, 0, d.err);
    assert.match(d.out, /Novas: b/);
    assert.match(d.out, /Preço a \/ X: 10\.00 -> 15\.00 BRL \(50%\)/);
    assert.match(me('intel', 'review', '--prev', prev, '--next', next).out, /Reavaliar: a/);
    assert.match(me('intel', 'dedupe', '--file', next).out, /Possível duplicata: a, b/);
    assert.equal(me('intel', 'score', '--file', path.join(dataDir, 'nao-existe.json')).code, 2);
    // caminho relativo à raiz do repositório (arquivo versionado) também é aceito
    assert.equal(
      me('intel', 'dedupe', '--file', 'package.json').code,
      2,
      'package.json não é registro: erro de validação, não de caminho',
    );
    assert.match(me('intel', 'dedupe', '--file', 'package.json').err, /Esperado um array/);
    assert.match(me('intel', 'dedupe', '--file', '../fora.json').err, /fora do MoneyEngine|não encontrado/);
  });
});
