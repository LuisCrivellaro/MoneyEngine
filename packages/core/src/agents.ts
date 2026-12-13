import fs from 'node:fs';
import path from 'node:path';
import {
  int,
  isRecord,
  NotFoundError,
  oneOf,
  requireRecord,
  slug,
  str,
  strArray,
  ValidationError,
} from '../../shared/src/index.ts';

export const AGENT_STATUSES = ['not_configured', 'configuring', 'active', 'paused'] as const;
/**
 * Ações controladas (docs/autonomy.md). Nível 2 = aprovação do Luis; nível 3 = acesso restrito.
 * O nível de cada uma vem de configs/operation.json (approval.sensitiveActions / restrictedActions).
 */
export const SENSITIVE_ACTIONS = [
  // nível 2
  'spend_money',
  'publish',
  'contact_customer',
  'create_account',
  'change_budget',
  'send_email',
  'change_price',
  'activate_integration',
  'deploy',
  // nível 3
  'move_money',
  'refund',
  'change_credentials',
  'change_permissions',
  'delete_data',
  'hire_service',
  'change_finance_rules',
  'disable_security',
] as const;

export const CLAUDE_MODELS = ['haiku', 'sonnet', 'opus'] as const;
export const EFFORTS = ['low', 'medium', 'high'] as const;
/** Ferramentas do Claude Code que um agente pode receber. `Agent` fica de fora: delegação passa pela fila. */
export const CLAUDE_TOOLS = [
  'Read',
  'Grep',
  'Glob',
  'Bash',
  'Edit',
  'Write',
  'WebSearch',
  'WebFetch',
  'Skill',
] as const;

/** Servidores MCP do projeto (.mcp.json) que um agente pode receber. */
export const PROJECT_MCP_SERVERS = ['playwright', 'context7'] as const;

export interface AgentRuntime {
  /** Modelo no Claude Code (custo: haiku < sonnet < opus). */
  model: (typeof CLAUDE_MODELS)[number];
  effort: (typeof EFFORTS)[number];
  /** Limite de turnos por execução. */
  maxTurns: number;
  /** Ferramentas permitidas no Claude Code. */
  tools: string[];
  /** Prefixos de comando Bash permitidos (conferidos pelo hook de guarda). */
  bash: string[];
  /** Nome do agente correspondente no OpenBot. */
  openbotName: string;
  /** Servidores MCP do `.mcp.json` disponíveis para o agente (ferramentas `mcp__<nome>__*`). */
  mcpServers: string[];
}

export interface AgentDefinition {
  id: string;
  name: string;
  /** Cargo. */
  role: string;
  status: (typeof AGENT_STATUSES)[number];
  /** Missão. */
  objective: string;
  competencies: string[];
  responsibilities: string[];
  inputs: string[];
  outputs: string[];
  tools: { required: string[]; future: string[] };
  dependencies: string[];
  permissions: {
    vaultWrite: string[];
    repoWrite: string[];
    taskTypes: string[];
    canDelegateTo: string[];
    maxConcurrentTasks: number;
    humanApprovalRequiredFor: string[];
  };
  limitations: string[];
  completionCriteria: string[];
  communication: { receivesFrom: string[]; sendsTo: string[]; protocol: string };
  memoryRules: string[];
  kpis: { name: string; definition: string; target: number | null }[];
  /** Skills do projeto pré-carregadas (.claude/skills/<nome>). */
  skills: string[];
  /** Skills consultadas sob demanda (ferramenta Skill ou leitura do SKILL.md), sem pré-carregar. */
  skillLibrary: string[];
  qualityCriteria: string[];
  errorHandling: string[];
  approvalRules: string[];
  runtime: AgentRuntime;
  /** System prompt específico (agents/<id>/prompt.md), carregado por AgentRegistry.load. */
  prompt: string;
}

const TASK_TYPE = /^[a-z]+\.[a-z_]+$/;

