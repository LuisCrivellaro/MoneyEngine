import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { iconJobs } from '../src/pwa.ts';

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512"/></svg>';

describe('iconJobs', () => {
  it('gera um trabalho por PNG, sem repetir arquivo usado em dois propósitos', () => {
    const jobs = iconJobs(SVG, [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ]);
    assert.deepEqual(
      jobs.map((j) => [j.file, j.size]),
      [
        ['icon-192.png', 192],
        ['icon-512.png', 512],
      ],
    );
    assert.match(jobs[0]?.html ?? '', /width="192" height="192"/);
    assert.match(jobs[0]?.html ?? '', /data:image\/svg\+xml;base64,/);
  });

  it('recusa SVG com script, evento ou referência externa', () => {
    const icons = [{ src: 'a.png', sizes: '192x192', type: 'image/png' }];
    assert.throws(() => iconJobs('<svg><script>alert(1)</script></svg>', icons), /script/);
    assert.throws(() => iconJobs('<svg onload="x()"></svg>', icons), /script/);
    assert.throws(() => iconJobs('<svg><image href="https://x.test/a.png"/></svg>', icons), /externa/);
    assert.throws(() => iconJobs('<html></html>', icons), /não é SVG/);
  });

  it('recusa tamanho não quadrado, nome com pasta e o mesmo arquivo com dois tamanhos', () => {
    assert.throws(() => iconJobs(SVG, [{ src: 'a.png', sizes: '192x100', type: 'image/png' }]), /tamanho/);
    assert.throws(() => iconJobs(SVG, [{ src: '../a.png', sizes: '192x192', type: 'image/png' }]), /nome/);
    assert.throws(
      () =>
        iconJobs(SVG, [
          { src: 'a.png', sizes: '192x192', type: 'image/png' },
          { src: 'a.png', sizes: '512x512', type: 'image/png' },
        ]),
      /dois tamanhos/,
    );
  });
});
