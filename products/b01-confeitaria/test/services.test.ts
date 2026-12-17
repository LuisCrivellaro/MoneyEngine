import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import {
  generateLicenseKeys,
  type LicenseClaims,
  signLicense,
} from '../../../packages/factory/src/license.ts';
import { LocalStore, MemoryKV } from '../../../packages/factory/src/store.ts';
import { APP_ID } from '../src/domain/model.ts';
import { AppService } from '../src/services.ts';

const NOW = new Date('2026-12-13T12:00:00Z');
const REF = 'a'.repeat(64);
let keys: { publicKey: string; privateKey: string };

const claims = (o: Partial<LicenseClaims> = {}): LicenseClaims => ({
  v: 1,
  lic: 'lic_teste_0001',
  product: APP_ID,
  plan: 'vitalicia',
  buyerRef: REF,
  iat: Math.floor(NOW.getTime() / 1000) - 60,
  exp: null,
  ...o,
});

async function fresh(kv = new MemoryKV()) {
  const app = new AppService(new LocalStore(kv, APP_ID, [], () => NOW), keys.publicKey, () => NOW);
  await app.init();
  return app;
}

async function seed(app: AppService) {
  const farinha = await app.saveIngredient({
    name: 'Farinha',
    unit: 'kg',
    packageQty: 1,
    packagePriceCents: 600,
  });
  const r = await app.saveRecipe({
    name: 'Bolo de cenoura',
    items: [{ ingredientId: farinha.id, qty: 300, unit: 'g' }],
    yieldPortions: 12,
    portionLabel: 'fatia',
    prepMinutes: 30,
  });
  return { farinha, r };
}

before(async () => {
  keys = await generateLicenseKeys();
});

