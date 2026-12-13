#!/usr/bin/env node
/**
 * Hook PreToolUse dos subagentes do MoneyEngine (`.claude/agents/<id>.md`).
 * Lê o evento do Claude Code na entrada padrão e bloqueia (código 2) o que estiver fora das permissões
 * do agente: Bash fora dos prefixos liberados, encadeamento de comandos, comandos proibidos e escrita
 * fora do escopo. Erro interno também bloqueia: na dúvida, nega.
 */
import { AgentRegistry, checkToolUse } from '../../core/src/index.ts';
import { findRootDir } from '../../shared/src/index.ts';

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

async function main(): Promise<number> {
  const agentId = process.argv[2];
  if (!agentId) {
    process.stderr.write('guard: informe o id do agente\n');
    return 2;
  }
  const event = JSON.parse((await readStdin()) || '{}') as {
    tool_name?: string;
    tool_input?: Record<string, unknown>;
  };
  const root = findRootDir();
  const def = AgentRegistry.load(root).get(agentId);
  const verdict = checkToolUse(def, String(event.tool_name ?? ''), event.tool_input ?? {}, root);
  if (verdict.allow) return 0;
  process.stderr.write(`Bloqueado pela guarda do MoneyEngine (${agentId}): ${verdict.reason}\n`);
  return 2;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err: unknown) => {
    process.stderr.write(
      `guard: erro interno, ação negada: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    process.exitCode = 2;
  },
);
