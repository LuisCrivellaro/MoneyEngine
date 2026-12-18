#!/usr/bin/env node
/**
 * `me`: linha de comando do MoneyEngine (central de comando atual, sem interface web).
 * Uso: npm run me -- <comando>   ou   node packages/cli/src/main.ts <comando>
 */
import fs from 'node:fs';
import path from 'node:path';
import { addRevocation, licenseIdFor } from '../../commerce/src/fulfillment.ts';
import { buyerRefFromEmail } from '../../commerce/src/hotmart.ts';
import {
  AgentRegistry,
  loadWorkflows,
  PRIORITIES,
  planWorkflow,
  TASK_STATUSES,
  TaskQueue,
} from '../../core/src/index.ts';
import { buildStatic } from '../../factory/src/build-static.ts';
import { generateLicenseKeys, signLicense } from '../../factory/src/license.ts';
import { iconJobs, type PwaConfig } from '../../factory/src/pwa.ts';
import { serveStatic } from '../../factory/src/serve-static.ts';
import { CURRENCIES, formatMoney, LedgerStore, roas, summarize } from '../../finance/src/index.ts';
import { NOTE_TYPE_NAMES, type NoteType, Vault, type VaultActor } from '../../memory/src/index.ts';
import { PermissionDeniedError } from '../../shared/src/index.ts';
import { renderHtmlToPng } from '../../toolkit/src/browser.ts';
import { portableBrain } from './brain-portable.ts';
import { requireHuman } from './human.ts';
import { integrationsCmd } from './integrations.ts';
import { intel } from './intel.ts';
import { USAGE as MARKETING_USAGE, marketingCmd } from './marketing.ts';
import {
  central,
  commerce,
  financeRecommend,
  improve,
  logs,
  routines,
  tasksOps,
  tick,
  workflowsOps,
} from './ops.ts';
import { salesCmd } from './sales.ts';
import { licenseKeyEnvName, productionAppConfigProblems } from './sales-prod.ts';
import {
  createLogger,
  type FmValueLike,
  loadConfig,
  MoneyEngineError,
  oneOf,
  slug,
  ValidationError,
} from './support.ts';
import { agentsSync, finance, openbot, report, run, type TeamContext, tasksProtocol } from './team.ts';
import { audit, browse, creative, financeExtra, research, tools } from './tools.ts';

interface Args {
  pos: string[];
  flags: Record<string, string | true>;
  multi: Record<string, string[]>;
}

function parseArgs(argv: string[]): Args {
  const pos: string[] = [];
  const flags: Record<string, string | true> = {};
  const multi: Record<string, string[]> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        i++;
        flags[key] = next;
        multi[key] = [...(multi[key] ?? []), next];
      } else flags[key] = true;
    } else pos.push(a);
  }
  return { pos, flags, multi };
}

const flag = (a: Args, k: string): string | undefined =>
  typeof a.flags[k] === 'string' ? (a.flags[k] as string) : undefined;
const need = (a: Args, k: string): string => {
  const v = flag(a, k);
  if (!v) throw new ValidationError(`Parâmetro obrigatório: --${k}`);
  return v;
};
/** Escreve uma linha e devolve 0 (código de saída de sucesso). */
const out = (s = ''): 0 => {
  process.stdout.write(`${s}\n`);
  return 0;
};
const json = (v: unknown): 0 => out(JSON.stringify(v, null, 2));

const config = loadConfig();
// A central e os comandos da CLI consultam o mesmo cofre ativo. Não grava no .env.
if (config.brainPath) process.env.MONEYENGINE_BRAIN_PATH = config.brainPath;
if (config.claudeCliPath) process.env.CLAUDE_CLI_PATH = config.claudeCliPath;
const VERSION = JSON.parse(fs.readFileSync(path.join(config.rootDir, 'package.json'), 'utf8'))
  .version as string;
const logger = createLogger('cli', { logDir: config.logDir });
const dbPath = path.join(config.dataDir, 'moneyengine.db');

function agents() {
  return AgentRegistry.load(config.rootDir);
}
function queue() {
  return new TaskQueue({ dbPath, agents: agents(), limits: config.limits, logger });
}
function vault(agentId?: string): Vault {
  if (!config.brainPath) throw new ValidationError('MONEYENGINE_BRAIN_PATH não definido no .env');
  const base = new Vault({ root: config.brainPath });
  if (!agentId) return base;
  const actor: VaultActor =
    agentId === 'luis'
      ? { id: 'luis', writeScopes: 'all' }
      : (() => {
          const def = agents().get(agentId);
          return { id: def.id, name: def.name, writeScopes: def.permissions.vaultWrite };
        })();
  return base.as(actor);
}

const team: TeamContext = {
  config,
  agents,
  queue,
  ledger: () => new LedgerStore(dbPath),
  vault,
  out,
};

