import fs from 'node:fs';
import path from 'node:path';
import { AgentRegistry } from '../../core/src/index.ts';
import {
  collectNotes,
  editedNotes,
  installNotes,
  isManaged,
  loadTransfer,
  managedRoot,
  mergeBaseInto,
  type Notes,
  saveTransfer,
  templateNotes,
  validateNotes,
} from '../../memory/src/portable.ts';
import { Vault } from '../../memory/src/vault.ts';
import { ConflictError, PermissionDeniedError, ValidationError } from '../../shared/src/index.ts';
import { humanChannel } from './human.ts';
import type { CliArgs, TeamContext } from './team.ts';

/** Material de reconstrução revisado no Git. A cópia operacional fica fora do versionamento. */
export function brainBaseline(root: string): Notes {
  const v = new Vault({ root: path.join(root, 'resources', 'brain') });
  const notes = templateNotes();
  for (const file of v.walk()) {
    if (!file.endsWith('.md')) continue;
    const name = v.relative(file);
    if (notes.has(name)) throw new ConflictError('Nota de base repetida');
    notes.set(name, fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n'));
  }
  const agents = AgentRegistry.load(root).list();
  const entries: string[] = [];
  for (const a of agents) {
    const lines = (items: string[]) => items.map((x) => `- ${x}`).join('\n');
    const profile = `01 - Agents/${a.name}.md`;
    entries.push(`- [[${a.name}]] · ${a.role}`);
    notes.set(
      profile,
      `---
tipo: perfil
gerado: true
fonte: agents/${a.id}/agent.json
---

# ${a.name}

${a.objective}

Definição local em agents/${a.id}/prompt.md. A existência deste perfil não comprova execução remota.

## Responsabilidades

${lines(a.responsibilities)}

## Entradas

${lines(a.inputs)}

## Entregas

${lines(a.outputs)}

## Fila e memória

- Tarefas permitidas — ${a.permissions.taskTypes.join(', ')}.
- Pode delegar para — ${a.permissions.canDelegateTo.join(', ') || 'ninguém'}.
- Áreas de escrita — ${a.permissions.vaultWrite.join(', ')}.
- Skills — ${a.skills.join(', ')}.
- Ferramentas declaradas — ${a.runtime.tools.join(', ')}.
- MCPs declarados — ${a.runtime.mcpServers.join(', ') || 'nenhum'}.

## Critérios de qualidade

${lines(a.qualityCriteria)}

## Limites e falhas

${lines([...a.limitations, ...a.errorHandling])}

## Indicadores

${lines(a.kpis.map((k) => k.name + ' — ' + k.definition))}

Consultar [[Protocolo dos Agentes]] e [[MASTER_RULES]].
`,
    );
  }
  notes.set(
    '01 - Agents/Equipe.md',
    `# Equipe do MoneyEngine

Perfis derivados das definições versionadas. Consultar a fila e o diagnóstico do executor antes de utilizar cada papel.

${entries.join('\n')}
`,
  );
  validateNotes(notes, notes);
  return notes;
}

export async function portableBrain(ctx: TeamContext, action: string, a: CliArgs) {
  const { dataDir, rootDir, brainPath } = ctx.config;
  const target = managedRoot(dataDir);
  const baseline = brainBaseline(rootDir);
  if (process.env.MONEYENGINE_EXECUTOR && action !== 'verify')
    throw new PermissionDeniedError('Transferência reservada ao ambiente de desenvolvimento.');
  if (action === 'merge-base') {
    if (!brainPath || path.relative(target, brainPath) === '')
      throw new ValidationError('merge-base só se aplica ao cofre externo (MONEYENGINE_BRAIN_PATH).');
    const apply = a.flags.apply === true;
    if (apply) {
      const ch = humanChannel();
      if (!ch.ok)
        throw new PermissionDeniedError(
          `Cópia para o cofre original só no terminal interativo do Luis: ${ch.why}.`,
        );
    }
    const names = mergeBaseInto(path.join(rootDir, 'resources', 'brain'), brainPath, apply);
    for (const n of names) ctx.out(`  ${apply ? 'copiada' : 'copiaria'}: ${n}`);
    return ctx.out(
      `${names.length} nota(s) da base ${apply ? 'copiadas' : 'faltam'} no cofre. Nenhuma nota existente foi alterada.${apply ? '' : ' Use --apply para copiar.'}`,
    );
  }
  if (brainPath && path.relative(target, brainPath) !== '') {
    if (action === 'restore' || action === 'export')
      throw new ConflictError(
        'Cofre externo configurado. A transferência automática só aceita a cópia local gerenciada.',
      );
    const external = ctx.vault();
    const state = external.context();
    if (!state.phase.length || !state.checkpointState.length)
      throw new ValidationError('Cofre externo incompleto. Preservado sem alterações.');
    return ctx.out(
      'Cofre externo configurado. Contexto e checkpoint acessíveis. Sem instalação, exportação ou alteração do original.',
    );
  }
  if (action === 'restore') {
    if (typeof a.flags.file !== 'string')
      throw new ValidationError('Informe --file com o pacote .me-brain.json');
    const notes = loadTransfer(path.resolve(a.flags.file), baseline);
    await installNotes(dataDir, notes, baseline);
    return ctx.out(
      `Memória restaurada. ${notes.size} notas verificadas. Nenhuma conta ou credencial foi transferida.`,
    );
  }
  if (action === 'install' && !fs.lstatSync(target, { throwIfNoEntry: false })) {
    await installNotes(dataDir, baseline, baseline);
    return ctx.out(
      `MoneyEngine Brain reconstruído com ${baseline.size} notas em ${path.relative(rootDir, target)}.`,
    );
  }
  const v = new Vault({ root: target });
  if (!isManaged(v))
    throw new ConflictError('Pasta existente sem identificação do instalador. Conteúdo preservado.');
  const include = a.multi.include ?? [];
  const notes = collectNotes(v, baseline, include);
  if (action === 'export') {
    const unreviewed = editedNotes(notes, baseline).filter((n) => !include.includes(n));
    if (unreviewed.length)
      throw new ValidationError(
        `Notas da base editadas localmente. Revise e inclua explicitamente com --include: ${unreviewed.join('; ')}`,
      );
    const output = saveTransfer(dataDir, notes, baseline);
    return ctx.out(
      `${notes.size} notas. Apenas base e notas adicionais selecionadas. Pacote: ${path.relative(rootDir, output)}`,
    );
  }
  const state = v.context();
  if (!state.phase.length || !state.checkpointState.length)
    throw new ValidationError('Fase ou estado ausente.');
  return ctx.out(
    `OK MoneyEngine Brain · ${notes.size} notas verificadas. Perfis, regras, modelos e contexto presentes. Sem sobrescrita.`,
  );
}
