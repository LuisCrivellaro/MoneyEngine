import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, test } from 'node:test';
import { NotConnectedError, ValidationError } from '../../shared/src/index.ts';
import { INTEGRATIONS, NotConnectedCheckout, NotConnectedDelivery, OpenBotExecutor } from '../src/index.ts';

const fakeCli = path.join(import.meta.dirname, 'fake-openbot-cli.mjs');

describe('Registro de integrações', () => {
  test('integrações comerciais estão marcadas como pendentes', () => {
    for (const id of ['hotmart', 'supabase', 'cloudflare', 'meta-ads', 'email'])
      assert.equal(INTEGRATIONS.find((i) => i.id === id)?.status, 'pending', id);
    assert.equal(new Set(INTEGRATIONS.map((i) => i.id)).size, INTEGRATIONS.length);
  });
  test('adaptadores não conectados falham de forma explícita', async () => {
    assert.throws(() => new NotConnectedCheckout('hotmart').parseWebhook(), NotConnectedError);
    await assert.rejects(new NotConnectedDelivery('hotmart').grantAccess(), NotConnectedError);
  });
});

describe('OpenBotExecutor (CLI simulado com a interface real)', () => {
  const ex = new OpenBotExecutor({ cliPath: fakeCli });
  test('disponibilidade e códigos de saída mapeados', async () => {
    assert.deepEqual(await ex.isAvailable(), { available: true, detail: '2 agente(s) com scripts locais' });
    const ok = await ex.run('ok', 'tarefa secreta via stdin', { timeoutMs: 60_000, idempotencyKey: 'k1' });
    assert.equal(ok.status, 'done');
    const parsed = JSON.parse(ok.output);
    assert.equal(parsed.echo, 'tarefa secreta via stdin', 'tarefa enviada por stdin');
    assert.deepEqual(parsed.args, ['-', '--wait', '--timeout', '1m', '--json', '--id', 'k1']);
    assert.equal((await ex.run('pessoa', 'x', { timeoutMs: 1000 })).status, 'needs_person');
    assert.equal((await ex.run('falha', 'x', { timeoutMs: 1000 })).status, 'failed');
    assert.equal((await ex.run('outro', 'x', { timeoutMs: 1000 })).status, 'unreachable');
  });
  test('CLI ausente ou não configurado', async () => {
    assert.throws(() => new OpenBotExecutor({ cliPath: undefined }), ValidationError);
    const missing = new OpenBotExecutor({ cliPath: path.join(import.meta.dirname, 'nao-existe.mjs') });
    assert.equal((await missing.isAvailable()).available, false);
  });
});