function parsePairs(pairs: string[]): Record<string, FmValueLike> {
  const o: Record<string, FmValueLike> = {};
  for (const p of pairs) {
    const i = p.indexOf('=');
    if (i < 1) throw new ValidationError(`Par inválido (use chave=valor): ${p}`);
    const k = p.slice(0, i);
    const v = p.slice(i + 1);
    o[k] =
      v === ''
        ? null
        : v === 'true'
          ? true
          : v === 'false'
            ? false
            : /^-?\d+(\.\d+)?$/.test(v)
              ? Number(v)
              : v;
  }
  return o;
}

const HELP = `MoneyEngine ${VERSION} — Discover. Build. Sell. Scale.

  me status                                   Estado geral (cofre, fila, aprovações, pausa)
  me doctor [--strict]                        Verifica ambiente e configuração

  me brain install | verify                   Instala a base local ou verifica a cópia existente
  me brain export [--include "pasta/nota.md"] Exporta a base e as notas selecionadas
  me brain restore --file pacote.me-brain.json Restaura só em pasta nova
  me brain context                            Estado atual e fase (CHECKPOINT/MASTER_CONTEXT)
  me brain search "termos" [--type T] [--limit N]
  me brain recall "tema"                      Decisões, aprendizados, erros e estratégias sobre o tema
  me brain read <nota>
  me brain new <tipo> "Título" [--agent ID] [--body-stdin]   Corpo opcional pela entrada padrão
  me brain set <nota> chave=valor ... [--agent ID]
  me brain checkpoint --summary "..." [--tool claude-code] [--agent ID] [--detail "..."] [--state "linha" ...]
  me brain merge-base [--apply]               Copia ao cofre externo só as notas de resources/brain que faltam (nunca sobrescreve; --apply só no terminal do Luis)

  me agents list | show <id> [--prompt]
  me agents sync [--check]                    Gera .claude/agents/<id>.md a partir de agents/<id>/
  me tasks add --agent ID --type T --title "..." [--objective "..."] [--criteria "..." ...] [--expected "..."]
               [--param chave=valor ...] [--product P] [--priority low|normal|high|urgent]
               [--depends id,id] [--sensitive publish,...] [--cost CENTAVOS] [--approval] [--key IDEMPOTENCIA]
  me tasks list [--status S] [--agent ID] [--json]
  me tasks show <id> [--json]
  me tasks next --agent ID [--claim] [--json]  Próxima tarefa pronta; --claim reserva e mostra a mensagem
  me tasks delegate --from ID --parent TASK --to ID --type T --title "..." --objective "..." --criteria "..." ...
               [--context "..."] [--evidence "..." ...] [--files "..." ...] [--constraints "..." ...]
               [--expected "..."] [--depends id,id] [--product P] [--sensitive publish,...]
  me tasks message <id> --from ID --to ID|luis --status in_progress|blocked|needs_approval|done|partial --next "..."
               [--blockers "..." ...] [--evidence "..." ...] [--text "..."]
  me tasks complete <id> --worker W --result '<json>' | --result-file F
  me tasks fail <id> --worker W --error "..." [--no-retry]
  me tasks cancel <id> --reason "..." [--by luis]
  me tasks requeue <id> --by luis --reason "..."
  me tasks recover                            Recupera tarefas de workers que caíram
  me approvals list
  me approvals approve|reject <taskId> --by luis [--note "..."]
  me ops status | pause --by luis|orchestrator|auditor --reason "..." | resume --by luis
  me report [--since AAAA-MM-DD] [--save]     Relatório consolidado (fila, aprovações, execuções, custo)
  me run --executor claude-code|openbot [--agent ID,ID] [--run RUN_ID] [--limit N] [--parallel] [--timeout-min M]
  me openbot status | setup | install [--apply]
  me workflows list | plan <id> --param chave=valor ... [--product P] [--by orchestrator]
  me products new <slug> --name "Nome"
  me products build <slug> [--version V] [--env producao]  Build estático (PWA); produção usa src/config.producao.ts
  me products serve <slug> [--port 4173]      Serve o build em localhost para avaliar (offline, instalação)
  me products icons <slug> [--svg design/icon.svg]  PNGs do manifesto a partir do SVG (Edge)
  me products license keygen <slug> [--force]  Par de chaves de TESTE (privada em data/keys, fora do git)
  me products license keygen <slug> --env producao   Par de PRODUÇÃO (uma vez; nunca sobrescreve)
  me products license issue <slug> --buyer E   Código de licença de TESTE (e-mail vira hash, não é guardado)
      [--plan P] [--days N] [--order ID]
  me products license revoke <slug> --lic ID   Cancela um código (lista revoked.json do app)
      [--out arquivo]
  me sales check                              Valida catálogo, páginas de venda e bloqueios de publicação
  me sales serve [--port 4180]                Páginas, checkout de TESTE, webhook, área do cliente e Command Center
  me sales serve --env producao               Produção na hospedagem (exige SALES_PRODUCTION_APPROVED=sim; docs/lancamento/hospedagem.md)
  me sales admin-token                        Gera token novo do Command Center (mostrado uma vez)
  me sales simulate <EVENTO> --product P --email E [--transaction T]   Evento Hotmart simulado (teste)
  me sales deliver (entregas, feedback e recuperação de carrinho) | reprocess | status [--json] | report [--from --to] [--json]
  me sales backup [--env producao]  (cópia consistente do banco em data/backups; contém dados de clientes)
  me sales reconcile --file vendas.json | support [context <ticket>] | launch <slug> [--json]
  me integrations status|check|env-example|send-emails|conversions|sync-hotmart|meta-insights|alerts
  ${MARKETING_USAGE}
  me finance summary --from AAAA-MM-DD --to AAAA-MM-DD [--currency BRL]
  me finance policy show
  me finance max-cac --price C [--platform-fee-bps N] [--platform-fixed C] [--tax-bps N] [--refund-bps N]
               [--infra C] [--support C] [--ai C] [--margin-bps N] [--json]
  me finance check-spend --amount C [--spent-today C] [--spent-month C] [--profit C] [--cac C] [--cash C]
  me finance reconcile --from AAAA-MM-DD --to AAAA-MM-DD --external-file export.json
  me finance unit --price C --cac C [--platform-fee-bps N] [--platform-fixed C] [--tax-bps N] [--refund-bps N]
               [--infra C] [--support C] [--ai C]   Lucro por venda, ROAS de equilíbrio
  me finance ads --spend C --impressions N --clicks N --conversions N [--revenue C] [--max-cac C]
  me finance utm --url U --source S --medium M --campaign C [--content X] [--term T]

  me tools list [--agent ID] [--json] | show <id> | matrix | publish   Catálogo e matriz (configs/tools.json)
  me research sources | hn "termo" [--tags show_hn] [--recent] | appstore "termo" [--country br]
              | reviews <idApp> [--country br]     Fontes públicas oficiais ([--json] com fonte e data)
              [--fresh] [--max-age-hours N]      Cache local de 24h em data/research-cache (0 = sem cache)
  me intel score --file f.json|- | --data '[...]' | dedupe [--file reg.json] | diff --prev a.json [--next b.json]
           | review --prev a.json [--next b.json]   Pontuação 0-100, duplicatas e mudanças entre rodadas
  me browse <url> [--screenshot arq.png] [--full] [--json]   Lê página pública no Edge (para em captcha)
  me creative formats | render --template F --formats a,b --out DIR [--name N] [--var k=v ...]
              | narrate --text "..." --out f.wav | video --images a,b --format ID --out f.mp4
                [--seconds N] [--audio f.wav] [--captions-file linhas.txt]
  me audit a11y <url> | --html F | deps | code [--target pasta]
`;