describe('AppService', () => {
  it('cria configurações e canais na primeira abertura, uma vez só', async () => {
    const kv = new MemoryKV();
    const a = await fresh(kv);
    const d = await a.load();
    assert.equal(d.channels.length, 6);
    await a.saveSettings({ businessName: 'Doces da Ana' });
    const b = await fresh(kv);
    assert.equal((await b.load()).settings.businessName, 'Doces da Ana');
    assert.equal((await b.load()).channels.length, 6);
  });

  it('modo demonstração limita a 3 receitas; licença válida libera', async () => {
    const a = await fresh();
    for (let i = 0; i < 3; i++) await a.saveRecipe({ name: `R${i}`, items: [], yieldPortions: 1 });
    await assert.rejects(a.saveRecipe({ name: 'R4', items: [], yieldPortions: 1 }), /modo demonstração/);
    const token = await signLicense(claims(), keys.privateKey);
    assert.deepEqual(await a.activate(`  ${token}\n`), { ok: true });
    assert.equal((await a.licenseState()).licensed, true);
    await a.saveRecipe({ name: 'R4', items: [], yieldPortions: 1 });
    assert.equal((await a.load()).recipes.length, 4);
  });

  it('recusa licença de outro produto, adulterada, expirada e revogada, com mensagem clara', async () => {
    const a = await fresh();
    const other = await signLicense(claims({ product: 'outro-produto' }), keys.privateKey);
    assert.match(((await a.activate(other)) as { message: string }).message, /não é válido para o Calda/);
    const good = await signLicense(claims(), keys.privateKey);
    const tampered = `${good.slice(0, -3)}AAA`;
    assert.equal((await a.activate(tampered)).ok, false);
    const strange = await generateLicenseKeys();
    const foreign = await signLicense(claims(), strange.privateKey);
    assert.match(((await a.activate(foreign)) as { message: string }).message, /não é válido para o Calda/);
    const expired = await signLicense(claims({ iat: 1, exp: 2 }), keys.privateKey);
    assert.match(((await a.activate(expired)) as { message: string }).message, /expirou/);
    assert.equal((await a.activate('lixo')).ok, false);
    assert.equal((await a.activate('')).ok, false);
    // revogação chega depois da ativação
    assert.equal((await a.activate(good)).ok, true);
    const st = await a.updateRevocations(['lic_teste_0001', 'invalido com espaço']);
    assert.equal((await a.activate(good)).ok, false);
    assert.deepEqual(st, { licensed: false, reason: 'revogada' });
    // uma cópia velha da lista (cache, rede instável) não desfaz o cancelamento
    assert.deepEqual(await a.updateRevocations([]), { licensed: false, reason: 'revogada' });
  });

  it('apagar tudo exige a palavra APAGAR e recria o padrão', async () => {
    const a = await fresh();
    await seed(a);
    await assert.rejects(a.deleteEverything('apagar'), /APAGAR/);
    await a.deleteEverything('APAGAR');
    const d = await a.load();
    assert.equal(d.recipes.length, 0);
    assert.equal(d.channels.length, 6);
  });

  it('não apaga insumo usado em receita', async () => {
    const a = await fresh();
    const { farinha, r } = await seed(a);
    await assert.rejects(a.deleteIngredient(farinha.id), /Bolo de cenoura/);
    await a.deleteRecipe(r.id);
    await a.deleteIngredient(farinha.id);
    assert.equal((await a.load()).ingredients.length, 0);
  });

  it('backup cifrado restaura tudo em outro aparelho; senha errada e arquivo estranho são recusados', async () => {
    const a = await fresh();
    await seed(a);
    await a.saveSettings({ businessName: 'Doces da Ana' });
    await assert.rejects(a.exportBackup('curta'), /10 caracteres/);
    const { fileName, json } = await a.exportBackup('senha-forte-12', { iterations: 2_000 });
    assert.match(fileName, /^calda-backup-2026-12-13\.calda$/);
    assert.doesNotMatch(json, /Farinha|Doces da Ana/);
    assert.ok((await a.load()).settings.lastBackupAt);

    const b = await fresh();
    await assert.rejects(b.importBackup(json, 'senha-errada'), /senha não abriu/);
    const opened = await b.openBackup(json, 'senha-forte-12');
    assert.equal(opened.summary.recipes, 1);
    assert.equal(opened.summary.ingredients, 1);
    await assert.rejects(b.importBackup('{"nada":1}', 'x'), /não é um backup do Calda/);
    await assert.rejects(b.importBackup('não é json', 'x'), /não é um backup do Calda/);
    assert.equal((await b.load()).recipes.length, 0, 'tentativa errada não mexe nos dados');
    const { restored } = await b.importBackup(json, 'senha-forte-12');
    assert.ok(restored >= 9);
    const d = await b.load();
    assert.equal(d.settings.businessName, 'Doces da Ana');
    assert.equal(d.recipes[0]?.name, 'Bolo de cenoura');
  });

  it('gera PDF de orçamento com preço do canal e marca de demonstração sem licença', async () => {
    const a = await fresh();
    const { r } = await seed(a);
    await assert.rejects(a.menuPdf({ recipeIds: [], channelId: 'balcao' }), /pelo menos uma/);
    await assert.rejects(
      a.quotePdf({ items: [{ recipeId: r.id, quantity: 0 }], channelId: 'balcao', validDays: 7 }),
      /Quantidade/,
    );
    const pdf = await a.quotePdf({
      items: [{ recipeId: r.id, quantity: 3 }],
      channelId: 'balcao',
      validDays: 7,
      customer: 'Maria',
    });
    const text = new TextDecoder('latin1').decode(pdf);
    assert.match(text, /^%PDF-1\.4/);
    assert.match(text, /Bolo de cenoura/);
    assert.match(text, /DEMONSTRA/);
    assert.match(text, /Cliente: Maria/);
    assert.match(text, /Total/);
    await a.activate(await signLicense(claims(), keys.privateKey));
    const paid = new TextDecoder('latin1').decode(
      await a.menuPdf({ recipeIds: [r.id], channelId: 'balcao' }),
    );
    assert.doesNotMatch(paid, /DEMONSTRA/);
  });

  it('orçamento soma a taxa fixa do canal uma vez por pedido, não por unidade', async () => {
    const a = await fresh();
    const { r } = await seed(a);
    const d = await a.load();
    const balcao = d.channels.find((c) => c.id === 'balcao');
    assert.ok(balcao);
    await a.saveChannel({ ...balcao, fixedCents: 200 });
    const text = new TextDecoder('latin1').decode(
      await a.quotePdf({ items: [{ recipeId: r.id, quantity: 50 }], channelId: 'balcao', validDays: 7 }),
    );
    const matches = text.match(/Taxa por pedido/g) ?? [];
    assert.equal(matches.length, 1);
  });
});

/**
 * Troca de celular (Etapa 12.2). Documenta o comportamento técnico atual para o suporte e para a
 * decisão do titular sobre limite de aparelhos. Não define política: só prova o que o código faz.
 */