export function parseAgentDefinition(raw: unknown, source = 'agent.json'): AgentDefinition {
  const o = requireRecord(raw, source);
  const perms = requireRecord(o.permissions, `${source}.permissions`);
  const tools = requireRecord(o.tools, `${source}.tools`);
  const comm = requireRecord(o.communication, `${source}.communication`);
  if (!Array.isArray(o.kpis) || o.kpis.length === 0)
    throw new ValidationError(`${source}.kpis: lista obrigatória`);
  const def: AgentDefinition = {
    id: slug(o.id, `${source}.id`),
    name: str(o.name, `${source}.name`, { min: 2 }),
    role: str(o.role, `${source}.role`, { min: 3 }),
    status: oneOf(o.status, `${source}.status`, AGENT_STATUSES),
    objective: str(o.objective, `${source}.objective`, { min: 10 }),
    competencies: strArray(o.competencies, `${source}.competencies`, { min: 3 }),
    responsibilities: strArray(o.responsibilities, `${source}.responsibilities`, { min: 1 }),
    inputs: strArray(o.inputs, `${source}.inputs`, { min: 1 }),
    outputs: strArray(o.outputs, `${source}.outputs`, { min: 1 }),
    tools: {
      required: strArray(tools.required, `${source}.tools.required`, { min: 1 }),
      future: strArray(tools.future, `${source}.tools.future`),
    },
    dependencies: strArray(o.dependencies, `${source}.dependencies`),
    permissions: {
      vaultWrite: strArray(perms.vaultWrite, `${source}.permissions.vaultWrite`),
      repoWrite: strArray(perms.repoWrite, `${source}.permissions.repoWrite`),
      taskTypes: strArray(perms.taskTypes, `${source}.permissions.taskTypes`, { min: 1 }),
      canDelegateTo: strArray(perms.canDelegateTo, `${source}.permissions.canDelegateTo`),
      maxConcurrentTasks: int(perms.maxConcurrentTasks, `${source}.permissions.maxConcurrentTasks`, {
        min: 1,
        max: 10,
      }) as number,
      humanApprovalRequiredFor: strArray(
        perms.humanApprovalRequiredFor,
        `${source}.permissions.humanApprovalRequiredFor`,
        {
          min: 1,
        },
      ),
    },
    limitations: strArray(o.limitations, `${source}.limitations`, { min: 1 }),
    completionCriteria: strArray(o.completionCriteria, `${source}.completionCriteria`, { min: 1 }),
    communication: {
      receivesFrom: strArray(comm.receivesFrom, `${source}.communication.receivesFrom`, { min: 1 }),
      sendsTo: strArray(comm.sendsTo, `${source}.communication.sendsTo`, { min: 1 }),
      protocol: str(comm.protocol, `${source}.communication.protocol`, { min: 10 }),
    },
    memoryRules: strArray(o.memoryRules, `${source}.memoryRules`, { min: 1 }),
    kpis: o.kpis.map((k, i) => {
      if (!isRecord(k)) throw new ValidationError(`${source}.kpis[${i}]: objeto`);
      if (k.target !== null && typeof k.target !== 'number')
        throw new ValidationError(`${source}.kpis[${i}].target: número ou null`);
      return {
        name: str(k.name, `${source}.kpis[${i}].name`),
        definition: str(k.definition, `${source}.kpis[${i}].definition`),
        target: k.target as number | null,
      };
    }),
    skills: strArray(o.skills, `${source}.skills`, { min: 1 }),
    skillLibrary: o.skillLibrary === undefined ? [] : strArray(o.skillLibrary, `${source}.skillLibrary`),
    qualityCriteria: strArray(o.qualityCriteria, `${source}.qualityCriteria`, { min: 2 }),
    errorHandling: strArray(o.errorHandling, `${source}.errorHandling`, { min: 2 }),
    approvalRules: strArray(o.approvalRules, `${source}.approvalRules`, { min: 1 }),
    runtime: parseRuntime(o.runtime, `${source}.runtime`),
    prompt: typeof o.prompt === 'string' ? o.prompt : '',
  };
  for (const t of def.permissions.taskTypes)
    if (!TASK_TYPE.test(t))
      throw new ValidationError(`${source}: taskType inválido "${t}" (formato area.acao)`);
  for (const a of def.permissions.humanApprovalRequiredFor)
    if (!(SENSITIVE_ACTIONS as readonly string[]).includes(a))
      throw new ValidationError(`${source}: ação sensível desconhecida "${a}"`);
  if (!def.permissions.humanApprovalRequiredFor.includes('spend_money'))
    throw new ValidationError(`${source}: todo agente exige aprovação para spend_money`);
  return def;
}

