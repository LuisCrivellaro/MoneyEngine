import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LocalStore, MemoryKV } from '../../../packages/factory/src/store.ts';
import { backupDue, channelPrices, defaultChannels, ingredientCost, recipeCost } from '../src/domain/calc.ts';
import {
  APP_ID,
  type Channel,
  channels,
  defaultSettings,
  type FixedCost,
  type Ingredient,
  ingredients,
  type Recipe,
  recipes,
  settings,
} from '../src/domain/model.ts';
import { compatibleUnits, parseQty } from '../src/domain/units.ts';

const T = '2026-12-13T12:00:00.000Z';
const ing = (o: Partial<Ingredient>): Ingredient =>
  ingredients.validate({
    id: 'x',
    name: 'x',
    unit: 'g',
    packageQty: 1,
    packagePriceCents: 100,
    updatedAt: T,
    ...o,
  });

describe('unidades', () => {
  it('aceita vírgula e até 3 casas, recusa milhar ambíguo', () => {
    assert.equal(parseQty('0,25', 'q'), 0.25);
    assert.equal(parseQty('1.5', 'q'), 1.5);
    assert.throws(() => parseQty('1.000,5', 'q'), /3 casas/);
    assert.throws(() => parseQty('0', 'q'), /maior que zero/);
    assert.throws(() => parseQty('-2', 'q'));
    assert.throws(() => parseQty(0.0001, 'q'), /3 casas/);
  });
  it('só converte dentro da mesma grandeza', () => {
    assert.deepEqual(compatibleUnits('kg'), ['kg', 'g']);
    assert.deepEqual(compatibleUnits('ml'), ['l', 'ml']);
    assert.deepEqual(compatibleUnits('un'), ['un', 'duzia']);
  });
});

describe('custo de insumo e receita', () => {
  const farinha = ing({ id: 'farinha', name: 'Farinha', unit: 'kg', packageQty: 5, packagePriceCents: 2500 });
  const leite = ing({ id: 'leite', name: 'Leite', unit: 'l', packageQty: 1, packagePriceCents: 600 });
  const ovo = ing({ id: 'ovo', name: 'Ovo', unit: 'un', packageQty: 30, packagePriceCents: 2400 });

  it('converte kg em g, L em ml e dúzia em unidade pela proporção da embalagem', () => {
    assert.equal(
      ingredientCost(ing({ unit: 'duzia', packageQty: 1, packagePriceCents: 1200 }), 6, 'un'),
      600,
    );
    assert.equal(ingredientCost(farinha, 500, 'g'), 250); // 5 kg por R$ 25 -> 500 g = R$ 2,50
    assert.equal(ingredientCost(leite, 250, 'ml'), 150);
    assert.equal(ingredientCost(ovo, 3, 'un'), 240);
    assert.throws(() => ingredientCost(farinha, 1, 'ml'));
  });

  it('soma insumos, mão de obra, rateio do fixo e outros custos, e divide pelas porções depois da perda', () => {
    const r: Recipe = recipes.validate({
      id: 'bolo',
      name: 'Bolo',
      items: [
        { ingredientId: 'farinha', qty: 500, unit: 'g' },
        { ingredientId: 'leite', qty: 250, unit: 'ml' },
        { ingredientId: 'ovo', qty: 3, unit: 'un' },
      ],
      yieldPortions: 10,
      lossBps: 1_000,
      prepMinutes: 60,
      packagingCents: 40,
    });
    const fixed: FixedCost[] = [fixedCosts('gas', 9_600), fixedCosts('luz', 6_400)];
    const c = recipeCost(r, [farinha, leite, ovo], fixed, { hourRateCents: 2_000, workHoursPerMonth: 160 });
    // insumos 250 + 150 + 240 = 640; mão de obra 60 min x R$ 20/h = 2000; fixo 16000/(160*60)*60 = 100
    assert.equal(c.ingredientsCents, 640);
    assert.equal(c.laborCents, 2_000);
    assert.equal(c.fixedShareCents, 100);
    assert.equal(c.totalCents, 2_740);
    assert.equal(c.effectivePortions, 9);
    // por porção, cada parte para cima: 640/9 = 71,1 -> 72; 2000/9 = 222,2 -> 223; 100/9 = 11,1 -> 12; + 40
    assert.deepEqual(c.perPortion, {
      ingredientsCents: 72,
      laborCents: 223,
      fixedShareCents: 12,
      packagingCents: 40,
    });
    assert.equal(c.perPortionCents, 347);
    assert.equal(c.ok, true);
  });

  it('a conta por porção fecha: o total é a soma das partes mostradas e nunca fica abaixo do custo exato', () => {
    // Caso real do teste no navegador (brigadeiro): partes 0,33 + 0,84 + 0,13 mostravam total 1,29.
    const choc = ing({ id: 'choc', unit: 'g', packageQty: 200, packagePriceCents: 890 });
    const leite = ing({ id: 'lc', unit: 'g', packageQty: 395, packagePriceCents: 749 });
    const fixed: FixedCost[] = [fixedCosts('fixo', 60_000)];
    for (const [yieldPortions, lossBps, prepMinutes] of [
      [30, 0, 60],
      [7, 1_000, 45],
      [13, 333, 17],
      [1, 0, 1],
    ] as const) {
      const r = recipes.validate({
        id: 'b',
        name: 'B',
        items: [
          { ingredientId: 'choc', qty: 50, unit: 'g' },
          { ingredientId: 'lc', qty: 395, unit: 'g' },
        ],
        yieldPortions,
        lossBps,
        prepMinutes,
        packagingCents: 15,
      });
      const c = recipeCost(r, [choc, leite], fixed, { hourRateCents: 2_500, workHoursPerMonth: 160 });
      const p = c.perPortion;
      assert.equal(
        c.perPortionCents,
        p.ingredientsCents + p.laborCents + p.fixedShareCents + p.packagingCents,
      );
      const exact =
        (890 * 50) / 200 / c.effectivePortions +
        749 / c.effectivePortions +
        (prepMinutes * 2_500) / 60 / c.effectivePortions +
        (prepMinutes * 60_000) / (160 * 60) / c.effectivePortions +
        15;
      assert.ok(c.perPortionCents >= exact - 1e-6, `${c.perPortionCents} < ${exact}`);
      assert.ok(c.perPortionCents - exact < 4, 'arredonda no máximo 1 centavo por parte');
    }
  });

  it('aponta insumo apagado e receita vazia sem quebrar', () => {
    const r = recipes.validate({
      id: 'r',
      name: 'R',
      items: [{ ingredientId: 'sumiu', qty: 1, unit: 'g' }],
      yieldPortions: 1,
    });
    const c = recipeCost(r, [], [], { hourRateCents: 0, workHoursPerMonth: 160 });
    assert.equal(c.ok, false);
    assert.match(c.problems[0] ?? '', /apagado/);
    const vazia = recipeCost(recipes.validate({ id: 'v', name: 'V', items: [], yieldPortions: 1 }), [], [], {
      hourRateCents: 0,
      workHoursPerMonth: 160,
    });
    assert.equal(vazia.ok, false);
  });
});

