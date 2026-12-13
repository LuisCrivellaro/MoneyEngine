import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { redactText, ValidationError } from '../../shared/src/index.ts';
import type { AgentExecutor, AgentRunOptions, AgentRunResult } from './contracts.ts';

/**
 * Executor via Claude Code em modo não interativo (`claude -p --agent <id>`), na pasta do repositório.
 * - O subagente vem de `.claude/agents/<id>.md` (gerado de agents/<id>/).
 * - Ferramentas: só as regras de `--allowedTools`; com `--permission-prompts none`, qualquer outra
 *   ação que pediria permissão é negada. Nada de modo irrestrito.
 * - Custo: `--max-budget-usd` por execução; o custo real informado volta em `costUsd`.
 * - Tarefa pela entrada padrão, nunca por argumento.
 */
export class ClaudeCodeExecutor implements AgentExecutor {
  readonly name = 'claude-code';
  private readonly claudePath: string;
  private readonly cwd: string;

  constructor(opts: { claudePath: string | undefined; cwd: string }) {
    if (!opts.claudePath) throw new ValidationError('CLAUDE_CLI_PATH não configurado');
    this.claudePath = opts.claudePath;
    this.cwd = opts.cwd;
  }

  /** Argumentos da execução (exposto para teste). */
  static args(agent: string, opts: AgentRunOptions): string[] {
    const a = [
      '-p',
      '--agent',
      agent,
      '--output-format',
      'json',
      '--permission-prompts',
      'none',
      '--no-session-persistence',
    ];
    if (opts.maxBudgetUsd !== undefined) a.push('--max-budget-usd', String(opts.maxBudgetUsd));
    if (opts.allowedTools?.length) a.push('--allowedTools', opts.allowedTools.join(','));
    return a;
  }

  private exec(
    args: string[],
    stdin: string,
    timeoutMs: number,
  ): Promise<{ code: number; out: string; err: string }> {
    return new Promise((resolve) => {
      if (!fs.existsSync(this.claudePath))
        return resolve({ code: 127, out: '', err: `Claude Code não encontrado: ${this.claudePath}` });
      const child = spawn(this.claudePath, args, {
        cwd: this.cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env, MONEYENGINE_EXECUTOR: 'claude-code' },
      });
      let out = '';
      let err = '';
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill();
      }, timeoutMs);
      child.stdout.on('data', (d) => {
        out += d;
      });
      child.stderr.on('data', (d) => {
        err += d;
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({ code: timedOut ? 124 : (code ?? 1), out, err });
      });
      child.on('error', (e) => {
        clearTimeout(timer);
        resolve({ code: 127, out: '', err: e.message });
      });
      child.stdin.end(stdin);
    });
  }

  async isAvailable(): Promise<{ available: boolean; detail: string }> {
    if (!fs.existsSync(this.claudePath)) return { available: false, detail: 'Claude Code não encontrado' };
    const r = await new Promise<{ code: number; out: string }>((resolve) => {
      const child = spawn(this.claudePath, ['--version'], { windowsHide: true });
      let out = '';
      child.stdout.on('data', (d) => {
        out += d;
      });
      child.on('close', (code) => resolve({ code: code ?? 1, out }));
      child.on('error', (e) => resolve({ code: 127, out: e.message }));
    });
    return r.code === 0
      ? { available: true, detail: r.out.trim() }
      : { available: false, detail: `código ${r.code}` };
  }

  async run(agent: string, prompt: string, opts: AgentRunOptions): Promise<AgentRunResult> {
    // nosemgrep: ajinabraham.njsscan.dos.regex_dos.regex_dos -- regex ancorada de classe simples, sem retrocesso exponencial
    if (!/^[a-z0-9-]+$/.test(agent)) throw new ValidationError(`agente inválido: ${agent}`);
    const { code, out, err } = await this.exec(ClaudeCodeExecutor.args(agent, opts), prompt, opts.timeoutMs);
    return ClaudeCodeExecutor.parse(code, out, err);
  }

  /** Interpreta a saída JSON do `claude -p --output-format json` (exposto para teste). */
  static parse(code: number, out: string, err: string): AgentRunResult {
    let parsed: Record<string, unknown> | null = null;
    try {
      const v = JSON.parse(out.trim()) as unknown;
      if (v && typeof v === 'object' && !Array.isArray(v)) parsed = v as Record<string, unknown>;
    } catch {
      parsed = null;
    }
    const cost = typeof parsed?.total_cost_usd === 'number' ? parsed.total_cost_usd : null;
    const turns = typeof parsed?.num_turns === 'number' ? parsed.num_turns : null;
    const text = typeof parsed?.result === 'string' ? parsed.result : out || err;
    const isError =
      parsed?.is_error === true ||
      (typeof parsed?.subtype === 'string' && parsed.subtype.startsWith('error'));
    const status: AgentRunResult['status'] =
      code === 124
        ? 'timed_out'
        : code === 127
          ? 'unreachable'
          : code === 0 && parsed && !isError
            ? 'done'
            : 'failed';
    const limited =
      status === 'failed' && /hit your .*limit|usage limit|rate limit|limite de uso/i.test(text);
    const detail = parsed?.subtype && status === 'failed' ? `[${String(parsed.subtype)}] ` : '';
    return {
      status: limited ? 'rate_limited' : status,
      exitCode: code,
      output: redactText(`${detail}${text}`).slice(0, 20_000),
      costUsd: cost,
      turns,
    };
  }
}
