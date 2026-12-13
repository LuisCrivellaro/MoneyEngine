import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { buildStatic } from '../src/build-static.ts';

const repo = path.resolve(import.meta.dirname, '../../..');

/** Monta um repositório temporário com a fábrica real e um produto de exemplo. */
function sandbox(main: string) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'me-build-'));
  fs.cpSync(path.join(repo, 'packages/factory/src'), path.join(root, 'packages/factory/src'), {
    recursive: true,
  });
  fs.mkdirSync(path.join(root, 'packages/shared/src'), { recursive: true });
  fs.copyFileSync(
    path.join(repo, 'packages/shared/src/errors.ts'),
    path.join(root, 'packages/shared/src/errors.ts'),
  );
  fs.mkdirSync(path.join(root, 'products/demo/src'), { recursive: true });
  fs.mkdirSync(path.join(root, 'products/demo/public'), { recursive: true });
  fs.writeFileSync(path.join(root, 'products/demo/src/main.ts'), main);
  fs.writeFileSync(path.join(root, 'products/demo/public/index.html'), '<!doctype html><title>demo</title>');
  fs.writeFileSync(path.join(root, 'products/demo/public/revoked.json'), '[]');
  for (const icon of ['icon-192.png', 'icon-512.png'])
    fs.writeFileSync(path.join(root, 'products/demo/public', icon), 'png de teste');
  fs.mkdirSync(path.join(root, 'products/demo/design'), { recursive: true });
  fs.writeFileSync(path.join(root, 'products/demo/design/tokens.css'), ':root{}');
  return root;
}

const pwa = {
  id: 'demo',
  name: 'Demo',
  shortName: 'Demo',
  description: 'x',
  lang: 'pt-BR',
  themeColor: '#112233',
  backgroundColor: '#ffffff',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
  ],
};

describe('build estático de produto', () => {
  it('gera JS sem tipos, imports .js, manifesto e service worker, e o código roda', async () => {
    const root = sandbox(
      [
        "import { priceFor, type PriceResult } from '../../../packages/factory/src/money.ts';",
        'export const result: PriceResult = priceFor({ costCents: 1000, targetMarginBps: 5000 });',
      ].join('\n'),
    );
    const outDir = path.join(root, 'products/demo/dist');
    const r = buildStatic({
      rootDir: root,
      entry: 'products/demo/src/main.ts',
      allowedDirs: ['products/demo/src', 'packages/factory/src', 'packages/shared/src'],
      publicDir: 'products/demo/public',
      copy: [{ from: 'products/demo/design/tokens.css', to: 'tokens.css' }],
      outDir,
      version: 'v1',
      pwa,
    });
    assert.equal(fs.readFileSync(path.join(outDir, 'tokens.css'), 'utf8'), ':root{}');
    assert.ok(fs.existsSync(path.join(outDir, 'revoked.json')));
    assert.ok(
      !fs.readFileSync(path.join(outDir, 'sw.js'), 'utf8').includes('revoked.json'),
      'lista de cancelamentos fora do pré-cache',
    );
    assert.ok(fs.readFileSync(path.join(outDir, 'sw.js'), 'utf8').includes('./tokens.css'));
    assert.deepEqual(r.modules, [
      'products/demo/src/main.js',
      'packages/factory/src/money.js',
      'packages/shared/src/errors.js',
    ]);
    assert.equal(r.entryUrl, './app/products/demo/src/main.js');
    assert.ok(r.files.includes('./index.html') && r.files.includes('./sw.js'));
    const main = fs.readFileSync(path.join(outDir, 'app/products/demo/src/main.js'), 'utf8');
    assert.ok(main.includes("money.js'") && !main.includes('.ts'));
    assert.ok(
      fs.readFileSync(path.join(outDir, 'sw.js'), 'utf8').includes('./app/packages/factory/src/money.js'),
    );
    const mod = await import(pathToFileURL(path.join(outDir, 'app/products/demo/src/main.js')).href);
    assert.equal(mod.result.priceCents, 2000);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('recusa manifesto que aponta para ícone ausente, com a instrução para gerar', () => {
    const root = sandbox('export const x = 1;');
    fs.rmSync(path.join(root, 'products/demo/public/icon-512.png'));
    assert.throws(
      () =>
        buildStatic({
          rootDir: root,
          entry: 'products/demo/src/main.ts',
          allowedDirs: ['products/demo/src'],
          publicDir: 'products/demo/public',
          outDir: path.join(root, 'products/demo/dist'),
          version: 'v1',
          pwa,
        }),
      /icon-512\.png.*me products icons/,
    );
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('recusa cópia de arquivo fora do repositório ou do build', () => {
    const root = sandbox('export const x = 1;');
    for (const copy of [
      [{ from: '../fora.txt', to: 'a.txt' }],
      [{ from: 'products/demo/design/tokens.css', to: '../../escapou.css' }],
      [{ from: 'products/demo/design/nao-existe.css', to: 'a.css' }],
    ])
      assert.throws(
        () =>
          buildStatic({
            rootDir: root,
            entry: 'products/demo/src/main.ts',
            allowedDirs: ['products/demo/src'],
            outDir: path.join(root, 'products/demo/dist'),
            version: 'v1',
            copy,
          }),
        /build:/,
      );
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('recusa import de node:, de pacote npm e fora das pastas permitidas', () => {
    for (const bad of [
      "import fs from 'node:fs';",
      "import x from 'left-pad';",
      "import { a } from '../../../packages/shared/src/errors.ts';",
    ]) {
      const root = sandbox(bad);
      assert.throws(
        () =>
          buildStatic({
            rootDir: root,
            entry: 'products/demo/src/main.ts',
            allowedDirs: ['products/demo/src', 'packages/factory/src'],
            outDir: path.join(root, 'products/demo/dist'),
            version: 'v1',
          }),
        /build:/,
      );
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