function fixedCosts(id: string, monthlyCents: number): FixedCost {
  return { id, name: id, monthlyCents, updatedAt: T };
}

describe('preço por canal', () => {
  const today = '2026-12-13';
  const chans = defaultChannels(today).map((c) => channels.validate({ ...c, active: true })) as Channel[];

  it('divide pela soma de taxas, imposto e margem (não soma a taxa)', () => {
    const prices = channelPrices(6_000, chans, { marginBps: 0, taxBps: 0 }, today);
    const entrega = prices.find((p) => p.channelId === 'ifood-entrega');
    // 60 / (1 - 0,262) = 81,30 -> o erro comum (somar 26,2%) daria 75,72
    assert.equal(entrega?.priceCents, 8_131);
    assert.ok((entrega?.profitCents ?? -1) >= 0);
    const balcao = prices.find((p) => p.channelId === 'balcao');
    assert.equal(balcao?.priceCents, 6_000);
  });

  it('com margem e imposto, a margem conferida bate com a pedida', () => {
    const [p] = channelPrices(1_000, [chans[0] as Channel], { marginBps: 2_000, taxBps: 600 }, today);
    assert.equal(p?.ok, true);
    assert.equal(p?.taxCents, Math.round(((p?.priceCents ?? 0) * 600) / 10_000));
    assert.ok(Math.abs((p?.marginBps ?? 0) - 2_000) <= 5);
  });

  it('recusa combinação impossível e marca taxa velha', () => {
    const [p] = channelPrices(1_000, [chans[5] as Channel], { marginBps: 7_000, taxBps: 500 }, today);
    assert.equal(p?.ok, false);
    const [old] = channelPrices(
      1_000,
      [{ ...(chans[4] as Channel), checkedAt: '2026-01-01' }],
      { marginBps: 0, taxBps: 0 },
      today,
    );
    assert.equal(old?.stale, true);
  });

  it('canais do iFood vêm desligados, com fonte, aviso de não afiliação e nome neutro', () => {
    const def = defaultChannels(today);
    for (const c of def.filter((x) => x.id.startsWith('ifood'))) {
      assert.equal(c.active, false);
      assert.match(c.source, /^https:\/\//);
      assert.match(c.note, /não afiliado/);
      assert.match(c.name, /^Marketplace de delivery \(ex\.: iFood\)/);
    }
  });

  it('exemplo do comercial: 60 / 0,77 = R$ 77,93 (arredondado para cima)', () => {
    // 23% de taxa e nenhuma margem: o preço cobre custo e taxa, nada mais.
    const ch = { ...(chans[0] as Channel), percentBps: 2_300 };
    const [p] = channelPrices(6_000, [ch], { marginBps: 0, taxBps: 0 }, today);
    assert.equal(p?.priceCents, 7_793); // 77,922... arredondado para cima: nunca abaixo do custo
    assert.ok(Math.abs((p?.priceCents ?? 0) - 7_792) <= 1);
  });

  it('taxa fixa é por pedido: entra uma vez, não em cada porção', () => {
    const ch = { ...(chans[0] as Channel), percentBps: 1_000, fixedCents: 100 };
    const [p] = channelPrices(1_000, [ch], { marginBps: 2_000, taxBps: 0 }, today);
    // porção: 10 / (1 − 30%) = 14,29; taxa fixa por pedido: 1 / 0,7 = 1,43
    assert.equal(p?.priceCents, 1_429);
    assert.equal(p?.orderFeeCents, 143);
    // pedido de 50 unidades: 50 × 14,29 + 1,43 cobre 50 × custo + taxa fixa + 10% + margem
    const total = 50 * (p?.priceCents ?? 0) + (p?.orderFeeCents ?? 0);
    const left = total - 50 * 1_000 - 100 - Math.round(total * 0.1);
    assert.ok(left >= Math.floor(total * 0.2), `sobra ${left} de ${total}`);
    assert.ok(total < 50 * 1_429 + 50 * 143, 'antes a taxa fixa era cobrada 50 vezes');
    const [semFixa] = channelPrices(1_000, [chans[0] as Channel], { marginBps: 0, taxBps: 0 }, today);
    assert.equal(semFixa?.orderFeeCents, 0);
  });
});

describe('validação e armazenamento', () => {
  it('recusa entradas fora da faixa com mensagem em português', () => {
    assert.throws(() => ing({ name: '' }), /obrigatório/);
    assert.throws(() => ing({ packagePriceCents: -1 }), /mínimo 0/);
    assert.throws(() => recipes.validate({ id: 'r', name: 'R', items: [], yieldPortions: 0 }), /Rendimento/);
    assert.throws(
      () => recipes.validate({ id: 'r', name: 'R', items: [], yieldPortions: 1, lossBps: 9_500 }),
      /Perda/,
    );
    assert.throws(
      () => channels.validate({ id: 'c', name: 'C', percentBps: 100, checkedAt: '13/12/2026' }),
      /data válida/,
    );
    assert.throws(() =>
      ingredients.validate({ id: '../x', name: 'a', unit: 'g', packageQty: 1, packagePriceCents: 1 }),
    );
    assert.throws(() => ing({ name: 'a'.repeat(81) }), /máximo 80/);
  });

  it('configurações têm padrão seguro e o armazenamento guarda e devolve', async () => {
    const d = defaultSettings();
    assert.equal(d.marginBps, 2_000);
    assert.equal(d.taxBps, 0);
    const store = new LocalStore(new MemoryKV(), APP_ID, [], () => new Date(T));
    await store.open();
    await store.put(settings, { ...d, businessName: 'Doces da Ana' });
    assert.equal((await store.get(settings, 'main'))?.businessName, 'Doces da Ana');
    const snap = await store.snapshot();
    assert.equal(snap.collections.settings?.length, 1);
  });

  it('lembra o backup só quando há dados, passou de 30 dias e não foi adiado', () => {
    const now = new Date('2026-12-13T00:00:00Z');
    assert.equal(backupDue('', false, now), false);
    assert.equal(backupDue('', true, now), true);
    assert.equal(backupDue('2026-11-20T00:00:00Z', true, now), false);
    assert.equal(backupDue('2026-11-01T00:00:00Z', true, now), true);
    assert.equal(backupDue('2026-11-01T00:00:00Z', true, now, '2026-12-20T00:00:00Z'), false, 'adiado');
  });
});

describe('textos', () => {
  it('rendimento no plural certo e nome próprio da cliente sem mexer', async () => {
    const { yieldText } = await import('../src/ui/format.ts');
    assert.equal(yieldText(30, 'unidade'), '30 unidades');
    assert.equal(yieldText(1, 'fatia'), '1 fatia');
    assert.equal(yieldText(12, 'porção'), '12 porções');
    assert.equal(yieldText(2.5, 'kg'), '2,5 kg');
    assert.equal(yieldText(4, 'bandeja'), '4 bandeja');
  });
});
