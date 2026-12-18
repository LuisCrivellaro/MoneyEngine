import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ConfigError } from './errors.ts';
import { int, isRecord, oneOf, strArray } from './validate.ts';

export type Environment = 'development' | 'test' | 'production';

export interface OperationLimits {
  tasks: {
    defaultMaxAttempts: number;
    maxAttemptsCap: number;
    retryBackoffSeconds: number[];
    leaseSeconds: number;
    handlerTimeoutSeconds: number;
    maxDelegationDepth: number;
    maxChildrenPerTask: number;
    maxTasksCreatedPerDay: number;
    maxGlobalConcurrency: number;
  };
  approval: {
    /** Nível 2: ações que só acontecem com aprovação do Luis. */
    sensitiveActions: string[];
    /** Nível 3: ações que nenhum agente executa, nem com aprovação (o Luis faz fora do sistema). */
    restrictedActions: string[];
    costApprovalThresholdCents: number;
    approvers: string[];
    /** Agentes que podem pausar a operação em emergência (retomar é só humano). */
    emergencyPausers: string[];
  };
  execution: {
    /** Teto de custo de IA por execução de tarefa (USD, informado ao executor). */
    maxBudgetUsdPerTask: number;
    /** Teto diário de custo de IA somado de todas as execuções (USD). */
    dailyBudgetUsd: number;
    /** Execuções máximas por agente por dia. */
    maxRunsPerAgentPerDay: number;
  };
  finance: {
    baseCurrency: string;
    defaultDailyAdBudgetCents: number;
    defaultMaxLossCents: number;
    defaultMaxCacCents: number;
  };
}

export interface MoneyEngineConfig {
  env: Environment;
  rootDir: string;
  dataDir: string;
  logDir: string;
  /** Caminho do cofre Obsidian; undefined quando não configurado no .env. */
  brainPath: string | undefined;
  openbotCliPath: string | undefined;
  /** Executável do Claude Code para execução headless dos agentes (CLAUDE_CLI_PATH). */
  claudeCliPath: string | undefined;
  limits: OperationLimits;
}

