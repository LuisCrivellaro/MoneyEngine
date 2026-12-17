import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyBps,
  buildManifest,
  buildServiceWorker,
  type CollectionSpec,
  type Doc,
  decryptBackup,
  encryptBackup,
  formatMoney,
  generateLicenseKeys,
  I18n,
  LocalStore,
  MemoryKV,
  marginAt,
  missingTranslations,
  parseMoney,
  priceFor,
  type RateTable,
  type RateVersion,
  rateAgeDays,
  rateAt,
  signLicense,
  simpleReport,
  splitCents,
  validateRateTable,
  verifyLicense,
} from '../src/index.ts';

describe('money', () => {
  it('lê valores em formatos brasileiros e internacionais', () => {
    assert.equal(parseMoney('12,50'), 1250);
    assert.equal(parseMoney('R$ 1.234,56'), 123456);
    assert.equal(parseMoney('1.234'), 123400);
    assert.equal(parseMoney('12.5'), 1250);
    assert.equal(parseMoney('1,234.56'), 123456);
    assert.equal(parseMoney('-3'), -300);
    assert.equal(parseMoney('0,05'), 5);
    assert.equal(parseMoney('1.234.567,8'), 123456780);
  });

  it('recusa texto inválido ou ambíguo', () => {
    for (const bad of ['', 'abc', '1,2,3', '12,345', '1.23.4', '1..2']) assert.throws(() => parseMoney(bad));
  });

  it('formata em reais', () => {
    assert.match(formatMoney(123456), /R\$\s?1\.234,56/);
  });

  it('aplica pontos-base e divide sem perder centavos', () => {
    assert.equal(applyBps(1000, 990), 99);
    assert.equal(applyBps(3333, 50), 17);
    const parts = splitCents(1000, 3);
    assert.deepEqual(parts, [334, 333, 333]);
    assert.equal(
      parts.reduce((a, b) => a + b, 0),
      1000,
    );
    assert.equal(
      splitCents(-1000, 3).reduce((a, b) => a + b, 0),
      -1000,
    );
  });

  it('calcula o preço que cobre taxas e deixa a margem pedida', () => {
    // Custo R$ 10, taxa fixa R$ 1, 12% de comissão + 3% de cartão, margem 30%.
    const r = priceFor({
      costCents: 1000,
      fixedFeeCents: 100,
      percentFeesBps: [1200, 300],
      targetMarginBps: 3000,
    });
    assert.equal(r.priceCents, 2000); // 11 / 0,55 = 20
    assert.equal(r.feesCents, 100 + 240 + 60);
    assert.equal(r.profitCents, 600);
    assert.equal(r.marginBps, 3000);
    const back = marginAt(2000, 1000, { fixedFeeCents: 100, percentFeesBps: [1200, 300] });
    assert.equal(back.profitCents, 600);
  });

  it('recusa margem impossível', () => {
    assert.throws(() => priceFor({ costCents: 100, percentFeesBps: [6000], targetMarginBps: 4000 }));
  });
});

describe('tabela de taxas versionada', () => {
  const table: RateTable = {
    id: 'marketplaces-br',
    currency: 'BRL',
    entries: [
      {
        key: 'loja.classico',
        label: 'Loja (anúncio clássico)',
        versions: [
          {
            validFrom: '2025-01-01',
            percentBps: 1100,
            fixedCents: 0,
            sourceUrl: 'https://exemplo-oficial.test/taxas',
            capturedAt: '2025-01-02',
          },
          {
            validFrom: '2026-03-01',
            percentBps: 1200,
            fixedCents: 0,
            sourceUrl: 'https://exemplo-oficial.test/taxas',
            capturedAt: '2026-12-13',
          },
          {
            validFrom: '2026-03-01',
            percentBps: 1200,
            fixedCents: 625,
            maxPriceCents: 7899,
            sourceUrl: 'https://exemplo-oficial.test/taxas',
            capturedAt: '2026-12-13',
          },
        ],
      },
    ],
  };

  it('escolhe a versão vigente pela data e pela faixa de preço', () => {
    validateRateTable(table);
    assert.equal(rateAt(table, 'loja.classico', '2025-06-01')?.percentBps, 1100);
    assert.equal(rateAt(table, 'loja.classico', '2026-12-13', 10_000)?.fixedCents, 0);
    assert.equal(rateAt(table, 'loja.classico', '2026-12-13', 5_000)?.fixedCents, 625);
    assert.equal(rateAt(table, 'loja.classico', '2024-01-01'), null);
    assert.throws(() => rateAt(table, 'nao.existe', '2026-01-01'));
  });

  it('recusa taxa sem fonte https e versão repetida', () => {
    const bad = structuredClone(table);
    (bad.entries[0]?.versions[0] as { sourceUrl: string }).sourceUrl = 'sem fonte';
    assert.throws(() => validateRateTable(bad));
    const dup = structuredClone(table);
    dup.entries[0]?.versions.push(structuredClone(table.entries[0]?.versions[0] as RateVersion));
    assert.throws(() => validateRateTable(dup));
  });

  it('mede a idade da coleta', () => {
    assert.equal(rateAgeDays({ capturedAt: '2026-12-01' }, '2026-12-13'), 12);
  });
});

