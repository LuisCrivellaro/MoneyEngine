import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AgentRegistry, planWorkflow, TaskQueue } from '../../core/src/index.ts';
import { loadConfig } from '../../shared/src/index.ts';
import { correctionParent, rehearsal } from './e2e/ensaio.ts';

test('correções partem apenas do relatório concluído pelo Orchestrator', () => {
  const { rootDir, limits } = loadConfig({ env: 'test' });
  const agents = AgentRegistry.load(rootDir);
  const queue = new TaskQueue({ dbPath: ':memory:', agents, limits });
  try {
    const { tasks } = planWorkflow(queue, rehearsal(agents), {
      createdBy: 'orchestrator',
      runId: 'calda-12-1',
    });
    const report = tasks.at(-1);
    assert.ok(report);
    const args = ['--from', 'orchestrator', '--parent', report.id];
    assert.throws(() => correctionParent(args, queue), /concluída/);
    const done = { get: () => ({ ...report, status: 'succeeded' as const }) };
    assert.equal(correctionParent(args, done), report.id);
    assert.throws(() => correctionParent([...args, '--from', 'auditor'], done), /restrita/);
    assert.throws(() => correctionParent([...args, '--sensitive', 'publish'], done), /restrita/);
    assert.throws(
      () =>
        correctionParent(args, {
          get: () => ({ ...done.get(), inputs: { ...report.inputs, runId: 'outro' } }),
        }),
      /concluída/,
    );
  } finally {
    queue.close();
  }
});
