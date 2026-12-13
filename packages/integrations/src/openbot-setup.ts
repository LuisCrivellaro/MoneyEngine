import fs from 'node:fs';
import path from 'node:path';
import { type AgentRegistry, renderOpenBotInstructions } from '../../core/src/index.ts';
import { ConflictError, ValidationError } from '../../shared/src/index.ts';

/**
 * Preparação dos 12 agentes no OpenBot (executor e painel da operação).
 * Limite verificado do OpenBot 0.72: agentes só são criados no app (sem rota de criação na API local).
 * Por isso o fluxo é: `me openbot setup` gera instruções e skills por agente → o Luis cria os agentes
 * no app com os nomes indicados → `me openbot install --apply` copia as instruções para o workspace
 * de cada agente encontrado → `me openbot status` confere.
 */

export const OPENBOT_SKILLS = ['moneyengine-brain', 'moneyengine-tasks', 'moneyengine-compliance'];
const MARK = '<!-- Gerado por `npm run me -- openbot setup`';

export interface OpenBotAgentRef {
  id: string;
  name: string;
}

/** Interpreta `openbot-cli list --json` (formato do CLI ou da API local). */
export function parseOpenBotList(out: string): OpenBotAgentRef[] {
  const v = JSON.parse(out) as unknown;
  const arr = Array.isArray(v) ? v : (v as { agents?: unknown }).agents;
  if (!Array.isArray(arr)) throw new ValidationError('Resposta do OpenBot sem lista de agentes');
  return arr
    .filter((a): a is { id: unknown; name: unknown } => typeof a === 'object' && a !== null)
    .map((a) => ({ id: String(a.id), name: String(a.name) }));
}

/** Relaciona os agentes do MoneyEngine com os agentes existentes no OpenBot (pelo nome). */
export function matchOpenBotAgents(registry: AgentRegistry, found: OpenBotAgentRef[]) {
  return registry.list().map((d) => {
    const hit = found.find((f) => f.name.trim().toLowerCase() === d.runtime.openbotName.toLowerCase());
    return { agentId: d.id, openbotName: d.runtime.openbotName, openbotId: hit?.id ?? null };
  });
}

/** Gera em `outDir/<id>/` o AGENTS.md e as skills de cada agente, mais um guia de criação. */
export function prepareOpenBot(
  registry: AgentRegistry,
  opts: { rootDir: string; outDir: string },
): { files: string[] } {
  const files: string[] = [];
  fs.mkdirSync(opts.outDir, { recursive: true });
  for (const def of registry.list()) {
    const dir = path.join(opts.outDir, def.id);
    fs.mkdirSync(dir, { recursive: true });
    const agentsMd = path.join(dir, 'AGENTS.md');
    fs.writeFileSync(agentsMd, renderOpenBotInstructions(def, opts.rootDir));
    files.push(agentsMd);
    for (const skill of OPENBOT_SKILLS) {
      const src = path.join(opts.rootDir, '.claude', 'skills', skill, 'SKILL.md');
      if (!fs.existsSync(src)) throw new ValidationError(`Skill ausente: ${skill}`);
      const dst = path.join(dir, '.claude', 'skills', skill, 'SKILL.md');
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
      files.push(dst);
    }
  }
  const guide = path.join(opts.outDir, 'CRIAR-AGENTES.md');
  const rows = registry
    .list()
    .map(
      (d) =>
        `| ${d.runtime.openbotName} | ${d.role} | ${d.runtime.model} / ${d.runtime.effort} | ${d.permissions.maxConcurrentTasks} |`,
    )
    .join('\n');
  fs.writeFileSync(
    guide,
    `${MARK} -->

# Criar os agentes do MoneyEngine no OpenBot

O OpenBot só cria agentes pelo app. Para cada linha, crie um agente com **exatamente** este nome:

| Nome no OpenBot | Cargo | Modelo / esforço sugerido | Tarefas simultâneas |
|---|---|---|---|
${rows}

Em cada agente:
1. Permissões: modo **Ask first** (nunca Full access). Ligue **Local scripts** só se for usar a API local.
2. Limite de tarefas do agente igual à coluna "Tarefas simultâneas".
3. Conta do provedor: decisão do Luis (ver docs/openbot.md, seção de contas e termos de uso).

Depois rode \`npm run me -- openbot install\` (simulação) e \`npm run me -- openbot install --apply\` para copiar as instruções e skills para o workspace de cada agente.
`,
  );
  files.push(guide);
  return { files };
}

/**
 * Copia instruções e skills preparadas para o workspace de cada agente do OpenBot encontrado.
 * Nunca sobrescreve um AGENTS.md que não foi gerado pelo MoneyEngine. Sem `apply`, só simula.
 */
export function installOpenBot(
  registry: AgentRegistry,
  matches: ReturnType<typeof matchOpenBotAgents>,
  opts: { preparedDir: string; workspacesDir: string; apply: boolean },
): { agentId: string; workspace: string | null; action: string }[] {
  return matches.map((m) => {
    registry.get(m.agentId);
    if (!m.openbotId) return { agentId: m.agentId, workspace: null, action: 'agente não existe no OpenBot' };
    const ws = path.join(opts.workspacesDir, m.openbotId);
    if (!fs.existsSync(ws)) return { agentId: m.agentId, workspace: ws, action: 'workspace não encontrado' };
    const src = path.join(opts.preparedDir, m.agentId);
    if (!fs.existsSync(path.join(src, 'AGENTS.md')))
      return { agentId: m.agentId, workspace: ws, action: 'rode `me openbot setup` antes' };
    const target = path.join(ws, 'AGENTS.md');
    if (fs.existsSync(target) && !fs.readFileSync(target, 'utf8').startsWith(MARK))
      throw new ConflictError(`${target} já existe e não foi gerado pelo MoneyEngine; ajuste manualmente`);
    if (!opts.apply) return { agentId: m.agentId, workspace: ws, action: 'instalaria AGENTS.md e skills' };
    fs.copyFileSync(path.join(src, 'AGENTS.md'), target);
    fs.cpSync(path.join(src, '.claude'), path.join(ws, '.claude'), { recursive: true });
    return { agentId: m.agentId, workspace: ws, action: 'instalado' };
  });
}
