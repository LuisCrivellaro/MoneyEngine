import assert from 'node:assert/strict';
import { it } from 'node:test';
import { ingestSaleEvent } from '../src/engine.ts';
import { parseHotmartSale } from '../src/hotmart-sales.ts';
import { financialReport, reconcile, salesLedger } from '../src/reports.ts';
import { productMaps, simulateHotmart } from '../src/simulator.ts';
import { importStatement } from '../src/statement.ts';
import { testContext } from './helpers.ts';

const period = {
  from: '2026-12-01',
  to: '2026-12-31',
  currency: 'BRL' as const,
  brands: new Map([['app-a', 'marca']]),
};
const cost = {
  id: 'cost:ad1',
  category: 'ad_spend' as const,
  amountCents: 1000,
  occurredOn: period.from,
  settledOn: null,
  currency: period.currency,
  productId: 'app-a',
  source: 'simulado',
  campaign: 'teste',
  country: 'BR',
  channel: 'meta',
  creative: 'ad1',
};
it('simulação: caixa só na liquidação, sem perder dimensões ou duplicar custo', () => {
  const { db } = testContext();
  importStatement(db, 'teste', [cost]);
  const report = () => financialReport(db, 'teste', period);
  assert.equal(report().total.cashOut, 0);
  assert.equal(report().total.operatingProfit, -1000);
  const paid = { ...cost, settledOn: '2026-12-03' };
  importStatement(db, 'teste', [paid]);
  assert.throws(() => importStatement(db, 'teste', [paid]));
  for (const group of [
    report().byCountry,
    report().byCampaign,
    report().byCreative,
    report().byProduct,
    report().byBrand,
    report().byDay,
    report().byChannel,
  ])
    assert.equal(group[0]?.summary.cashOut, 1000);
  assert.equal(financialReport(db, 'producao', period).total.entries, 0);
  assert.equal(financialReport(db, 'teste', { ...period, currency: 'USD' }).total.entries, 0);
  assert.throws(() => db.run('DELETE FROM statement_matches'));
});
it('simulação: concilia recebível e preserva competência após liquidação em outro mês', () => {
  const ctx = testContext();
  const { db, catalog } = ctx;
  const product = catalog.products[0];
  assert.ok(product);
  const body = simulateHotmart({
    product,
    event: 'PURCHASE_APPROVED',
    email: 'teste@teste.local',
    at: new Date('2026-12-10T12:00:00Z'),
  });
  const event = parseHotmartSale(body, productMaps(catalog.products));
  assert.ok(!('ignored' in event));
  ingestSaleEvent(ctx, event, body);
  const sale = salesLedger(db, 'teste').find((x) => x.category === 'gross_revenue');
  assert.ok(sale);
  const line = {
    ...cost,
    id: sale.id,
    amountCents: sale.amountCents,
    category: sale.category,
    occurredOn: sale.occurredOn,
    settledOn: '2027-01-03',
    productId: sale.productId,
  };
  assert.equal(financialReport(db, 'teste', period).receivables.inWarranty.orders, 1);
  assert.throws(() => importStatement(db, 'teste', [cost, { ...line, amountCents: 1 }]));
  assert.equal(salesLedger(db, 'teste').length, 2);
  importStatement(db, 'teste', [line]);
  const r = financialReport(db, 'teste', period);
  assert.equal(r.receivables.inWarranty.orders, 0);
  assert.equal(r.total.cashIn, 0);
  assert.equal(r.ticketCents, 4900);
  const jan = financialReport(db, 'teste', { ...period, from: '2027-01-01', to: '2027-01-31' });
  assert.equal(jan.total.cashIn, 4900);
  assert.equal(jan.total.grossRevenue, 0);
});
it('simulação: receita sem pedido, duplicidade, data impossível e produção são recusadas', () => {
  const { db } = testContext();
  assert.throws(() => importStatement(db, 'teste', [{ ...cost, category: 'gross_revenue' }]));
  assert.throws(() => importStatement(db, 'teste', [{ ...cost, occurredOn: '2026-02-30' }]));
  assert.throws(() => importStatement(db, 'producao', [cost]));
  const sale = { orderId: 'a', grossCents: 10, currency: 'BRL' as const, status: 'approved' };
  assert.throws(() => reconcile(db, 'teste', 'hotmart', [sale, sale]));
});
it('simulação: custo efetivo de IA separado da estimativa e dos tokens não informados', () => {
  const { db } = testContext();
  importStatement(db, 'teste', [
    {
      ...cost,
      category: 'ai_cost',
      ai: {
        agent: 'auditor',
        model: 'teste',
        workflow: 'test',
        calls: 1,
        billing: 'api',
        estimateCents: 800,
        tokens: null,
        result: 'tarefa-1',
      },
    },
  ]);
  const report = financialReport(db, 'teste', period);
  assert.equal(report.total.aiCosts, 1000);
  assert.equal(report.ai[0]?.usage.estimateCents, 800);
  assert.equal(report.ai[0]?.usage.tokens, null);
});