describe('backup cifrado', () => {
  const fast = { iterations: 2_000 };

  it('cifra e decifra com a senha certa', async () => {
    const env = await encryptBackup(
      'meu-app',
      { receitas: [{ id: 'a', custo: 1250 }] },
      'senha-forte-1',
      fast,
    );
    assert.equal(env.app, 'meu-app');
    assert.ok(!JSON.stringify(env).includes('custo'));
    assert.deepEqual(await decryptBackup(env, 'senha-forte-1', 'meu-app'), {
      receitas: [{ id: 'a', custo: 1250 }],
    });
  });

  it('recusa senha errada, arquivo alterado e backup de outro produto', async () => {
    const env = await encryptBackup('meu-app', { x: 1 }, 'senha-forte-1', fast);
    await assert.rejects(decryptBackup(env, 'senha-errada-1', 'meu-app'), /senha errada/);
    await assert.rejects(
      decryptBackup({ ...env, app: 'outro-app' }, 'senha-forte-1', 'outro-app'),
      /senha errada/,
    );
    await assert.rejects(decryptBackup(env, 'senha-forte-1', 'outro-app'), /outro produto/);
    await assert.rejects(encryptBackup('meu-app', {}, 'curta', fast), /mínimo/);
  });

  it('recusa parâmetros adulterados antes de derivar a chave (sem travar a aba)', async () => {
    const env = await encryptBackup('meu-app', { x: 1 }, 'senha-forte-1', fast);
    const started = Date.now();
    for (const bad of [
      { ...env, kdf: { ...env.kdf, iterations: 2 ** 31 - 1 } },
      { ...env, kdf: { ...env.kdf, iterations: 10 } },
      { ...env, kdf: { ...env.kdf, salt: 'AAAA' } },
      { ...env, kdf: { ...env.kdf, salt: 'não é base64!' } },
      { ...env, cipher: { ...env.cipher, iv: 'A'.repeat(200) } },
    ])
      await assert.rejects(decryptBackup(bad, 'senha-forte-1', 'meu-app'), /parâmetros de chave inválidos/);
    assert.ok(Date.now() - started < 2_000, 'recusa sem rodar o PBKDF2');
  });
});

interface Receita extends Doc {
  nome: string;
  custoCents: number;
}
const receitas: CollectionSpec<Receita> = {
  name: 'receitas',
  validate(raw) {
    const r = raw as Partial<Receita>;
    if (typeof r.id !== 'string' || typeof r.nome !== 'string' || !Number.isInteger(r.custoCents))
      throw new Error('receita inválida');
    return { id: r.id, nome: r.nome, custoCents: r.custoCents as number, updatedAt: r.updatedAt ?? '' };
  },
};

