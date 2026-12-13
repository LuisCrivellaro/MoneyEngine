import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { redactText, ValidationError } from '../../shared/src/index.ts';
import type { AgentExecutor, AgentRunOptions, AgentRunResult } from './contracts.ts';

/**
 * Executor via CLI oficial do OpenBot (resources/cli/openbot-cli.mjs).
 * Interface real verificada no CLI instalado:
 *   openbot-cli list [--json]
 *   openbot-cli run <agent> <task|-> [--wait] [--timeout 30m] [--id <key>] [--json]
 * Códigos de saída: 0 ok, 1 falhou/recusou, 2 linha de comando errada, 3 aguarda pessoa,
 * 4 tempo esgotado (o trabalho continua), 5 OpenBot inacessível ou agente não encontrado.
 * A tarefa é enviada pela entrada padrão ("-"), nunca por argumento, para não vazar em listas de processos.
 */
export class OpenBotExecutor implements AgentExecutor {
  readonly name = 'openbot';
  private readonly cliPath: string;
  private readonly nodePath: string;

  constructor(opts: { cliPath: string | undefined; nodePath?: string }) {
    if (!opts.cliPath) throw new ValidationError('OPENBOT_CLI_PATH não configurado');
    this.cliPath = opts.cliPath;
    this.nodePath = opts.nodePath ?? process.execPath;
  }

  private exec(
    args: string[],
    stdin: string | null,
    timeoutMs: number,
  ): Promise<{ code: number; out: string }> {
    return new Promise((resolve) => {
      if (!fs.existsSync(this.cliPath))
        return resolve({ code: 5, out: `CLI não encontrado: ${this.cliPath}` });
      const child = spawn(this.nodePath, [this.cliPath, ...args], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
      let out = '';
      const timer = setTimeout(() => child.kill(), timeoutMs);
      child.stdout.on('data', (d) => {
        out += d;
      });
      child.stderr.on('data', (d) => {
        out += d;
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({ code: code ?? 1, out: redactText(out).slice(0, 20_000) });
      });
      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({ code: 5, out: err.message });
      });
      if (stdin !== null) child.stdin.end(stdin);
      else child.stdin.end();
    });
  }

  /** Lista crua dos agentes com scripts locais ligados (`list --json`). */
  async listAgents(): Promise<{ ok: boolean; out: string; detail: string }> {
    const { code, out } = await this.exec(['list', '--json'], null, 20_000);
    return {
      ok: code === 0,
      out,
      detail: code === 0 ? 'ok' : code === 5 ? 'OpenBot fechado ou inacessível' : `código ${code}`,
    };
  }

  async isAvailable(): Promise<{ available: boolean; detail: string }> {
    const { code, out } = await this.exec(['list', '--json'], null, 20_000);
    if (code === 0) {
      try {
        const parsed = JSON.parse(out) as unknown;
        const n = Array.isArray(parsed)
          ? parsed.length
          : Array.isArray((parsed as { agents?: unknown[] }).agents)
            ? (parsed as { agents: unknown[] }).agents.length
            : 0;
        return { available: true, detail: `${n} agente(s) com scripts locais` };
      } catch {
        return { available: true, detail: 'respondeu, saída não-JSON' };
      }
    }
    return { available: false, detail: code === 5 ? 'OpenBot fechado ou inacessível' : `código ${code}` };
  }

  async run(agent: string, prompt: string, opts: AgentRunOptions): Promise<AgentRunResult> {
    if (!agent.trim()) throw new ValidationError('agente obrigatório');
    const minutes = Math.max(1, Math.ceil(opts.timeoutMs / 60_000));
    const args = ['run', agent, '-', '--wait', '--timeout', `${minutes}m`, '--json'];
    if (opts.idempotencyKey) args.push('--id', opts.idempotencyKey);
    const { code, out } = await this.exec(args, prompt, opts.timeoutMs + 30_000);
    const status: AgentRunResult['status'] =
      code === 0
        ? 'done'
        : code === 3
          ? 'needs_person'
          : code === 4
            ? 'timed_out'
            : code === 5
              ? 'unreachable'
              : 'failed';
    // O OpenBot não informa custo pela CLI: fica como desconhecido, nunca zero.
    return { status, exitCode: code, output: out, costUsd: null, turns: null };
  }
}
