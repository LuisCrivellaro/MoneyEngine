import fs from 'node:fs';
import path from 'node:path';
import { ValidationError } from '../../shared/src/index.ts';

/**
 * Catálogo de ferramentas da equipe (fonte única: configs/tools.json).
 * O Orchestrator consulta a matriz antes de delegar (`me tools matrix`); o cofre recebe a cópia legível
 * (`me tools publish`). Ferramenta sem evidência de execução nunca é marcada como funcional.
 */

export const TOOL_STATUSES = [
  'gratuita_funcional',
  'gratuita_limitada',
  'depende_autenticacao',
  'depende_api',
  'depende_pagamento',
  'incompativel',
  'pendente',
  'rejeitada',
] as const;
export type ToolStatus = (typeof TOOL_STATUSES)[number];

export const TOOL_KINDS = [
  'skill',
  'mcp',
  'cli',
  'biblioteca',
  'comando_me',
  'nativa',
  'referencia',
] as const;
export type ToolKind = (typeof TOOL_KINDS)[number];

export interface ToolEntry {
  id: string;
  name: string;
  kind: ToolKind;
  category: string;
  url: string;
  version: string | null;
  agents: string[];
  features: string[];
  usage: string;
  permissions: string;
  cost: string;
  dependencies: string[];
  license: string;
  status: ToolStatus;
  /** Onde a ferramenta está disponível de fato. */
  environments: { claudeCode: string; openbot: string };
  updatedOn: string;
  test: { result: 'passou' | 'falhou' | 'nao_testado' | 'simulado'; on: string | null; evidence: string };
  alternatives: string[];
  notes?: string;
}

