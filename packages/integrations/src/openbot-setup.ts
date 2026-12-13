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
/** Pastas de skills lidas pelos provedores do OpenBot: Claude usa a primeira; Codex/ChatGPT e outros, a segunda. */
export const OPENBOT_SKILL_FOLDERS = ['.claude/skills', '.agents/skills'] as const;

/** Skills instaladas no workspace de um agente: as comuns + as pré-carregadas + a biblioteca dele. */
export function openBotSkillsFor(def: { skills: string[]; skillLibrary: string[] }): string[] {
  return [...new Set([...OPENBOT_SKILLS, ...def.skills, ...def.skillLibrary])];
}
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
    for (const skill of openBotSkillsFor(def)) {
      const src = path.join(opts.rootDir, '.claude', 'skills', skill);
      if (!fs.existsSync(path.join(src, 'SKILL.md'))) throw new ValidationError(`Skill ausente: ${skill}`);
      // Claude lê .claude/skills; ChatGPT (Codex), Grok e outros leem .agents/skills (verificado no OpenBot 0.72).
      for (const folder of OPENBOT_SKILL_FOLDERS) {
        const dst = path.join(dir, folder, skill);
        fs.rmSync(dst, { recursive: true, force: true });
        fs.cpSync(src, dst, { recursive: true });
        files.push(path.join(dst, 'SKILL.md'));
      }
    }
  }
  const guide = path.join(opts.outDir, 'CRIAR-AGENTES.md');
  const gpt = (d: { runtime: { model: string; effort: string } }) =>
    d.runtime.model === 'opus'
      ? 'GPT-6.3 Astra / High'
      : d.runtime.model === 'haiku'
        ? 'GPT-6.1 Terra / Light'
        : `GPT-6.2 Sol / ${d.runtime.effort === 'high' ? 'High' : 'Medium'}`;
  const rows = registry
    .list()
    .map(
      (d) =>
        `| ${d.runtime.openbotName} | ${d.role} | ${d.runtime.model} / ${d.runtime.effort} | ${gpt(d)} | ${d.permissions.maxConcurrentTasks} |`,
    )
    .join('\n');
  const mcpRows = registry
    .list()
    .filter((d) => d.runtime.mcpServers.length)
    .map((d) => `| ${d.runtime.openbotName} | ${d.runtime.mcpServers.join(', ')} |`)
    .join('\n');
  fs.writeFileSync(
    guide,
    `${MARK} -->

# Criar os agentes do MoneyEngine no OpenBot

O OpenBot só cria agentes pelo app. Para cada linha, crie um agente com **exatamente** este nome:

| Nome no OpenBot | Cargo | Claude (modelo / esforço) | ChatGPT (modelo / raciocínio) | Tarefas simultâneas |
|---|---|---|---|---|
${rows}

Em cada agente:
1. Permissões: modo **Ask first** (nunca Full access). Ligue **Local scripts** (o despacho \`me run --executor openbot\` depende disso).
2. Limite de tarefas do agente igual à coluna "Tarefas simultâneas".
3. Conta do provedor: decisão do Luis (ver docs/openbot.md, seção de contas e termos de uso). Nunca raciocínio Ultra ou Max.

Depois rode \`npm run me -- openbot install\` (simulação) e \`npm run me -- openbot install --apply\` para copiar as instruções e skills para o workspace de cada agente (pastas \`.claude/skills\` e \`.agents/skills\`).

## MCPs no OpenBot (configuração no app, pelo Luis)

O OpenBot não lê o \`.mcp.json\` do repositório: MCP se liga no app e se libera por agente ("Agents that can use ...").

| Agente | MCPs |
|---|---|
${mcpRows}

- **context7**: está no catálogo de plugins do OpenBot (HTTP, sem conta e sem chave). Instale pelo catálogo e libere para os agentes acima.
- **playwright**: "Connect to a custom MCP" → transporte STDIO → comando \`npx\` → argumentos \`-y\`, \`@playwright/mcp@0.0.87\`, \`--browser\`, \`msedge\`, \`--headless\`, \`--isolated\`. Deixe "Working directory" vazio para valer para todos os provedores. Libere só para os agentes acima.
- Sem MCP, os agentes usam os comandos equivalentes: \`me browse\`, \`me research\`, \`me creative\`, \`me audit\`.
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
    for (const top of ['.claude', '.agents'])
      if (fs.existsSync(path.join(src, top)))
        fs.cpSync(path.join(src, top), path.join(ws, top), { recursive: true });
    return { agentId: m.agentId, workspace: ws, action: 'instalado' };
  });
}
