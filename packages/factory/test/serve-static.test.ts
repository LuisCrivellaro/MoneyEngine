import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { contentType, resolveStaticPath, serveStatic } from '../src/serve-static.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'me-serve-'));
fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><p>oi</p>');
fs.mkdirSync(path.join(dir, 'app'));
fs.writeFileSync(path.join(dir, 'app', 'main.js'), 'export {};');
fs.writeFileSync(path.join(path.dirname(dir), 'fora-me-serve.txt'), 'segredo');

describe('resolveStaticPath', () => {
  it('serve index na raiz e arquivos dentro da pasta', () => {
    assert.equal(resolveStaticPath(dir, '/'), path.join(dir, 'index.html'));
    assert.equal(resolveStaticPath(dir, '/app/main.js?v=1'), path.join(dir, 'app', 'main.js'));
  });
  it('não sai da pasta nem lista diretórios', () => {
    assert.equal(resolveStaticPath(dir, '/../fora-me-serve.txt'), null);
    assert.equal(resolveStaticPath(dir, '/%2e%2e/fora-me-serve.txt'), null);
    assert.equal(resolveStaticPath(dir, '/..%5cfora-me-serve.txt'), null);
    assert.equal(resolveStaticPath(dir, '/app'), null);
    assert.equal(resolveStaticPath(dir, '/%E0%A4%A'), null);
    assert.equal(resolveStaticPath(dir, '/nada.js'), null);
  });
  it('tipos certos para módulo, manifesto e desconhecido', () => {
    assert.match(contentType('a.js'), /^text\/javascript/);
    assert.match(contentType('m.webmanifest'), /^application\/manifest\+json/);
    assert.equal(contentType('x.bin'), 'application/octet-stream');
  });
});

describe('serveStatic', () => {
  let base = '';
  let close = () => {};
  before(async () => {
    const s = await serveStatic(dir, 41731);
    base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    close = () => s.close();
  });
  after(() => {
    close();
    fs.rmSync(path.join(path.dirname(dir), 'fora-me-serve.txt'), { force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('responde arquivos, 404 fora da pasta e 405 em POST', async () => {
    const ok = await fetch(`${base}/app/main.js`);
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get('content-type') ?? '', /javascript/);
    assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(await ok.text(), 'export {};');
    assert.equal((await fetch(`${base}/%2e%2e/fora-me-serve.txt`)).status, 404);
    assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 405);
  });
  it('recusa pasta sem index.html', () => {
    assert.throws(() => serveStatic(path.join(dir, 'app')), /index\.html/);
  });
});