export interface ToolCatalog {
  version: number;
  updatedOn: string;
  tools: ToolEntry[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateCatalog(raw: unknown, agentIds: string[]): ToolCatalog {
  const c = raw as ToolCatalog;
  if (!c || !Array.isArray(c.tools)) throw new ValidationError('tools.json: falta "tools"');
  const ids = new Set<string>();
  for (const t of c.tools) {
    const where = `tools.json[${t?.id ?? '?'}]`;
    if (!t.id || !/^[a-z0-9][a-z0-9-]*$/.test(t.id)) throw new ValidationError(`${where}: id inválido`);
    if (ids.has(t.id)) throw new ValidationError(`${where}: id duplicado`);
    ids.add(t.id);
    if (!TOOL_STATUSES.includes(t.status))
      throw new ValidationError(`${where}: status inválido (${t.status})`);
    if (!TOOL_KINDS.includes(t.kind)) throw new ValidationError(`${where}: kind inválido (${t.kind})`);
    for (const k of ['name', 'category', 'url', 'usage', 'permissions', 'cost', 'license'] as const)
      if (typeof t[k] !== 'string' || !t[k].trim()) throw new ValidationError(`${where}: falta ${k}`);
    if (!Array.isArray(t.agents) || !t.agents.length) throw new ValidationError(`${where}: falta agents`);
    for (const a of t.agents)
      if (a !== 'todos' && !agentIds.includes(a))
        throw new ValidationError(`${where}: agente desconhecido ${a}`);
    if (!DATE.test(t.updatedOn)) throw new ValidationError(`${where}: updatedOn AAAA-MM-DD`);
    if (!t.environments?.claudeCode || !t.environments?.openbot)
      throw new ValidationError(`${where}: falta environments`);
    if (!t.test || !['passou', 'falhou', 'nao_testado', 'simulado'].includes(t.test.result))
      throw new ValidationError(`${where}: test.result inválido`);
    // Regra da Etapa 04: nada é "funcional" sem evidência de execução.
    if (t.status === 'gratuita_funcional' && t.test.result !== 'passou')
      throw new ValidationError(`${where}: marcada funcional sem teste aprovado`);
    if (t.test.result === 'passou' && (!t.test.on || !t.test.evidence.trim()))
      throw new ValidationError(`${where}: teste aprovado sem data ou evidência`);
  }
  return c;
}

export function loadCatalog(rootDir: string, agentIds: string[]): ToolCatalog {
  const file = path.join(rootDir, 'configs', 'tools.json');
  return validateCatalog(JSON.parse(fs.readFileSync(file, 'utf8')), agentIds);
}

export function toolsForAgent(c: ToolCatalog, agentId: string): ToolEntry[] {
  return c.tools.filter(
    (t) => t.status !== 'rejeitada' && (t.agents.includes(agentId) || t.agents.includes('todos')),
  );
}

const STATUS_LABEL: Record<ToolStatus, string> = {
  gratuita_funcional: 'gratuita e funcional',
  gratuita_limitada: 'gratuita com limitações',
  depende_autenticacao: 'depende de autenticação',
  depende_api: 'depende de API',
  depende_pagamento: 'depende de pagamento',
  incompativel: 'incompatível',
  pendente: 'pendente',
  rejeitada: 'rejeitada',
};

export const statusLabel = (s: ToolStatus) => STATUS_LABEL[s];

const cell = (s: string) => s.replace(/\|/g, '/').replace(/\n/g, ' ');

/**
 * Matriz de capacidades: uma linha por agente. Com `taskTypes` (id → tipos de tarefa da definição do agente),
 * mostra também o que cada agente executa, para o Orchestrator delegar sem abrir cada `agent.json`.
 */
export function capabilityMatrix(
  c: ToolCatalog,
  agentIds: string[],
  taskTypes?: Record<string, string[]>,
): string {
  const rows = agentIds.map((id) => {
    const ts = toolsForAgent(c, id);
    const ready = ts.filter((t) => t.status === 'gratuita_funcional' || t.status === 'gratuita_limitada');
    const pending = ts.filter(
      (t) => !(t.status === 'gratuita_funcional' || t.status === 'gratuita_limitada'),
    );
    const types = taskTypes ? ` ${cell(taskTypes[id]?.map((t) => `\`${t}\``).join(', ') || '-')} |` : '';
    return `| ${id} |${types} ${cell(ready.map((t) => t.name).join(', ') || '-')} | ${cell(pending.map((t) => `${t.name} (${statusLabel(t.status)})`).join(', ') || '-')} |`;
  });
  const head = taskTypes
    ? ['| Agente | Tipos de tarefa | Pronto para usar | Pendente / depende de algo |', '|---|---|---|---|']
    : ['| Agente | Pronto para usar | Pendente / depende de algo |', '|---|---|---|'];
  return [...head, ...rows].join('\n');
}

/** Nota do cofre com o catálogo completo (gerada; editar configs/tools.json). */
export function catalogMarkdown(
  c: ToolCatalog,
  agentIds: string[],
  taskTypes?: Record<string, string[]>,
): string {
  const lines: string[] = [
    `> Gerado por \`npm run me -- tools publish\` a partir de \`configs/tools.json\` em ${c.updatedOn}. Não editar à mão.`,
    '',
    '## Matriz de capacidades',
    '',
    capabilityMatrix(c, agentIds, taskTypes),
    '',
    '## Resumo',
    '',
    '| Ferramenta | Tipo | Categoria | Situação | Claude Code | OpenBot | Teste |',
    '|---|---|---|---|---|---|---|',
    ...c.tools.map(
      (t) =>
        `| ${cell(t.name)} | ${t.kind} | ${cell(t.category)} | ${statusLabel(t.status)} | ${cell(t.environments.claudeCode)} | ${cell(t.environments.openbot)} | ${t.test.result}${t.test.on ? ` (${t.test.on})` : ''} |`,
    ),
    '',
    '## Fichas',
  ];
  for (const t of c.tools) {
    lines.push(
      '',
      `### ${t.name}`,
      '',
      `- **ID:** \`${t.id}\` · **Tipo:** ${t.kind} · **Categoria:** ${t.category}`,
      `- **URL oficial:** ${t.url}`,
      `- **Versão:** ${t.version ?? 'n/a'} · **Licença:** ${t.license} · **Custo:** ${t.cost}`,
      `- **Situação:** ${statusLabel(t.status)} · **Atualizado em:** ${t.updatedOn}`,
      `- **Agentes autorizados:** ${t.agents.join(', ')}`,
      `- **Funcionalidades:** ${t.features.join('; ') || '-'}`,
      `- **Como usar:** ${t.usage}`,
      `- **Permissões:** ${t.permissions}`,
      `- **Dependências:** ${t.dependencies.join(', ') || 'nenhuma'}`,
      `- **Claude Code:** ${t.environments.claudeCode} · **OpenBot:** ${t.environments.openbot}`,
      `- **Teste:** ${t.test.result}${t.test.on ? ` em ${t.test.on}` : ''}. ${t.test.evidence}`,
      `- **Alternativas:** ${t.alternatives.join(', ') || '-'}`,
    );
    if (t.notes) lines.push(`- **Observações:** ${t.notes}`);
  }
  return `${lines.join('\n')}\n`;
}