describe('troca de aparelho', () => {
  it('backup do aparelho antigo leva dados, licença e lista de revogação ao aparelho novo', async () => {
    const antigo = await fresh();
    await seed(antigo);
    const token = await signLicense(claims(), keys.privateKey);
    assert.deepEqual(await antigo.activate(token, new Set(['lic_cancelada_01'])), { ok: true });
    const { json } = await antigo.exportBackup('senha-forte-12', { iterations: 2_000 });

    const novo = await fresh();
    assert.equal((await novo.licenseState()).licensed, false, 'aparelho novo começa em demonstração');
    await novo.importBackup(json, 'senha-forte-12');
    const st = await novo.licenseState();
    assert.equal(st.licensed, true, 'a licença viaja dentro do backup (decisão A08)');
    assert.equal((await novo.load()).recipes[0]?.name, 'Bolo de cenoura');
    // A revogação já conhecida também viaja: o código cancelado continua recusado no aparelho novo.
    const cancelado = await signLicense(claims({ lic: 'lic_cancelada_01' }), keys.privateKey);
    assert.match(((await novo.activate(cancelado)) as { message: string }).message, /cancelad/i);
  });

  it('sem backup, o aparelho novo fica em demonstração e reativa com o mesmo código', async () => {
    const novo = await fresh();
    assert.equal((await novo.licenseState()).licensed, false);
    assert.equal((await novo.load()).recipes.length, 0, 'sem backup não há dado para recuperar');
    const token = await signLicense(claims(), keys.privateKey);
    assert.deepEqual(await novo.activate(token), { ok: true });
    assert.equal((await novo.licenseState()).licensed, true);
  });

  it('não há limite técnico de aparelhos: o mesmo código ativa em vários aparelhos sem servidor', async () => {
    const token = await signLicense(claims(), keys.privateKey);
    for (let i = 0; i < 5; i++) {
      const aparelho = await fresh();
      assert.deepEqual(await aparelho.activate(token), { ok: true }, `aparelho ${i + 1}`);
    }
    // Limite de aparelhos hoje é só política (termos). Exigiria ativação online com registro.
  });

  it('código revogado: recusado com a lista online; aceito offline até o app abrir com internet', async () => {
    const token = await signLicense(claims({ lic: 'lic_revogada_01' }), keys.privateKey);
    const online = await fresh();
    const r = await online.activate(token, new Set(['lic_revogada_01']));
    assert.equal(r.ok, false, 'com internet a ativação baixa a lista e recusa');

    const offline = await fresh();
    assert.deepEqual(await offline.activate(token), { ok: true }, 'sem internet não há como saber');
    const depois = await offline.updateRevocations(['lic_revogada_01']);
    assert.equal(depois.licensed, false, 'na primeira abertura com internet volta à demonstração');
    assert.equal((await offline.load()).settings !== undefined, true, 'os dados continuam no aparelho');
  });

  it('lista de revogação velha nunca desfaz um cancelamento já conhecido', async () => {
    const token = await signLicense(claims({ lic: 'lic_revogada_02' }), keys.privateKey);
    const a = await fresh();
    await a.activate(token);
    await a.updateRevocations(['lic_revogada_02']);
    const st = await a.updateRevocations([]);
    assert.equal(st.licensed, false);
  });
});

describe('restauração e licença (achado da rodada 12.2)', () => {
  it('backup antigo não desfaz um cancelamento já conhecido pelo aparelho', async () => {
    const token = await signLicense(claims({ lic: 'lic_revogada_03' }), keys.privateKey);
    const a = await fresh();
    await a.activate(token);
    const { json } = await a.exportBackup('senha-forte-12', { iterations: 2_000 }); // antes do cancelamento
    assert.equal((await a.updateRevocations(['lic_revogada_03'])).licensed, false);
    await a.importBackup(json, 'senha-forte-12');
    assert.equal((await a.licenseState()).licensed, false, 'continua cancelada depois de restaurar');
  });

  it('backup feito em demonstração não apaga a licença ativa do aparelho', async () => {
    const demo = await fresh();
    await seed(demo);
    const { json } = await demo.exportBackup('senha-forte-12', { iterations: 2_000 });
    const a = await fresh();
    await a.activate(await signLicense(claims(), keys.privateKey));
    await a.importBackup(json, 'senha-forte-12');
    assert.equal((await a.licenseState()).licensed, true);
    assert.equal((await a.load()).recipes[0]?.name, 'Bolo de cenoura');
  });

  it('backup com a licença antiga cancelada não troca a licença nova do aparelho (achado A3)', async () => {
    const a = await fresh();
    await a.activate(await signLicense(claims({ lic: 'lic_antiga_04' }), keys.privateKey));
    const { json } = await a.exportBackup('senha-forte-12', { iterations: 2_000 });
    await a.updateRevocations(['lic_antiga_04']);
    assert.deepEqual(await a.activate(await signLicense(claims({ lic: 'lic_nova_05' }), keys.privateKey)), {
      ok: true,
    });
    await a.importBackup(json, 'senha-forte-12');
    const st = await a.licenseState();
    assert.equal(st.licensed, true, 'continua com a licença nova');
    assert.equal(st.licId, 'lic_nova_05');
  });

  it('licença malformada no backup vira erro claro e não apaga nada (achado A7)', async () => {
    const a = await fresh();
    await seed(a);
    const bad = { collections: { license: { id: 'main' } } } as unknown as Parameters<
      typeof a.restoreSnapshot
    >[0];
    await assert.rejects(a.restoreSnapshot(bad), /formato desconhecido/);
    assert.equal((await a.load()).recipes[0]?.name, 'Bolo de cenoura');
  });

  it('senha errada não mexe nos dados que já estão no aparelho', async () => {
    const a = await fresh();
    await seed(a);
    const { json } = await a.exportBackup('senha-forte-12', { iterations: 2_000 });
    const b = await fresh();
    await b.saveRecipe({ name: 'Receita local', items: [], yieldPortions: 1 });
    await assert.rejects(b.importBackup(json, 'senha-errada'), /senha não abriu/);
    assert.deepEqual(
      (await b.load()).recipes.map((r) => r.name),
      ['Receita local'],
    );
  });
});