async function main(argv: string[]): Promise<number> {
  const a = parseArgs(argv);
  const [cmd, sub, ...rest] = a.pos;
  if ((a.flags.version && !cmd) || cmd === 'version') return out(VERSION);
  if (!cmd || cmd === 'help' || a.flags.help) return out(HELP);

  switch (cmd) {
    case 'status': {
      const lines: string[] = [];
      try {
        const v = vault();
        const ctx = v.context();
        lines.push(`MoneyEngine Brain: acessível (${v.root})`);
        for (const l of ctx.checkpointState.slice(0, 7)) lines.push(`  ${l.replace(/\*\*/g, '')}`);
      } catch (err) {
        lines.push(
          `MoneyEngine Brain INACESSÍVEL: ${(err as Error).message}. Avise o usuário; não finja ter consultado a memória.`,
        );
      }
      const q = queue();
      const st = q.stats();
      const pause = q.pauseState();
      const pending = q.approvals({ pendingOnly: true }).length;
      lines.push(
        `Fila: ${
          Object.entries(st)
            .filter(([, n]) => n > 0)
            .map(([s, n]) => `${s}=${n}`)
            .join(' ') || 'vazia'
        } | Aprovações pendentes: ${pending} | Operação: ${pause.paused ? `PAUSADA (${pause.reason})` : 'ativa'}`,
      );
      lines.push(
        'Protocolo: CLAUDE.md do repo + skill moneyengine-brain. Buscar no cofre antes de criar; registrar ao terminar.',
      );
      q.close();
      out(lines.join('\n'));
      return 0;
    }

    case 'doctor': {
      const checks: [string, boolean, string][] = [];
      const major = Number(process.versions.node.split('.')[0]);
      checks.push(['Node >= 24', major >= 24, process.versions.node]);
      checks.push(['configs/operation.json', true, 'válido']);
      try {
        const r = agents();
        checks.push(['Agentes', r.list().length === 12, `${r.list().length} definidos`]);
        const w = loadWorkflows(config.rootDir, r);
        checks.push(['Workflows', w.length > 0, `${w.length} definidos`]);
      } catch (err) {
        checks.push(['Agentes/Workflows', false, (err as Error).message]);
      }
      try {
        const v = vault();
        checks.push(['MoneyEngine Brain', true, v.root]);
      } catch (err) {
        checks.push(['MoneyEngine Brain', false, (err as Error).message]);
      }
      try {
        const q = queue();
        checks.push(['Banco local (SQLite)', true, dbPath]);
        q.close();
      } catch (err) {
        checks.push(['Banco local (SQLite)', false, (err as Error).message]);
      }
      // O diagnóstico não precisa ler conteúdo de credenciais.
      for (const [name, ok, detail] of checks) out(`${ok ? 'OK  ' : 'FALHA'} ${name}: ${detail}`);
      const failed = checks.filter((c) => !c[1]).length;
      return failed && a.flags.strict ? 1 : 0;
    }

    case 'brain': {
      const actorId = flag(a, 'agent');
      if (actorId === 'luis') requireHuman(actorId, config.limits.approval.approvers, 'Memória');
      switch (sub) {
        case 'install':
        case 'restore':
        case 'export':
        case 'verify':
        case 'merge-base':
          return portableBrain(team, sub, a);
        case 'context': {
          const c = vault().context();
          out('Estado atual:');
          for (const l of c.checkpointState) out(`  ${l}`);
          out('Fase:');
          for (const l of c.phase) out(`  ${l}`);
          return 0;
        }
        case 'search': {
          const q = rest.join(' ');
          const hits = vault().search(q, { type: flag(a, 'type'), limit: Number(flag(a, 'limit') ?? 10) });
          if (!hits.length) return out('Nada encontrado.');
          for (const h of hits)
            out(
              `${h.path}  [${[h.type, h.status, h.evidence].filter(Boolean).join('/')}]${h.snippet ? `\n    ${h.snippet}` : ''}`,
            );
          return 0;
        }
        case 'recall': {
          const r = vault().recall(rest.join(' '));
          const label: Record<string, string> = {
            decisions: 'Decisões',
            learnings: 'Aprendizados',
            errors: 'Erros',
            experiments: 'Experimentos',
            winningStrategies: 'Estratégias vencedoras',
            failedStrategies: 'Estratégias fracassadas',
          };
          for (const [k, hits] of Object.entries(r)) {
            out(`${label[k]}: ${hits.length ? '' : 'nenhum registro'}`);
            for (const h of hits) out(`  - ${h.path} [${h.status ?? ''}/${h.evidence ?? ''}]`);
          }
          return 0;
        }
        case 'read': {
          const n = vault().read(rest.join(' '));
          out(n.raw);
          return 0;
        }
        case 'new': {
          const [type, ...title] = rest;
          const t = oneOf(type, 'tipo', NOTE_TYPE_NAMES) as NoteType;
          let body: string | undefined;
          if (a.flags['body-stdin'] !== undefined) {
            if (a.flags['body-stdin'] !== true || !actorId || process.stdin.isTTY)
              throw new ValidationError('Use --agent ID e envie o corpo pela entrada padrão.');
            const chunks: Buffer[] = [];
            let size = 0;
            for await (const chunk of process.stdin) {
              size += chunk.length;
              if (size > 65536) throw new ValidationError('Corpo maior que 64 KiB.');
              chunks.push(chunk);
            }
            body = Buffer.concat(chunks).toString('utf8').trim();
            if (!body || body.includes('\0') || body.includes('\uFFFD'))
              throw new ValidationError('Informe um texto UTF-8 válido e não vazio.');
          }
          const note = await vault(actorId).createNote(t, title.join(' '), { body });
          out(`Criada: ${note.path}`);
          return 0;
        }
        case 'set': {
          const [note, ...pairs] = rest;
          if (!note) throw new ValidationError('Informe a nota');
          const r = await vault(actorId).updateNote(note, { set: parsePairs(pairs) });
          out(`Atualizada: ${r.path}`);
          return 0;
        }
        case 'checkpoint': {
          const r = await vault(actorId).recordCheckpoint({
            tool: flag(a, 'tool') ?? 'claude-code',
            agent: actorId && actorId !== 'luis' ? agents().get(actorId).name : (actorId ?? 'Orchestrator'),
            summary: need(a, 'summary'),
            detail: flag(a, 'detail'),
            state: a.multi.state,
          });
          out(`Checkpoint registrado em ${r.path}`);
          return 0;
        }
      }
      break;
    }

    case 'agents': {
      if (sub === 'sync') return agentsSync(team, a);
      const r = agents();
      if (sub === 'show') {
        const d = r.get(rest[0] ?? '');
        return a.flags.prompt
          ? out(d.prompt)
          : json({ ...d, prompt: `(${d.prompt.length} caracteres; use --prompt)` });
      }
      for (const d of r.list()) out(`${d.id.padEnd(18)} ${d.runtime.model.padEnd(7)} ${d.role}`);
      return 0;
    }

    case 'tasks': {
      const handled = sub ? tasksProtocol(team, sub, a, rest) : null;
      if (handled !== null) return handled;
      const handledOps = sub ? tasksOps(team, sub, a, rest) : null;
      if (handledOps !== null) return handledOps;
      const approvers = config.limits.approval.approvers;
      const q = queue();
      try {
        switch (sub) {
          case 'add': {
            const by = flag(a, 'by') ?? 'luis';
            requireHuman(by, approvers, 'Criar tarefa');
            const t = q.submit(
              {
                agent: need(a, 'agent'),
                type: need(a, 'type'),
                title: need(a, 'title'),
                productId: flag(a, 'product') ?? null,
                priority: oneOf(flag(a, 'priority') ?? 'normal', 'priority', PRIORITIES),
                dependsOn: flag(a, 'depends')?.split(',').filter(Boolean),
                sensitiveActions: flag(a, 'sensitive')?.split(',').filter(Boolean),
                estimatedCostCents: flag(a, 'cost') ? Number(flag(a, 'cost')) : 0,
                requiresApproval: a.flags.approval === true,
                idempotencyKey: flag(a, 'key') ?? null,
                expectedResult: flag(a, 'expected'),
                acceptanceCriteria: a.multi.criteria,
                inputs: {
                  ...(flag(a, 'objective') ? { objective: flag(a, 'objective') } : {}),
                  ...Object.fromEntries(
                    Object.entries(parsePairs(a.multi.param ?? [])).map(([k, v]) => [k, String(v)]),
                  ),
                },
              },
              by,
            );
            out(`${t.id} ${t.status}${t.approvalReason ? ` (aprovação: ${t.approvalReason})` : ''}`);
            return 0;
          }
          case 'list': {
            const status = flag(a, 'status');
            const list = q.list({
              status: status ? oneOf(status, 'status', TASK_STATUSES) : undefined,
              agent: flag(a, 'agent'),
            });
            if (a.flags.json) return json(list);
            if (!list.length) return out('Nenhuma tarefa.');
            for (const t of list)
              out(`${t.id}  ${t.status.padEnd(17)} ${t.priority.padEnd(6)} ${t.agent.padEnd(18)} ${t.title}`);
            return 0;
          }
          case 'cancel': {
            const by = need(a, 'by');
            requireHuman(by, approvers, 'Cancelar tarefa');
            out(q.cancel(rest[0] ?? '', by, need(a, 'reason')).status);
            return 0;
          }
          case 'requeue': {
            const by = need(a, 'by');
            requireHuman(by, approvers, 'Reenfileirar tarefa');
            out(q.requeue(rest[0] ?? '', by, need(a, 'reason')).status);
            return 0;
          }
          case 'recover': {
            const r = q.recoverExpiredLeases();
            out(`${r.length} tarefa(s) recuperada(s)`);
            return 0;
          }
        }
      } finally {
        q.close();
      }
      break;
    }

    case 'approvals': {
      const q = queue();
      try {
        if (sub === 'list' || !sub) {
          const list = q.approvals({ pendingOnly: true });
          if (!list.length) return out('Nenhuma aprovação pendente.');
          for (const ap of list) {
            const t = q.get(ap.taskId);
            out(`${t.id}  ${t.agent}  ${t.title}\n    motivo: ${ap.reason}`);
          }
          return 0;
        }
        const id = rest[0] ?? '';
        const by = need(a, 'by');
        if (sub === 'approve' || sub === 'reject')
          requireHuman(by, config.limits.approval.approvers, sub === 'approve' ? 'Aprovar' : 'Rejeitar');
        if (sub === 'approve') return out(q.approve(id, by, flag(a, 'note')).status);
        if (sub === 'reject') return out(q.reject(id, by, flag(a, 'note')).status);
      } finally {
        q.close();
      }
      break;
    }

    case 'ops': {
      const q = queue();
      try {
        if (sub === 'pause') q.pause(need(a, 'by'), need(a, 'reason'));
        else if (sub === 'resume') {
          requireHuman(need(a, 'by'), config.limits.approval.approvers, 'Retomar a operação');
          q.resume(need(a, 'by'));
        } else if (sub && sub !== 'status') break;
        const p = q.pauseState();
        out(p.paused ? `PAUSADA por ${p.by} em ${p.at}: ${p.reason}` : 'Operação ativa');
        return 0;
      } finally {
        q.close();
      }
    }

    case 'report':
      return report(team, a);
    case 'central':
      return central(team, a);
    case 'logs':
      return logs(team, a);
    case 'routines':
      return routines(team, sub, a, rest);
    case 'tick':
      return tick(team, a);
    case 'improve':
      return improve(team, sub, a);
    case 'commerce':
      return commerce(team, sub, a);
    case 'sales':
      return salesCmd(team, sub, a, rest);

    case 'research':
      return research(team, sub, a, rest);
    case 'intel':
      return intel(team, sub, a);
    case 'browse':
      return browse(team, a, [sub ?? '', ...rest].filter(Boolean));
    case 'creative':
      return creative(team, sub, a);
    case 'audit':
      return audit(team, sub, a, rest);
    case 'tools':
      return tools(team, sub, a, rest);

    case 'run':
      return run(team, a);

    case 'openbot':
      return openbot(team, sub, a);

    case 'workflows': {
      const wfOps = sub ? await workflowsOps(team, sub, a, rest) : null;
      if (wfOps !== null) return wfOps;
      const r = agents();
      const wfs = loadWorkflows(config.rootDir, r);
      if (sub === 'plan') {
        const wf = wfs.find((w) => w.id === rest[0]);
        if (!wf)
          throw new ValidationError(`Workflow desconhecido: ${rest[0]} (${wfs.map((w) => w.id).join(', ')})`);
        // Quem inicia: o Luis (terminal dele) ou o Orchestrator (coordenação). Etapas sensíveis
        // continuam aguardando aprovação do Luis; outros agentes não iniciam workflows.
        const by = flag(a, 'by') ?? 'luis';
        if (config.limits.approval.approvers.includes(by))
          requireHuman(by, config.limits.approval.approvers, 'Iniciar workflow');
        else if (by !== 'orchestrator')
          throw new PermissionDeniedError(`Só o Luis ou o Orchestrator iniciam workflows (recebido: ${by}).`);
        const q = queue();
        try {
          const params = Object.fromEntries(
            Object.entries(parsePairs(a.multi.param ?? [])).map(([k, v]) => [k, String(v)]),
          );
          const plan = planWorkflow(q, wf, {
            params,
            productId: flag(a, 'product') ?? null,
            createdBy: by,
            runId: flag(a, 'run'),
          });
          out(`Run ${plan.runId}: ${plan.tasks.length} tarefa(s) na fila`);
          for (const t of plan.tasks)
            out(`  ${t.id} ${t.status.padEnd(17)} ${t.agent.padEnd(18)} ${t.title}`);
        } finally {
          q.close();
        }
        return 0;
      }
      for (const w of wfs)
        out(
          `${w.id.padEnd(22)} ${w.steps.length} etapas  params: ${w.params.join(', ') || '-'}  — ${w.name}`,
        );
      return 0;
    }

    case 'products': {
      if (sub === 'build') {
        const id = slug(rest[0], 'slug');
        const dir = path.join(config.rootDir, 'products', id);
        const buildEnv = flag(a, 'env') ?? 'teste';
        if (buildEnv !== 'teste' && buildEnv !== 'producao')
          throw new ValidationError('--env teste|producao');
        if (buildEnv === 'producao') {
          const prodCfg = path.join(dir, 'src', 'config.producao.ts');
          if (!fs.existsSync(prodCfg))
            throw new ValidationError(`Sem src/config.producao.ts em products/${id}`);
          const testKey =
            fs
              .readFileSync(path.join(dir, 'src', 'config.ts'), 'utf8')
              .match(/LICENSE_PUBLIC_KEY = '([^']*)'/)?.[1] ?? '';
          const problems = productionAppConfigProblems(fs.readFileSync(prodCfg, 'utf8'), testKey);
          if (problems.length)
            throw new ValidationError(`config.producao.ts não está pronto: ${problems.join('; ')}.`);
        }
        const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'product.json'), 'utf8')) as {
          pwa?: PwaConfig;
          build?: { copy?: { from: string; to: string }[] };
        };
        const r = buildStatic({
          rootDir: config.rootDir,
          entry: `products/${id}/src/main.ts`,
          allowedDirs: [`products/${id}/src`, 'packages/factory/src', 'packages/shared/src'],
          publicDir: fs.existsSync(path.join(dir, 'public')) ? `products/${id}/public` : undefined,
          copy: (manifest.build?.copy ?? []).map((x) => ({ from: `products/${id}/${x.from}`, to: x.to })),
          outDir: path.join(dir, 'dist'),
          version: flag(a, 'version') ?? Date.now().toString(36),
          pwa: manifest.pwa,
          substitute:
            buildEnv === 'producao'
              ? { [`products/${id}/src/config.ts`]: `products/${id}/src/config.producao.ts` }
              : undefined,
        });
        out(
          `Build${buildEnv === 'producao' ? ' de PRODUÇÃO' : ''} em products/${id}/dist: ${r.modules.length} módulos, ${r.files.length} arquivos. Entrada: ${r.entryUrl}`,
        );
        return 0;
      }
      if (sub === 'serve') {
        const id = slug(rest[0], 'slug');
        const port = Number(flag(a, 'port') ?? 4173);
        await serveStatic(path.join(config.rootDir, 'products', id, 'dist'), port);
        out(
          `Servindo products/${id}/dist em http://localhost:${port}/ (só nesta máquina). Ctrl+C para parar.`,
        );
        return new Promise<number>(() => {});
      }
      if (sub === 'icons') {
        const id = slug(rest[0], 'slug');
        const dir = path.join(config.rootDir, 'products', id);
        const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'product.json'), 'utf8')) as {
          pwa?: PwaConfig;
        };
        if (!manifest.pwa) throw new ValidationError(`products/${id}/product.json sem bloco pwa`);
        const svgFile = path.join(dir, flag(a, 'svg') ?? 'design/icon.svg');
        if (!path.resolve(svgFile).startsWith(path.resolve(dir) + path.sep))
          throw new ValidationError('--svg precisa ficar dentro da pasta do produto');
        const jobs = iconJobs(fs.readFileSync(svgFile, 'utf8'), manifest.pwa.icons);
        for (const j of jobs) {
          await renderHtmlToPng(j.html, path.join(dir, 'public', j.file), { width: j.size, height: j.size });
          out(`products/${id}/public/${j.file} (${j.size}x${j.size})`);
        }
        return 0;
      }
      if (sub === 'license') {
        const action = rest[0];
        const id = slug(rest[1], 'slug');
        const keyFile = path.join(config.dataDir, 'keys', `${id}-teste.json`);
        if (action === 'keygen' && flag(a, 'env') === 'producao') {
          // Produção: nunca troca uma chave existente (licenças vendidas deixariam de valer).
          const prodFile = path.join(config.dataDir, 'keys', `${id}-producao.json`);
          if (fs.existsSync(prodFile))
            throw new ValidationError(
              `Já existe chave de PRODUÇÃO para ${id}. Ela não é trocada por este comando.`,
            );
          const k = await generateLicenseKeys();
          fs.mkdirSync(path.dirname(prodFile), { recursive: true });
          fs.writeFileSync(
            prodFile,
            JSON.stringify(
              { environment: 'producao', product: id, createdAt: new Date().toISOString(), ...k },
              null,
              2,
            ),
            { mode: 0o600, flag: 'wx' },
          );
          out(
            `Chave de PRODUÇÃO criada em data/keys/${id}-producao.json (fora do git). Guarde uma cópia no gerenciador de senhas.`,
          );
          out(`Chave pública (vai em src/config.producao.ts): ${k.publicKey}`);
          return out(
            `Chave privada: cole o campo privateKey do arquivo no segredo ${licenseKeyEnvName(id)} da hospedagem. Não envie por chat.`,
          );
        }
        if (action === 'keygen') {
          if (fs.existsSync(keyFile) && !a.flags.force)
            throw new ValidationError(
              `Já existe chave de teste para ${id}. Use --force para trocar (códigos antigos deixam de valer).`,
            );
          const k = await generateLicenseKeys();
          fs.mkdirSync(path.dirname(keyFile), { recursive: true });
          fs.writeFileSync(
            keyFile,
            JSON.stringify(
              { environment: 'teste', product: id, createdAt: new Date().toISOString(), ...k },
              null,
              2,
            ),
            { mode: 0o600 },
          );
          out(`Chave de TESTE criada (privada em data/keys/${id}-teste.json, fora do git).`);
          return out(`Chave pública (vai no app): ${k.publicKey}`);
        }
        if (action === 'issue') {
          if (!fs.existsSync(keyFile))
            throw new ValidationError(`Sem chave de teste: rode me products license keygen ${id}`);
          const k = JSON.parse(fs.readFileSync(keyFile, 'utf8')) as { privateKey: string };
          const days = flag(a, 'days');
          const iat = Math.floor(Date.now() / 1000);
          const lic = licenseIdFor('teste', flag(a, 'order') ?? `manual-${Date.now()}`);
          const token = await signLicense(
            {
              v: 1,
              lic,
              product: id,
              plan: flag(a, 'plan') ?? 'vitalicia',
              buyerRef: buyerRefFromEmail(need(a, 'buyer')),
              iat,
              exp: days ? iat + Number(days) * 86_400 : null,
            },
            k.privateKey,
          );
          out(`Licença de TESTE ${lic} (só vale com a chave de teste):`);
          return out(token);
        }
        if (action === 'revoke') {
          const file = flag(a, 'out') ?? path.join(config.rootDir, 'products', id, 'public', 'revoked.json');
          const cur = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as unknown) : [];
          const next = addRevocation(cur, need(a, 'lic'));
          fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
          return out(
            `Licença cancelada. Lista com ${next.length} código(s): ${path.relative(config.rootDir, file) || file}`,
          );
        }
        throw new ValidationError('Use: me products license keygen|issue|revoke <slug>');
      }
      if (sub !== 'new') break;
      const id = slug(rest[0], 'slug');
      if (id.startsWith('_')) throw new ValidationError('slug reservado');
      const name = need(a, 'name').trim();
      // O nome entra em JSON, HTML, SVG e código: só letras, números, espaço e pontuação simples.
      if (!/^[\p{L}\p{N}][\p{L}\p{N} .,:()-]{1,59}$/u.test(name))
        throw new ValidationError('--name: 2 a 60 caracteres (letras, números, espaço e . , : ( ) -)');
      const shortName = name.slice(0, 12).trim();
      const src = path.join(config.rootDir, 'products', '_template');
      const dst = path.join(config.rootDir, 'products', id);
      if (fs.existsSync(dst)) throw new ValidationError(`Produto já existe: products/${id}`);
      fs.cpSync(src, dst, { recursive: true });
      for (const f of ['product.json', 'README.md', 'src/main.ts', 'public/index.html', 'design/icon.svg']) {
        const p = path.join(dst, f);
        if (!fs.existsSync(p)) continue;
        fs.writeFileSync(
          p,
          fs
            .readFileSync(p, 'utf8')
            .replaceAll('__PRODUCT_ID__', id)
            .replaceAll('__PRODUCT_NAME__', name)
            .replaceAll('__SHORT_NAME__', shortName),
        );
      }
      out(`Produto criado em products/${id} (status: idea), já com app PWA mínimo da fábrica.`);
      out(`Avaliar: me products icons ${id} && me products build ${id} && me products serve ${id}`);
      out('Registre a pesquisa no MoneyEngine Brain antes de desenvolver.');
      return 0;
    }

    case 'integrations':
      return integrationsCmd(team, sub ?? '', a, rest);

    case 'marketing':
      return marketingCmd(team, sub ?? '', a, rest);

    case 'finance': {
      const extra = financeExtra(team, sub, a);
      if (extra !== null) return extra;
      if (sub === 'recommend') return financeRecommend(team, a);
      if (sub !== 'summary') {
        const handled = finance(team, sub, a, rest);
        if (handled !== null) return handled;
        break;
      }
      const currency = oneOf(
        flag(a, 'currency') ?? config.limits.finance.baseCurrency,
        'currency',
        CURRENCIES,
      );
      const store = new LedgerStore(dbPath);
      try {
        const s = summarize(store.list({ currency }), { from: need(a, 'from'), to: need(a, 'to'), currency });
        if (!s.entries) return out(`Sem dados disponíveis: nenhum lançamento em ${currency} no período.`);
        const m = (c: number) => formatMoney(c, currency);
        out(
          `Receita bruta ${m(s.grossRevenue)} | Receita líquida ${m(s.netRevenue)} | Margem de contribuição ${m(s.contributionMargin)}`,
        );
        out(
          `Taxas ${m(s.platformFees)} | Impostos ${m(s.taxes)} | Reembolsos ${m(s.refunds)} | Chargebacks ${m(s.chargebacks)}`,
        );
        out(
          `Publicidade ${m(s.adSpend)} | IA ${m(s.aiCosts)} | Suporte ${m(s.supportCosts)} | Custos fixos (infraestrutura e outros) ${m(s.fixedCosts)}`,
        );
        out(
          `Lucro operacional ${m(s.operatingProfit)} | Margem de contribuição ${s.contributionMarginBps === null ? '-' : `${s.contributionMarginBps / 100}%`} | Recebido no caixa ${m(s.cashIn)} | Fluxo de caixa ${m(s.netCashFlow)}`,
        );
        const r = roas(s.grossRevenue, s.adSpend);
        out(
          `ROAS ${r ?? '-'} (indicador; lucro é o número acima). CAC, LTV e recomendação: me finance recommend --product P --from --to`,
        );
        if (flag(a, 'current-assets') && flag(a, 'current-liabilities'))
          out(
            `Capital de giro ${m(Number(flag(a, 'current-assets')) - Number(flag(a, 'current-liabilities')))}`,
          );
      } finally {
        store.close();
      }
      return 0;
    }
  }
  throw new ValidationError(`Comando desconhecido: ${a.pos.join(' ')}. Use "me help".`);
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (err: unknown) => {
    if (err instanceof MoneyEngineError) {
      process.stderr.write(`Erro [${err.code}]: ${err.message}\n`);
      process.exitCode = 2;
    } else {
      logger.error('cli.crash', { message: String(err) });
      process.stderr.write(`Erro inesperado: ${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
    }
  },
);
