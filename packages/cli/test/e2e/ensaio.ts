/**
 * Ensaio manual da Calda com a fila e a CLI reais, sem um segundo executor.
 * Cada papel recebe o mesmo banco isolado. Nada agenda tarefas ou chama modelos.
 */
import fs from 'node:fs';
import path from 'node:path';
import { AgentRegistry, parseWorkflow, planWorkflow, TaskQueue } from '../../../core/src/index.ts';
import { isManaged, managedRoot } from '../../../memory/src/portable.ts';
import { Vault } from '../../../memory/src/vault.ts';
import { findRootDir, loadConfig, ValidationError } from '../../../shared/src/index.ts';

const rows = [
  [
    'plan',
    'orchestrator',
    'ops.plan',
    'Abrir o ensaio controlado',
    'Separar evidências e hipóteses. Consultar a memória e transmitir o recorte da pesquisa ao Offer Hunter.',
    'Plano, responsáveis e bloqueios',
    'Sem compra, contato, lançamento ou troca de produto',
  ],
  [
    'opportunity',
    'offer-hunter',
    'offer.mine',
    'Investigar uma oportunidade de uso da Calda',
    'Pesquisar dor e público em fonte primária aberta. Conectar ao registro original B01 e explicar sua pontuação sem inventar venda.',
    'Problema observável com referência pública',
    'URL, data, fato, hipótese e limite do sinal',
  ],
  [
    'analysis',
    'market-researcher',
    'offer.validate',
    'Avaliar demanda e concorrência',
    'Confrontar o achado com pelo menos duas fontes independentes e alternativas de mercado. Distinguir indício de intenção real de compra.',
    'Análise comercial verificável',
    'Links, fontes datadas, concorrência e lacunas',
  ],
  [
    'viability',
    'financial-analyst',
    'finance.viability',
    'Calcular margem e teto de aquisição',
    'Reproduzir cenário da Calda com o motor do projeto. Separar taxas, reserva, CAC, custos e margem hipotéticos do realizado.',
    'Memória de cálculo, cenários e limites',
    'Premissas documentadas e valores em BRL sem receita inventada',
  ],
  [
    'feature',
    'product-developer',
    'product.component',
    'Conferir o uso prometido',
    'Verificar no código e nos testes da Calda se o recorte proposto é demonstrável. Reportar limitações da licença e da entrega.',
    'Parecer com teste real',
    'Vínculo entre funcionalidade, fonte e teste executado',
  ],
  [
    'interface',
    'designer',
    'design.ui',
    'Criar amostra visual revisável',
    'Preparar uma peça HTML original em data/creative/ensaio-12-1 com exemplo numérico fictício correto, contraste e recursos locais.',
    'Peça original em HTML',
    'Revisão visual e acessibilidade, sem publicação',
  ],
  [
    'proposal',
    'copywriter',
    'copy.sales_page',
    'Redigir uma mensagem sobre a Calda',
    'Criar título, descrição e chamada para ação baseados nas funcionalidades confirmadas e no visual. Sem promessas de ganhos.',
    'Mensagem em rascunho',
    'Clareza sobre licença, limitações e exemplo fictício',
  ],
  [
    'creative',
    'creative-producer',
    'creative.image',
    'Produzir peça utilizável',
    'Usar a peça do Designer e a comunicação aprovada tecnicamente como insumos para renderizar um PNG 1080 por 1350 em data/creative/ensaio-12-1. Preservar originais.',
    'Arquivo renderizado em rascunho',
    'Dimensões, origem e conferência do material',
  ],
  [
    'campaign-spec',
    'traffic-manager',
    'ads.plan',
    'Analisar campanha simulada',
    'Calcular indicadores a partir de uma hipótese de tráfego e do teto financeiro informado. Explicitar critério de pausa e custo real zero.',
    'Análise de simulação',
    'Sem API de anúncios, lançamento ou orçamento real',
  ],
  [
    'organic',
    'organic-growth',
    'organic.content',
    'Detalhar distribuição orgânica',
    'Relacionar a peça e a hipótese aos dias adequados do calendário atual. Propor sequência, métrica e condição de aprendizagem.',
    'Plano orgânico curto',
    'Sem rosto, identificação de rascunho e sem postagem',
  ],
  [
    'support',
    'customer-success',
    'support.answer_kb',
    'Ensaiar suporte',
    'Simular atendimento sem PII sobre recuperação de acesso à Calda, confirmar comportamento pela base e indicar escalonamento.',
    'Atendimento fictício verificável',
    'Sem contato, licença real, solicitação de senha ou reembolso',
  ],
  [
    'final-audit',
    'auditor',
    'audit.quality',
    'Verificar entregas cruzadas',
    'Conferir resultados e limitações das etapas anteriores, cálculo, arquivos, permissões e passos humanos.',
    'Parecer com ressalvas e evidências',
    'Identificar pendências e distinguir teste de validação externa',
  ],
  [
    'report',
    'orchestrator',
    'ops.report',
    'Consolidar e registrar aprendizado',
    'Consolidar o ensaio e registrar aprendizado verificável no MoneyEngine Brain. Manter bloqueios de lançamento, publicação e gasto.',
    'Resumo, pendências e registro de memória',
    'Evidências por tarefa e nota legível na memória',
  ],
] as const;

