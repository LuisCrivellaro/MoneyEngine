import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { ResearchCache, researchCacheKey } from '../src/index.ts';

const HOUR = 3_600_000;
const T0 = Date.parse('2026-12-13T10:00:00.000Z');

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'me-research-cache-'));
  let calls = 0;
  let clock = T0;
  const fetcher = (data: unknown) => async () => {
    calls++;
    return data;
  };
  return {
    dir,
    cache: new ResearchCache(dir),
    now: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
    calls: () => calls,
    fetcher,
  };
}

describe('Cache de pesquisa (me research)', () => {
  test('chave estável: ordem dos parâmetros e indefinidos não mudam a chave', () => {
    assert.equal(
      researchCacheKey('hn', { term: 'mei', limit: 20, tags: undefined }),
      researchCacheKey('hn', { limit: 20, term: 'mei' }),
    );
    assert.notEqual(researchCacheKey('hn', { term: 'mei' }), researchCacheKey('appstore', { term: 'mei' }));
  });

  test('segunda consulta dentro da validade vem do cache com a data da coleta original', async () => {
    const s = setup();
    const k = researchCacheKey('hn', { term: 'mei' });
    const first = await s.cache.get(k, s.fetcher([1, 2]), { now: s.now });
    assert.equal(first.fromCache, false);
    s.advance(2 * HOUR);
    const second = await s.cache.get(k, s.fetcher([9]), { now: s.now });
    assert.equal(second.fromCache, true);
    assert.deepEqual(second.data, [1, 2]);
    assert.equal(second.capturedAt, new Date(T0).toISOString(), 'nunca apresenta dado antigo como novo');
    assert.equal(s.calls(), 1);
  });

  test('vencido, --fresh ou validade 0 consultam a fonte', async () => {
    const s = setup();
    const k = researchCacheKey('appstore', { term: 'planilha' });
    await s.cache.get(k, s.fetcher(['a']), { now: s.now });
    s.advance(25 * HOUR);
    const expired = await s.cache.get(k, s.fetcher(['b']), { now: s.now });
    assert.equal(expired.fromCache, false);
    assert.deepEqual(expired.data, ['b']);
    const fresh = await s.cache.get(k, s.fetcher(['c']), { now: s.now, fresh: true });
    assert.equal(fresh.fromCache, false);
    assert.deepEqual((await s.cache.get(k, s.fetcher(['x']), { now: s.now })).data, ['c'], 'fresh atualiza');
    const off = await s.cache.get(k, s.fetcher(['d']), { now: s.now, maxAgeHours: 0 });
    assert.equal(off.fromCache, false);
    assert.equal(s.calls(), 4);
  });

  test('resultado vazio não é guardado (fonte fora do ar não vira "não existe")', async () => {
    const s = setup();
    const k = researchCacheKey('appstore-reviews', { appId: 1 });
    await s.cache.get(k, s.fetcher([]), { now: s.now });
    const again = await s.cache.get(k, s.fetcher([{ rating: 1 }]), { now: s.now });
    assert.equal(again.fromCache, false);
    assert.equal(s.calls(), 2);
  });

  test('arquivo corrompido é ignorado e a consulta vai à fonte', async () => {
    const s = setup();
    const k = researchCacheKey('hn', { term: 'x' });
    await s.cache.get(k, s.fetcher([1]), { now: s.now });
    for (const f of fs.readdirSync(s.dir)) fs.writeFileSync(path.join(s.dir, f), '{quebrado');
    const r = await s.cache.get(k, s.fetcher([2]), { now: s.now });
    assert.equal(r.fromCache, false);
    assert.deepEqual(r.data, [2]);
  });
});
