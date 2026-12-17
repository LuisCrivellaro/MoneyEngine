import os from 'node:os';
import path from 'node:path';
import { PermissionDeniedError } from '../../shared/src/index.ts';

/**
 * Canal humano: ações que só o Luis toma (aprovar, rejeitar, retomar a operação, reenfileirar,
 * agir "--by luis") exigem um terminal interativo fora de qualquer executor de agente.
 * É uma camada a mais além da guarda dos subagentes (que já bloqueia esses comandos) e do OpenBot
 * em "Ask first": um agente rodando comandos sem terminal interativo não consegue se passar pelo Luis.
 * Exceção única: a suíte de testes automatizados (`node --test`), que roda sem terminal. Ela só vale
 * para uma fila de teste numa pasta temporária: forjar as variáveis não alcança a fila real
 * (achado A1 da auditoria de 17/12/2026).
 */
export function humanChannel(
  env: NodeJS.ProcessEnv = process.env,
  isTTY: boolean = Boolean(process.stdin.isTTY),
): { ok: boolean; why: string } {
  if (env.MONEYENGINE_EXECUTOR)
    return {
      ok: false,
      why: `comando rodando dentro de um executor de agente (${env.MONEYENGINE_EXECUTOR})`,
    };
  if (isTTY) return { ok: true, why: 'terminal interativo' };
  if (env.NODE_TEST_CONTEXT && isThrowawayTestQueue(env))
    return { ok: true, why: 'suíte de testes automatizados em fila temporária' };
  return { ok: false, why: 'sem terminal interativo (agente, script ou rotina)' };
}

/** Garante que uma ação em nome de um aprovador humano venha do canal humano. */
export function requireHuman(actor: string, approvers: string[], action: string): void {
  if (!approvers.includes(actor)) return;
  const ch = humanChannel();
  if (!ch.ok)
    throw new PermissionDeniedError(
      `${action} em nome de ${actor} só no terminal interativo do Luis: ${ch.why}. Agentes não agem em nome do Luis.`,
    );
}

/** Fila de teste descartável: ambiente "test" e pasta de dados dentro da pasta temporária do sistema. */
function isThrowawayTestQueue(env: NodeJS.ProcessEnv): boolean {
  if (env.MONEYENGINE_ENV !== 'test' || !env.MONEYENGINE_DATA_DIR) return false;
  const rel = path.relative(path.resolve(os.tmpdir()), path.resolve(env.MONEYENGINE_DATA_DIR));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}