export function rehearsal(agents: AgentRegistry) {
  return parseWorkflow(
    {
      id: 'ensaio-calda',
      name: 'Homologação operacional da Calda',
      description: 'Ensaio sequencial com dados fictícios, fontes públicas e entregas em rascunho.',
      steps: rows.map(([key, agent, type, title, objective, expectedResult, criterion], i) => ({
        key,
        agent,
        type,
        title,
        objective,
        expectedResult,
        acceptanceCriteria: [criterion],
        dependsOn: i === 0 ? [] : [rows[i - 1]?.[0]],
      })),
    },
    agents,
  );
}

export function correctionParent(args: string[], queue: Pick<TaskQueue, 'get'>) {
  const flag = (name: string) => args[args.indexOf(name) + 1];
  if (
    flag('--from') !== 'orchestrator' ||
    !args.includes('--parent') ||
    args.filter((x) => x === '--from').length !== 1 ||
    args.filter((x) => x === '--parent').length !== 1 ||
    args.some(
      (x) =>
        x.startsWith('--') &&
        ![
          '--from',
          '--parent',
          '--to',
          '--type',
          '--title',
          '--objective',
          '--criteria',
          '--depends',
          '--product',
          '--expected',
        ].includes(x),
    )
  )
    throw new ValidationError('Delegação restrita ao Orchestrator do ensaio.');
  const parent = queue.get(flag('--parent') ?? '');
  if (
    parent.agent !== 'orchestrator' ||
    parent.status !== 'succeeded' ||
    parent.inputs.runId !== 'calda-12-1' ||
    parent.inputs.step !== 'report'
  )
    throw new ValidationError('Use a tarefa de relatório concluída do ensaio como origem.');
  return parent.id;
}

async function main() {
  const root = findRootDir();
  const local = path.join(root, 'data');
  const db = path.join(local, 'homologacao-12-1');
  const brain = managedRoot(local);
  for (const dir of [local, db]) {
    const s = fs.lstatSync(dir, { throwIfNoEntry: false });
    if (s && !s.isDirectory()) throw new ValidationError('Ensaio requer diretório local isolado.');
  }
  if (!isManaged(new Vault({ root: brain })))
    throw new ValidationError(
      'Instale a memória reconstruída primeiro. Este ensaio não usa cofres externos.',
    );
  Object.assign(process.env, {
    MONEYENGINE_ENV: 'test',
    MONEYENGINE_SKIP_DOTENV: '1',
    MONEYENGINE_DATA_DIR: db,
    MONEYENGINE_BRAIN_PATH: brain,
    MONEYENGINE_LOG_DIR: path.join(db, 'logs'),
    MONEYENGINE_EXECUTOR: 'ensaio-local',
  });
  const [cmd, sub, by] = process.argv.slice(2);
  if (cmd === 'plan' && sub === '--by' && by === 'orchestrator') {
    const agents = AgentRegistry.load(root);
    const { limits } = loadConfig();
    const queue = new TaskQueue({ dbPath: path.join(db, 'moneyengine.db'), agents, limits });
    try {
      const { runId, tasks } = planWorkflow(queue, rehearsal(agents), {
        createdBy: by,
        runId: 'calda-12-1',
        productId: 'b01-confeitaria',
      });
      console.log(runId, tasks.length);
      for (const t of tasks) console.log(t.id, t.agent, t.status, t.title);
    } finally {
      queue.close();
    }
    return;
  }
  const allowed: Record<string, string[]> = {
    status: [''],
    tasks: ['delegate', 'list', 'next', 'show', 'message', 'complete', 'fail', 'events'],
    workflows: ['status', 'report'],
    brain: ['read', 'context', 'recall', 'search', 'checkpoint', 'new'],
    tools: ['list', 'matrix'],
    agents: ['show', 'list'],
  };
  if (!allowed[cmd ?? '']?.includes(sub ?? '')) throw new ValidationError('Comando fora do ensaio.');
  if (cmd === 'brain' && ['new', 'checkpoint'].includes(sub ?? '') && !process.argv.includes('--agent'))
    throw new ValidationError('Identifique o agente.');
  if (cmd === 'tasks' && sub === 'delegate') {
    const args = process.argv.slice(4);
    const queue = new TaskQueue({
      dbPath: path.join(db, 'moneyengine.db'),
      agents: AgentRegistry.load(root),
      limits: loadConfig().limits,
    });
    try {
      correctionParent(args, queue);
    } finally {
      queue.close();
    }
  }
  await import('../../src/main.ts');
}

if (import.meta.main) await main();