/** Sobe a partir de `start` até achar o package.json do MoneyEngine (funciona em src/ e em dist/). */
export function findRootDir(start = import.meta.dirname): string {
  let dir = start;
  for (;;) {
    const pkg = path.join(dir, 'package.json');
    if (fs.existsSync(pkg)) {
      try {
        if (JSON.parse(fs.readFileSync(pkg, 'utf8')).name === 'moneyengine') return dir;
      } catch {
        /* package.json ilegível: continua subindo */
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) throw new ConfigError('Raiz do projeto MoneyEngine não encontrada.');
    dir = parent;
  }
}

function num(obj: Record<string, unknown>, key: string, where: string, min = 0): number {
  return int(obj[key], `${where}.${key}`, { min }) as number;
}

export function parseLimits(raw: unknown): OperationLimits {
  if (
    !isRecord(raw) ||
    !isRecord(raw.tasks) ||
    !isRecord(raw.approval) ||
    !isRecord(raw.finance) ||
    !isRecord(raw.execution)
  )
    throw new ConfigError(
      'configs/operation.json: seções tasks, approval, finance e execution são obrigatórias.',
    );
  const x = raw.execution;
  const usd = (key: string): number => {
    const v = x[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0)
      throw new ConfigError(`execution.${key}: número >= 0`);
    return v;
  };
  const t = raw.tasks;
  const a = raw.approval;
  const f = raw.finance;
  const backoff = t.retryBackoffSeconds;
  if (!Array.isArray(backoff) || backoff.length === 0 || backoff.some((n) => !Number.isInteger(n) || n < 0))
    throw new ConfigError('tasks.retryBackoffSeconds: lista de inteiros >= 0');
  const limits: OperationLimits = {
    tasks: {
      defaultMaxAttempts: num(t, 'defaultMaxAttempts', 'tasks', 1),
      maxAttemptsCap: num(t, 'maxAttemptsCap', 'tasks', 1),
      retryBackoffSeconds: backoff as number[],
      leaseSeconds: num(t, 'leaseSeconds', 'tasks', 10),
      handlerTimeoutSeconds: num(t, 'handlerTimeoutSeconds', 'tasks', 1),
      maxDelegationDepth: num(t, 'maxDelegationDepth', 'tasks', 0),
      maxChildrenPerTask: num(t, 'maxChildrenPerTask', 'tasks', 0),
      maxTasksCreatedPerDay: num(t, 'maxTasksCreatedPerDay', 'tasks', 1),
      maxGlobalConcurrency: num(t, 'maxGlobalConcurrency', 'tasks', 1),
    },
    approval: {
      sensitiveActions: strArray(a.sensitiveActions, 'approval.sensitiveActions', { min: 1 }),
      restrictedActions: strArray(a.restrictedActions ?? [], 'approval.restrictedActions'),
      costApprovalThresholdCents: num(a, 'costApprovalThresholdCents', 'approval'),
      approvers: strArray(a.approvers, 'approval.approvers', { min: 1 }),
      emergencyPausers: strArray(a.emergencyPausers ?? [], 'approval.emergencyPausers'),
    },
    execution: {
      maxBudgetUsdPerTask: usd('maxBudgetUsdPerTask'),
      dailyBudgetUsd: usd('dailyBudgetUsd'),
      maxRunsPerAgentPerDay: num(x, 'maxRunsPerAgentPerDay', 'execution', 1),
    },
    finance: {
      baseCurrency: oneOf(f.baseCurrency, 'finance.baseCurrency', ['BRL', 'USD', 'EUR'] as const),
      defaultDailyAdBudgetCents: num(f, 'defaultDailyAdBudgetCents', 'finance'),
      defaultMaxLossCents: num(f, 'defaultMaxLossCents', 'finance'),
      defaultMaxCacCents: num(f, 'defaultMaxCacCents', 'finance'),
    },
  };
  const both = limits.approval.sensitiveActions.filter((s) => limits.approval.restrictedActions.includes(s));
  if (both.length) throw new ConfigError(`approval: ações em nível 2 e 3 ao mesmo tempo: ${both.join(', ')}`);
  if (limits.tasks.defaultMaxAttempts > limits.tasks.maxAttemptsCap)
    throw new ConfigError('tasks.defaultMaxAttempts não pode passar de tasks.maxAttemptsCap');
  return limits;
}

/**
 * Carrega a configuração: `.env` da raiz (se existir, sem sobrescrever variáveis já definidas),
 * variáveis de ambiente e `configs/operation.json`. Nenhum caminho pessoal fica no código.
 */
/**
 * Claude Code embutido no app desktop do Windows: %APPDATA%\\Claude\\claude-code\\<versão>\\<hash>\\claude.exe.
 * A pasta muda a cada atualização do app; escolhe a versão mais nova que tenha o executável.
 * Um CLAUDE_CLI_PATH fixo nessa pasta quebraria na próxima atualização (visto em 17/12/2026).
 */
export function findDesktopClaude(appData: string | undefined): string | undefined {
  if (!appData) return undefined;
  const base = path.join(appData, 'Claude', 'claude-code');
  const num = (v: string) => v.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const newer = (a: string, b: string) => {
    const [x, y] = [num(a), num(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++)
      if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0);
    return 0;
  };
  let versions: string[];
  try {
    versions = fs
      .readdirSync(base)
      .filter((v) => /^\d+(\.\d+)*$/.test(v))
      .sort(newer);
  } catch {
    return undefined;
  }
  for (const v of versions) {
    let hashes: string[] = [];
    try {
      hashes = fs.readdirSync(path.join(base, v));
    } catch {}
    for (const h of hashes) {
      const exe = path.join(base, v, h, 'claude.exe');
      if (fs.lstatSync(exe, { throwIfNoEntry: false })?.isFile()) return exe;
    }
  }
  return undefined;
}

export function loadConfig(
  overrides: Partial<MoneyEngineConfig> & { env?: Environment } = {},
): MoneyEngineConfig {
  const rootDir = overrides.rootDir ?? findRootDir();
  const envFile = path.join(rootDir, '.env');
  if (fs.existsSync(envFile) && process.env.MONEYENGINE_SKIP_DOTENV !== '1') process.loadEnvFile(envFile);
  const e = process.env;
  const env = oneOf(overrides.env ?? e.MONEYENGINE_ENV ?? 'development', 'MONEYENGINE_ENV', [
    'development',
    'test',
    'production',
  ] as const);
  const limitsFile = path.join(rootDir, 'configs', 'operation.json');
  if (!fs.existsSync(limitsFile)) throw new ConfigError(`Arquivo de limites ausente: ${limitsFile}`);
  const limits = overrides.limits ?? parseLimits(JSON.parse(fs.readFileSync(limitsFile, 'utf8')));
  const abs = (p: string | undefined) => (p ? path.resolve(rootDir, p) : undefined);
  const dataDir = overrides.dataDir ?? abs(e.MONEYENGINE_DATA_DIR) ?? path.join(rootDir, 'data');
  const installed = path.join(dataDir, 'MoneyEngine Brain');
  const hasBrain =
    fs.lstatSync(installed, { throwIfNoEntry: false })?.isDirectory() &&
    fs.lstatSync(path.join(installed, '.brain'), { throwIfNoEntry: false })?.isDirectory() &&
    fs.lstatSync(path.join(installed, '.brain', 'portable.json'), { throwIfNoEntry: false })?.isFile();
  const localClaude = path.join(
    os.homedir(),
    '.local',
    'bin',
    process.platform === 'win32' ? 'claude.exe' : 'claude',
  );
  const defaultClaude =
    env !== 'test' && e.MONEYENGINE_SKIP_DOTENV !== '1'
      ? fs.existsSync(localClaude)
        ? localClaude
        : findDesktopClaude(e.APPDATA)
      : undefined;
  return {
    env,
    rootDir,
    dataDir,
    logDir: overrides.logDir ?? abs(e.MONEYENGINE_LOG_DIR) ?? path.join(rootDir, 'logs'),
    brainPath:
      'brainPath' in overrides
        ? overrides.brainPath
        : (abs(e.MONEYENGINE_BRAIN_PATH) ?? (hasBrain ? installed : undefined)),
    openbotCliPath: 'openbotCliPath' in overrides ? overrides.openbotCliPath : abs(e.OPENBOT_CLI_PATH),
    claudeCliPath:
      'claudeCliPath' in overrides ? overrides.claudeCliPath : (abs(e.CLAUDE_CLI_PATH) ?? defaultClaude),
    limits,
  };
}