describe('armazenamento local', () => {
  const clock = () => new Date('2026-12-13T12:00:00Z');

  it('grava, lista, remove e exporta', async () => {
    const store = new LocalStore(new MemoryKV(), 'app', [], clock);
    await store.open();
    await store.put(receitas, { id: 'bolo', nome: 'Bolo', custoCents: 1500 });
    await store.put(receitas, { id: 'brigadeiro', nome: 'Brigadeiro', custoCents: 80 });
    assert.equal((await store.list(receitas)).length, 2);
    assert.equal((await store.get(receitas, 'bolo'))?.updatedAt, '2026-12-13T12:00:00.000Z');
    await store.remove('receitas', 'bolo');
    const snap = await store.snapshot();
    assert.equal(snap.collections.receitas?.length, 1);
    assert.equal(snap.schemaVersion, 1);
    await assert.rejects(store.put(receitas, { id: 'a b', nome: 'x', custoCents: 1 }), /id/);
  });

  it('migra dados antigos ao abrir e ao restaurar', async () => {
    const kv = new MemoryKV();
    const v1 = new LocalStore(kv, 'app', [], clock);
    await v1.open();
    await kv.set('app:receitas:bolo', { id: 'bolo', nome: 'Bolo', custo: 15, updatedAt: '' });
    const toV2 = (s: import('../src/index.ts').Snapshot) => ({
      ...s,
      collections: {
        receitas: (s.collections.receitas ?? []).map((d) => {
          const old = d as Doc & { nome: string; custo: number };
          return { id: old.id, nome: old.nome, custoCents: old.custo * 100, updatedAt: old.updatedAt };
        }),
      },
    });
    const v2 = new LocalStore(kv, 'app', [toV2], clock);
    await v2.open();
    assert.equal((await v2.get(receitas, 'bolo'))?.custoCents, 1500);

    const fresh = new LocalStore(new MemoryKV(), 'app', [toV2], clock);
    await fresh.open();
    const old = {
      app: 'app',
      schemaVersion: 1,
      exportedAt: '',
      collections: { receitas: [{ id: 'pao', nome: 'Pão', custo: 2, updatedAt: '' }] },
    };
    assert.deepEqual(await fresh.restore(old, [receitas as CollectionSpec<Doc>]), { restored: 1 });
    assert.equal((await fresh.get(receitas, 'pao'))?.custoCents, 200);
  });

  it('restauração inválida não apaga nada', async () => {
    const store = new LocalStore(new MemoryKV(), 'app', [], clock);
    await store.open();
    await store.put(receitas, { id: 'bolo', nome: 'Bolo', custoCents: 1500 });
    const bad = {
      app: 'app',
      schemaVersion: 1,
      exportedAt: '',
      collections: { receitas: [{ id: 'x', nome: 'X' }] },
    };
    await assert.rejects(store.restore(bad as never, [receitas as CollectionSpec<Doc>]));
    await assert.rejects(store.restore({ ...bad, app: 'outro' } as never, [receitas as CollectionSpec<Doc>]));
    assert.equal((await store.list(receitas)).length, 1);
  });

  it('restauração é uma operação só: falha no meio não deixa dados pela metade (A6)', async () => {
    class FalhaNaTroca extends MemoryKV {
      parciais = 0;
      falhar = false;
      override async set(key: string, value: unknown) {
        if (this.falhar) this.parciais++;
        return super.set(key, value);
      }
      override async delete(key: string) {
        if (this.falhar) this.parciais++;
        return super.delete(key);
      }
      override async replacePrefix(
        prefix: string,
        keep: (k: string) => boolean,
        entries: [string, unknown][],
      ) {
        if (this.falhar) throw new Error('aba fechada no meio da gravação');
        return super.replacePrefix(prefix, keep, entries);
      }
    }
    const kv = new FalhaNaTroca();
    const store = new LocalStore(kv, 'app', [], clock);
    await store.open();
    await store.put(receitas, { id: 'bolo', nome: 'Bolo', custoCents: 1500 });
    const backup = await store.snapshot();
    await store.put(receitas, { id: 'pao', nome: 'Pão', custoCents: 200 });
    kv.falhar = true;
    await assert.rejects(store.restore(backup, [receitas as CollectionSpec<Doc>]), /aba fechada/);
    assert.equal(kv.parciais, 0, 'nenhuma gravação ou exclusão avulsa durante a restauração');
    kv.falhar = false;
    assert.deepEqual((await store.list(receitas)).map((r) => r.id).sort(), ['bolo', 'pao']);
  });

  it('troca em memória é tudo ou nada e preserva as chaves indicadas', async () => {
    const kv = new MemoryKV();
    await kv.set('app:__meta', { schemaVersion: 1 });
    await kv.set('app:receitas:bolo', { id: 'bolo' });
    await kv.set('outro:receitas:x', { id: 'x' });
    await assert.rejects(kv.replacePrefix('app:', () => false, [['app:receitas:ruim', { n: 1n }]]));
    assert.deepEqual(await kv.keys('app:'), ['app:__meta', 'app:receitas:bolo']);
    await kv.replacePrefix('app:', (k) => k.endsWith(':__meta'), [['app:receitas:pao', { id: 'pao' }]]);
    assert.deepEqual(await kv.keys('app:'), ['app:__meta', 'app:receitas:pao']);
    assert.deepEqual(await kv.keys('outro:'), ['outro:receitas:x']);
  });

  it('recusa dados de versão mais nova', async () => {
    const kv = new MemoryKV();
    await kv.set('app:__meta', { schemaVersion: 3 });
    await assert.rejects(new LocalStore(kv, 'app').open(), /mais nova/);
  });
});

