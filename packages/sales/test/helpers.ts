import crypto from 'node:crypto';
import { type Catalog, parseProductCommerce } from '../src/catalog.ts';
import type { EngineContext } from '../src/engine.ts';
import { SalesDb } from '../src/store.ts';

/** Catálogo de teste com duas marcas e dois produtos (licença e download com order bump). */
export function testCatalog(): Catalog {
  const brand = (id: string, name: string) => ({
    id,
    name,
    supplier: { legalName: null, document: null, supportEmail: null, address: null },
    locales: ['pt-BR' as const],
  });
  const base = {
    status: 'draft',
    environment: 'teste',
    locale: 'pt-BR',
    markets: ['BR'],
    monetization: 'one_time',
    checkout: { provider: 'hotmart', productUcode: null, productNumericId: null, liveUrl: null },
    guarantee: { days: 7, text: 'Sete dias de arrependimento.' },
    support: { kbPath: 'kb.md', channel: null, responseTime: null },
    legal: { termsPath: 'termos.html', privacyPath: 'privacidade.html' },
  };
  return {
    brands: [brand('marca-a', 'Marca A'), brand('marca-b', 'Marca B')],
    products: [
      parseProductCommerce({
        ...base,
        productId: 'app-a',
        name: 'App A',
        brandId: 'marca-a',
        funnel: 'demo-landing',
        delivery: { kind: 'license', appId: 'app-a', plan: 'vitalicia', days: null },
        offers: [{ id: 'principal', kind: 'main', name: 'App A', prices: { BRL: 4900 }, status: 'active' }],
      }),
      parseProductCommerce({
        ...base,
        productId: 'kit-b',
        name: 'Kit B',
        brandId: 'marca-b',
        funnel: 'direct',
        delivery: { kind: 'download', files: ['kit.zip'] },
        offers: [
          { id: 'principal', kind: 'main', name: 'Kit B', prices: { BRL: 2900 }, status: 'active' },
          {
            id: 'extra',
            kind: 'order_bump',
            name: 'Modelos extras',
            prices: { BRL: 900 },
            benefit: 'Dez modelos prontos a mais.',
            conditions: 'Cobrança única junto com o pedido.',
            moment: 'checkout, caixa desmarcada',
            status: 'active',
          },
        ],
      }),
    ],
  };
}

export function testContext(
  start = new Date('2026-12-10T12:00:00Z'),
): EngineContext & { tick(ms: number): void } {
  let t = start.getTime();
  const db = new SalesDb(':memory:', crypto.randomBytes(32));
  return {
    db,
    catalog: testCatalog(),
    environment: 'teste',
    memberUrl: 'http://127.0.0.1:4180/conta',
    now: () => new Date(t),
    tick(ms: number) {
      t += ms;
    },
  };
}
