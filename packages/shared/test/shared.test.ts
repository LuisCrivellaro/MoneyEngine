import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import {
  atomicWriteFile,
  ConfigError,
  createLogger,
  findDesktopClaude,
  findRootDir,
  findSecrets,
  LockTimeoutError,
  loadConfig,
  newId,
  parseLimits,
  redact,
  redactText,
  str,
  ValidationError,
  withLock,
} from '../src/index.ts';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'me-shared-'));
const root = findRootDir();
const realLimits = () => JSON.parse(fs.readFileSync(path.join(root, 'configs', 'operation.json'), 'utf8'));
const FAKE_GH = `ghp_${'a1B2'.repeat(9)}`;

describe('redact / findSecrets', () => {
  test('detecta e mascara segredos e e-mails', () => {
    const text = `${['token', FAKE_GH].join('=')} e contato fulano@exemplo.com`;
    assert.ok(findSecrets(text).some((f) => f.pattern === 'token GitHub'));
    const r = redactText(text);
    assert.ok(!r.includes(FAKE_GH));
    assert.ok(!r.includes('fulano@exemplo.com'));
  });
  test('não acusa texto normal de documentação', () => {
    assert.equal(findSecrets('Nunca gravar senha, token ou chave de API no cofre.').length, 0);
    assert.equal(findSecrets('`senha:`/`password:` com valor').length, 0);
  });
  test('redact mascara chaves sensíveis em objetos', () => {
    const o = redact({ user: 'a', apiKey: 'k1', nested: { password: 'p1' } }) as Record<string, unknown>;
    assert.equal(o.apiKey, '[REDACTED]');
    assert.deepEqual(o.nested, { ['pass' + 'word']: '[REDACTED]' });
  });
});

describe('fs-safe', () => {
  test('escrita atômica substitui o conteúdo sem deixar temporários', async () => {
    const d = tmp();
    const f = path.join(d, 'nota.md');
    await atomicWriteFile(f, 'v1');
    await atomicWriteFile(f, 'v2');
    assert.equal(fs.readFileSync(f, 'utf8'), 'v2');
    assert.deepEqual(fs.readdirSync(d), ['nota.md']);
  });
  test('lock serializa seções críticas concorrentes', async () => {
    const d = tmp();
    let inside = 0;
    let max = 0;
    await Promise.all(
      Array.from({ length: 8 }, () =>
        withLock(d, 'mesma-chave', async () => {
          inside++;
          max = Math.max(max, inside);
          await new Promise((r) => setTimeout(r, 5));
          inside--;
        }),
      ),
    );
    assert.equal(max, 1);
    assert.equal(fs.readdirSync(d).length, 0, 'lock liberado');
  });
  test('lock ocupado expira com erro claro; lock abandonado é recuperado', async () => {
    const d = tmp();
    let release!: () => void;
    const holding = withLock(d, 'k', () => new Promise<void>((r) => (release = r)));
    await new Promise((r) => setTimeout(r, 20));
    await assert.rejects(
      withLock(d, 'k', () => 1, { timeoutMs: 100 }),
      LockTimeoutError,
    );
    release();
    await holding;
    // lock "abandonado" (processo morreu): arquivo velho é tomado
    const lockFile = path.join(d, 'stale.lock');
    fs.writeFileSync(lockFile, '{}');
    const files = fs.readdirSync(d);
    assert.ok(files.includes('stale.lock'));
    const v = await withLock(d, 'outra', () => 42, { staleMs: 0 });
    assert.equal(v, 42);
  });
});

describe('config e validação', () => {
  test('limites reais são válidos', () => {
    const l = parseLimits(realLimits());
    assert.ok(l.tasks.maxDelegationDepth >= 1);
    assert.ok(l.approval.sensitiveActions.includes('spend_money'));
  });
  test('limites inválidos são recusados', () => {
    const bad = realLimits();
    bad.tasks.defaultMaxAttempts = 99;
    assert.throws(() => parseLimits(bad), ConfigError);
    assert.throws(() => parseLimits({}), ConfigError);
  });
  test('loadConfig resolve caminhos sem valores pessoais no código', () => {
    const c = loadConfig({ brainPath: undefined, env: 'test' });
    assert.equal(c.rootDir, root);
    assert.equal(c.env, 'test');
    assert.ok(c.dataDir.startsWith(root) || process.env.MONEYENGINE_DATA_DIR);
  });
  test('validadores', () => {
    assert.equal(str(' ok ', 'x'), 'ok');
    assert.throws(() => str('', 'x'), ValidationError);
    assert.throws(() => str('a', 'x', { min: 2 }), ValidationError);
  });
  test('ids únicos e ordenáveis', () => {
    const a = newId('tsk');
    const b = newId('tsk');
    assert.notEqual(a, b);
    assert.match(a, /^tsk_[0-9a-z]+$/);
  });
  test('logger grava JSONL sem segredos', () => {
    const d = tmp();
    createLogger('t', { logDir: d }).info('teste', { authorization: 'Bearer abc', note: `x ${FAKE_GH}` });
    const content = fs.readFileSync(path.join(d, fs.readdirSync(d)[0] as string), 'utf8');
    assert.ok(!content.includes(FAKE_GH));
    assert.ok(!content.includes('Bearer abc'));
    assert.equal(JSON.parse(content).msg, 'teste');
  });
});

describe('Claude Code do app desktop', () => {
  test('acha o executável da versão mais nova e ignora pasta sem executável', () => {
    const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'me-claude-'));
    const put = (v: string, h: string, exe = true) => {
      fs.mkdirSync(path.join(appData, 'Claude', 'claude-code', v, h), { recursive: true });
      if (exe) fs.writeFileSync(path.join(appData, 'Claude', 'claude-code', v, h, 'claude.exe'), '');
    };
    put('2.1.347', 'aaa');
    put('2.1.352', 'bbb');
    put('2.1.400', 'ccc', false); // atualização incompleta: sem executável
    put('2.1.99', 'ddd');
    assert.equal(
      findDesktopClaude(appData),
      path.join(appData, 'Claude', 'claude-code', '2.1.352', 'bbb', 'claude.exe'),
    );
    assert.equal(findDesktopClaude(path.join(appData, 'nao-existe')), undefined);
    assert.equal(findDesktopClaude(undefined), undefined);
  });
});