describe('licença assinada', () => {
  const claims = {
    v: 1 as const,
    lic: 'lic_0001abcd',
    product: 'meu-app',
    plan: 'vitalicio',
    buyerRef: 'a'.repeat(64),
    iat: 1_765_000_000,
    exp: null,
  };

  it('assina e confere offline', async () => {
    const keys = await generateLicenseKeys();
    const token = await signLicense(claims, keys.privateKey);
    const ok = await verifyLicense(token, keys.publicKey, { product: 'meu-app' });
    assert.equal(ok.valid, true);
  });

  it('recusa adulteração, outro produto, expirada e revogada', async () => {
    const keys = await generateLicenseKeys();
    const other = await generateLicenseKeys();
    const token = await signLicense(claims, keys.privateKey);
    const [body, sig] = token.split('.');
    const forged = `${Buffer.from(JSON.stringify({ ...claims, plan: 'pro' })).toString('base64url')}.${sig}`;
    assert.equal((await verifyLicense(forged, keys.publicKey, { product: 'meu-app' })).valid, false);
    assert.deepEqual(await verifyLicense(`${body}.${sig}`, other.publicKey, { product: 'meu-app' }), {
      valid: false,
      reason: 'assinatura',
    });
    const r1 = await verifyLicense(token, keys.publicKey, { product: 'outro-app' });
    assert.equal(r1.valid === false && r1.reason, 'produto');
    const expiring = await signLicense({ ...claims, exp: claims.iat + 60 }, keys.privateKey);
    const r2 = await verifyLicense(expiring, keys.publicKey, {
      product: 'meu-app',
      now: new Date((claims.iat + 61) * 1000),
    });
    assert.equal(r2.valid === false && r2.reason, 'expirada');
    const r3 = await verifyLicense(token, keys.publicKey, {
      product: 'meu-app',
      revoked: new Set([claims.lic]),
    });
    assert.equal(r3.valid === false && r3.reason, 'revogada');
    const r4 = await verifyLicense('lixo', keys.publicKey, { product: 'meu-app' });
    assert.equal(r4.valid === false && r4.reason, 'formato');
    // Assinatura de 64 bytes: o último caractere tem 4 bits de preenchimento. Variante com os mesmos
    // bytes (achada no teste no navegador) também é recusada: só o texto canônico vale.
    const last = (sig as string).at(-1) as string;
    const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const twin = ALPHA[(ALPHA.indexOf(last) & ~0b1111) | ((ALPHA.indexOf(last) + 1) & 0b1111)] as string;
    const variant = `${body}.${(sig as string).slice(0, -1)}${twin}`;
    assert.notEqual(variant, token);
    const r5 = await verifyLicense(variant, keys.publicKey, { product: 'meu-app' });
    assert.equal(r5.valid, false);
  });

  it('não assina licença com e-mail em vez de hash', async () => {
    const keys = await generateLicenseKeys();
    await assert.rejects(signLicense({ ...claims, buyerRef: 'cliente@exemplo.com' }, keys.privateKey));
  });
});

describe('pdf', () => {
  it('gera PDF válido com acentos e tabela, quebrando página', () => {
    const rows = Array.from({ length: 80 }, (_, i) => [`Item ${i} com ação`, 'R$ 1,00']);
    const doc = simpleReport({
      title: 'Ficha técnica: pão de mel',
      paragraphs: ['Custo calculado no aparelho, sem servidor.'],
      columns: [
        { header: 'Ingrediente', width: 300 },
        { header: 'Custo', width: 100, align: 'right' },
      ],
      rows,
      footer: 'Gerado localmente',
      createdAt: new Date('2026-12-13T00:00:00Z'),
    });
    assert.ok(doc.pages.length >= 2);
    const bytes = doc.toBytes();
    const text = Buffer.from(bytes).toString('latin1');
    assert.ok(text.startsWith('%PDF-1.4'));
    assert.ok(text.trimEnd().endsWith('%%EOF'));
    assert.ok(text.includes('Ficha t\xe9cnica: p\xe3o de mel'));
    // Offsets da xref apontam para o início de cada objeto.
    const xrefAt = Number(text.match(/startxref\n(\d+)/)?.[1]);
    const entries = text.slice(xrefAt).split('\n').slice(3);
    const first = Number(entries[0]?.slice(0, 10));
    assert.ok(text.slice(first).startsWith('1 0 obj'));
    const second = Number(entries[1]?.slice(0, 10));
    assert.ok(text.slice(second).startsWith('2 0 obj'));
  });

  it('escapa parênteses e troca caracteres fora do WinAnsi', () => {
    const doc = simpleReport({ title: 'Teste (a) \\ 😀' });
    const text = Buffer.from(doc.toBytes()).toString('latin1');
    assert.ok(text.includes('Teste \\(a\\) \\\\ ?'));
  });
});