function parseRuntime(raw: unknown, where: string): AgentRuntime {
  const r = requireRecord(raw, where);
  const tools = strArray(r.tools, `${where}.tools`, { min: 1 });
  for (const t of tools)
    if (!(CLAUDE_TOOLS as readonly string[]).includes(t))
      throw new ValidationError(`${where}.tools: ferramenta não permitida "${t}"`);
  const bash = strArray(r.bash, `${where}.bash`);
  if (bash.length && !tools.includes('Bash'))
    throw new ValidationError(`${where}: comandos Bash declarados sem a ferramenta Bash`);
  const mcpServers = r.mcpServers === undefined ? [] : strArray(r.mcpServers, `${where}.mcpServers`);
  for (const s of mcpServers)
    if (!(PROJECT_MCP_SERVERS as readonly string[]).includes(s))
      throw new ValidationError(`${where}.mcpServers: servidor desconhecido "${s}"`);
  return {
    mcpServers,
    model: oneOf(r.model, `${where}.model`, CLAUDE_MODELS),
    effort: oneOf(r.effort, `${where}.effort`, EFFORTS),
    maxTurns: int(r.maxTurns, `${where}.maxTurns`, { min: 1, max: 60 }) as number,
    tools,
    bash,
    openbotName: str(r.openbotName, `${where}.openbotName`, { min: 3 }),
  };
}

/** Registro dos agentes, carregado de `agents/<id>/agent.json` (fonte única das definições). */
export class AgentRegistry {
  private readonly byId = new Map<string, AgentDefinition>();

  constructor(defs: AgentDefinition[]) {
    for (const d of defs) {
      if (this.byId.has(d.id)) throw new ValidationError(`Agente duplicado: ${d.id}`);
      this.byId.set(d.id, d);
    }
    const owner = new Map<string, string>();
    for (const d of defs) {
      for (const ref of [...d.dependencies, ...d.permissions.canDelegateTo])
        if (!this.byId.has(ref))
          throw new ValidationError(`${d.id}: referência a agente inexistente "${ref}"`);
      for (const ref of [...d.communication.receivesFrom, ...d.communication.sendsTo])
        if (ref !== 'luis' && !this.byId.has(ref))
          throw new ValidationError(`${d.id}: comunicação com agente inexistente "${ref}"`);
      for (const t of d.permissions.taskTypes) {
        const prev = owner.get(t);
        if (prev) throw new ValidationError(`Tipo de tarefa "${t}" em dois agentes: ${prev} e ${d.id}`);
        owner.set(t, d.id);
      }
    }
  }

  static load(rootDir: string): AgentRegistry {
    const dir = path.join(rootDir, 'agents');
    const defs: AgentDefinition[] = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const file = path.join(dir, e.name, 'agent.json');
      if (!fs.existsSync(file)) continue;
      const def = parseAgentDefinition(
        JSON.parse(fs.readFileSync(file, 'utf8')),
        `agents/${e.name}/agent.json`,
      );
      if (def.id !== e.name)
        throw new ValidationError(`agents/${e.name}: id "${def.id}" difere do nome da pasta`);
      const promptFile = path.join(dir, e.name, 'prompt.md');
      if (!fs.existsSync(promptFile)) throw new ValidationError(`agents/${e.name}/prompt.md ausente`);
      def.prompt = fs.readFileSync(promptFile, 'utf8').replace(/\r\n/g, '\n').trim();
      if (def.prompt.length < 400)
        throw new ValidationError(`agents/${e.name}/prompt.md curto demais para orientar o agente`);
      for (const s of [...def.skills, ...def.skillLibrary])
        if (!fs.existsSync(path.join(rootDir, '.claude', 'skills', s, 'SKILL.md')))
          throw new ValidationError(
            `agents/${e.name}: skill inexistente "${s}" (.claude/skills/${s}/SKILL.md)`,
          );
      defs.push(def);
    }
    return new AgentRegistry(defs);
  }

  list(): AgentDefinition[] {
    return [...this.byId.values()];
  }

  has(id: string): boolean {
    return this.byId.has(id);
  }

  get(id: string): AgentDefinition {
    const d = this.byId.get(id);
    if (!d) throw new NotFoundError(`Agente desconhecido: ${id}`);
    return d;
  }

  ownerOfTaskType(type: string): AgentDefinition | undefined {
    return this.list().find((d) => d.permissions.taskTypes.includes(type));
  }
}