describe('i18n', () => {
  const dictionaries = {
    'pt-BR': { hello: 'Olá, {nome}', items: { one: '{count} receita', other: '{count} receitas' } },
    es: { hello: 'Hola, {nome}' },
  };

  it('traduz, pluraliza e cai no idioma base', () => {
    const i = new I18n({ base: 'pt-BR', dictionaries });
    assert.equal(i.t('hello', { nome: 'Ana' }), 'Olá, Ana');
    assert.equal(i.t('items', { count: 1 }), '1 receita');
    assert.equal(i.t('items', { count: 3 }), '3 receitas');
    assert.equal(i.use(['es-MX', 'pt-BR']), 'es');
    assert.equal(i.t('hello', { nome: 'Ana' }), 'Hola, Ana');
    assert.equal(i.t('items', { count: 2 }), '2 receitas');
    assert.ok(i.missing.has('es:items'));
    assert.deepEqual(missingTranslations(dictionaries, 'pt-BR'), ['es:items']);
    assert.equal(i.use(['fr']), 'pt-BR');
  });
});

describe('pwa', () => {
  const cfg = {
    id: 'meu-app',
    name: 'Meu App',
    shortName: 'Meu App',
    description: 'x',
    lang: 'pt-BR',
    themeColor: '#112233',
    backgroundColor: '#ffffff',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };

  it('gera manifesto instalável e service worker versionado', () => {
    const m = buildManifest(cfg);
    assert.equal(m.display, 'standalone');
    const sw = buildServiceWorker('meu-app', 'v1', ['./', './app.js']);
    assert.ok(sw.includes('"meu-app-v1"'));
    assert.ok(sw.includes('"./app.js"'));
  });

  it('service worker: cache primeiro para o app, rede primeiro para pedido sem cache, cache se offline', async () => {
    const sw = buildServiceWorker('meu-app', 'v1', ['./', './app.js', './revoked.json']);
    const handlers: Record<string, (e: unknown) => void> = {};
    let online = true;
    const cached = new Map([
      ['https://app.test/app.js', 'app em cache'],
      ['https://app.test/revoked.json', '["antigo"]'],
    ]);
    const net = new Map([
      ['https://app.test/app.js', 'app da rede'],
      ['https://app.test/revoked.json', '["novo"]'],
    ]);
    const ctx = {
      self: {
        location: { origin: 'https://app.test' },
        addEventListener: (t: string, f: (e: unknown) => void) => {
          handlers[t] = f;
        },
      },
      caches: { match: async (r: { url: string }) => cached.get(r.url) },
      fetch: async (r: { url: string }) => {
        if (!online) throw new Error('offline');
        return net.get(r.url);
      },
      Response: { error: () => 'erro' },
      URL,
    };
    new Function(...Object.keys(ctx), sw)(...Object.values(ctx));
    const ask = async (url: string, cache = 'default') => {
      let out: Promise<unknown> | undefined;
      handlers.fetch?.({
        request: { url, method: 'GET', mode: 'cors', cache },
        respondWith: (p: Promise<unknown>) => (out = p),
      });
      return out;
    };
    assert.equal(await ask('https://app.test/app.js'), 'app em cache');
    assert.equal(await ask('https://app.test/revoked.json', 'no-store'), '["novo"]');
    online = false;
    assert.equal(await ask('https://app.test/revoked.json', 'no-store'), '["antigo"]');
    assert.equal(await ask('https://outro.test/x.js'), undefined, 'outra origem passa direto');
  });

  it('recusa manifesto sem ícones obrigatórios e caminhos fora do escopo', () => {
    assert.throws(() => buildManifest({ ...cfg, icons: [] }));
    assert.throws(() => buildServiceWorker('meu-app', 'v1', ['../segredo']));
    assert.throws(() => buildServiceWorker('meu-app', 'v1', ['https://outro.site/x.js']));
  });
});
