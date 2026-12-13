import fs from 'node:fs';
import path from 'node:path';
import { CURRENCIES, type Currency } from '../../finance/src/index.ts';
import { int, isRecord, oneOf, str, ValidationError } from '../../shared/src/index.ts';
import { FUNNELS } from './funnels.ts';

/**
 * Catálogo comercial: marcas (`configs/brands.json`) e a configuração comercial de cada produto
 * (`products/<slug>/commerce.json`). Fica em arquivo versionado (revisável em PR, auditável);
 * o banco guarda só o que é transacional (clientes, pedidos, pagamentos, acessos).
 *
 * Cada marca diz quem é o fornecedor responsável e como falar com o suporte: a página e os
 * e-mails mostram esses dados, e campo vazio aparece como PENDENTE (nunca inventado).
 */

export const OFFER_KINDS = [
  'main',
  'order_bump',
  'upsell',
  'downsell',
  'cross_sell',
  'bundle',
  'subscription',
  'premium_license',
  'service',
] as const;
export type OfferKind = (typeof OFFER_KINDS)[number];

export const DELIVERY_KINDS = ['license', 'download', 'web_app', 'hotmart_club', 'manual'] as const;
export type DeliveryKind = (typeof DELIVERY_KINDS)[number];

export const LOCALES = ['pt-BR', 'es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export interface Brand {
  id: string;
  name: string;
  /** Fornecedor responsável. null = PENDENTE (decisão do Luis). */
  supplier: {
    legalName: string | null;
    document: string | null;
    supportEmail: string | null;
    address: string | null;
  };
  locales: Locale[];
}

export interface Offer {
  id: string;
  kind: OfferKind;
  name: string;
  /** Preço por moeda, em centavos (preço regional: uma entrada por moeda). */
  prices: Partial<Record<Currency, number>>;
  providerOfferCode: string | null;
  benefit: string;
  audience: string;
  conditions: string;
  /** Momento de apresentação (ex.: "checkout, caixa desmarcada"). */
  moment: string;
  operationalCostCents: number;
  status: 'draft' | 'active' | 'paused' | 'retired';
  /** Resultados observados: só preenchido com dado real; null enquanto não houver. */
  results: string | null;
}

export interface ProductCommerce {
  productId: string;
  name: string;
  brandId: string;
  status: 'draft' | 'ready' | 'published' | 'retired';
  environment: 'teste' | 'producao';
  locale: Locale;
  markets: string[];
  monetization: 'one_time' | 'subscription' | 'business';
  funnel: string;
  delivery: {
    kind: DeliveryKind;
    /** license: id que o app confere; plan e validade em dias (null = vitalícia). */
    appId?: string;
    plan?: string;
    days?: number | null;
    /** web_app/license: endereço do app; download: arquivos em products/<slug>/delivery. */
    accessUrl?: string;
    files?: string[];
    docsPath?: string;
  };
  checkout: {
    provider: 'hotmart';
    productUcode: string | null;
    productNumericId: string | null;
    liveUrl: string | null;
  };
  offers: Offer[];
  guarantee: { days: number; text: string };
  support: { kbPath: string; channel: string | null; responseTime: string | null };
  legal: { termsPath: string; privacyPath: string };
}

export interface Catalog {
  brands: Brand[];
  products: ProductCommerce[];
}

const ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
const opt = (v: unknown, field: string, max: number) => str(v, field, { max, optional: true }) ?? '';
const nullable = (v: unknown, field: string, max = 200) =>
  v === null || v === undefined || v === '' ? null : str(v, field, { max });

function parseBrand(raw: unknown): Brand {
  if (!isRecord(raw)) throw new ValidationError('marca: objeto');
  const s = isRecord(raw.supplier) ? raw.supplier : {};
  const locales = Array.isArray(raw.locales) ? raw.locales : ['pt-BR'];
  return {
    id: str(raw.id, 'marca.id', { pattern: ID }),
    name: str(raw.name, 'marca.name', { max: 60 }),
    supplier: {
      legalName: nullable(s.legalName, 'supplier.legalName'),
      document: nullable(s.document, 'supplier.document', 30),
      supportEmail: nullable(s.supportEmail, 'supplier.supportEmail', 120),
      address: nullable(s.address, 'supplier.address'),
    },
    locales: locales.map((l) => oneOf(l, 'marca.locales', LOCALES)),
  };
}

function parseOffer(raw: unknown, product: string): Offer {
  if (!isRecord(raw)) throw new ValidationError(`${product}: oferta deve ser objeto`);
  const where = `${product}.offers.${String(raw.id)}`;
  const prices: Partial<Record<Currency, number>> = {};
  if (!isRecord(raw.prices) || !Object.keys(raw.prices).length) throw new ValidationError(`${where}: prices`);
  for (const [cur, v] of Object.entries(raw.prices))
    prices[oneOf(cur, `${where}.prices`, CURRENCIES)] = int(v, `${where}.prices.${cur}`, {
      min: 100,
    }) as number;
  const o: Offer = {
    id: str(raw.id, `${where}.id`, { pattern: ID }),
    kind: oneOf(raw.kind, `${where}.kind`, OFFER_KINDS),
    name: str(raw.name, `${where}.name`, { max: 120 }),
    prices,
    providerOfferCode: nullable(raw.providerOfferCode, `${where}.providerOfferCode`, 40),
    benefit: opt(raw.benefit, `${where}.benefit`, 400),
    audience: opt(raw.audience, `${where}.audience`, 300),
    conditions: opt(raw.conditions, `${where}.conditions`, 400),
    moment: opt(raw.moment, `${where}.moment`, 200),
    operationalCostCents: int(raw.operationalCostCents ?? 0, `${where}.operationalCostCents`, {
      min: 0,
    }) as number,
    status: oneOf(raw.status ?? 'draft', `${where}.status`, [
      'draft',
      'active',
      'paused',
      'retired',
    ] as const),
    results: nullable(raw.results, `${where}.results`, 400),
  };
  // Oferta complementar ativa precisa de benefício real e condições escritas (sem cobrança surpresa).
  if (o.kind !== 'main' && o.status === 'active') {
    if (o.benefit.length < 10)
      throw new ValidationError(`${where}: oferta complementar ativa sem benefício declarado`);
    if (o.conditions.length < 10)
      throw new ValidationError(`${where}: oferta complementar ativa sem condições`);
    if (o.kind === 'order_bump' && !/desmarcad/i.test(o.moment))
      throw new ValidationError(`${where}: order bump precisa começar desmarcado (consentimento explícito)`);
    if (o.kind === 'subscription' && !/cancel/i.test(o.conditions))
      throw new ValidationError(`${where}: assinatura precisa dizer como cancelar`);
  }
  return o;
}

export function parseProductCommerce(raw: unknown): ProductCommerce {
  if (!isRecord(raw)) throw new ValidationError('commerce.json: objeto');
  const id = str(raw.productId, 'productId', { pattern: ID });
  const d = isRecord(raw.delivery) ? raw.delivery : {};
  const c = isRecord(raw.checkout) ? raw.checkout : {};
  const g = isRecord(raw.guarantee) ? raw.guarantee : {};
  const sup = isRecord(raw.support) ? raw.support : {};
  const leg = isRecord(raw.legal) ? raw.legal : {};
  const funnelId = str(raw.funnel, `${id}.funnel`);
  if (!FUNNELS.some((f) => f.id === funnelId))
    throw new ValidationError(`${id}: funil desconhecido ${funnelId}`);
  const kind = oneOf(d.kind, `${id}.delivery.kind`, DELIVERY_KINDS);
  const offers = (Array.isArray(raw.offers) ? raw.offers : []).map((o) => parseOffer(o, id));
  if (offers.filter((o) => o.kind === 'main').length !== 1)
    throw new ValidationError(`${id}: precisa de exatamente uma oferta principal (kind "main")`);
  if (new Set(offers.map((o) => o.id)).size !== offers.length)
    throw new ValidationError(`${id}: ids de oferta repetidos`);
  const guaranteeDays = int(g.days, `${id}.guarantee.days`, { min: 7, max: 365 }) as number; // CDC art. 49: 7 dias no mínimo
  const p: ProductCommerce = {
    productId: id,
    name: str(raw.name, `${id}.name`, { max: 80 }),
    brandId: str(raw.brandId, `${id}.brandId`, { pattern: ID }),
    status: oneOf(raw.status ?? 'draft', `${id}.status`, ['draft', 'ready', 'published', 'retired'] as const),
    environment: oneOf(raw.environment ?? 'teste', `${id}.environment`, ['teste', 'producao'] as const),
    locale: oneOf(raw.locale ?? 'pt-BR', `${id}.locale`, LOCALES),
    markets: (Array.isArray(raw.markets) ? raw.markets : ['BR']).map((m) =>
      str(m, 'markets', { pattern: /^[A-Z]{2}$/ }),
    ),
    monetization: oneOf(raw.monetization, `${id}.monetization`, [
      'one_time',
      'subscription',
      'business',
    ] as const),
    funnel: funnelId,
    delivery: {
      kind,
      appId: d.appId === undefined ? undefined : str(d.appId, 'delivery.appId', { pattern: ID }),
      plan: d.plan === undefined ? undefined : str(d.plan, 'delivery.plan', { max: 40 }),
      days:
        d.days === undefined || d.days === null ? null : (int(d.days, 'delivery.days', { min: 1 }) as number),
      accessUrl: d.accessUrl === undefined ? undefined : str(d.accessUrl, 'delivery.accessUrl', { max: 300 }),
      files: Array.isArray(d.files)
        ? d.files.map((f) => str(f, 'delivery.files', { pattern: /^[\w.-]{1,80}$/ }))
        : undefined,
      docsPath: d.docsPath === undefined ? undefined : str(d.docsPath, 'delivery.docsPath', { max: 200 }),
    },
    checkout: {
      provider: oneOf(c.provider ?? 'hotmart', 'checkout.provider', ['hotmart'] as const),
      productUcode: nullable(c.productUcode, 'checkout.productUcode', 80),
      productNumericId: nullable(c.productNumericId, 'checkout.productNumericId', 20),
      liveUrl: nullable(c.liveUrl, 'checkout.liveUrl', 300),
    },
    offers,
    guarantee: { days: guaranteeDays, text: str(g.text, `${id}.guarantee.text`, { max: 400 }) },
    support: {
      kbPath: str(sup.kbPath, `${id}.support.kbPath`, { max: 200 }),
      channel: nullable(sup.channel, 'support.channel', 200),
      responseTime: nullable(sup.responseTime, 'support.responseTime', 100),
    },
    legal: {
      termsPath: str(leg.termsPath, `${id}.legal.termsPath`, { max: 200 }),
      privacyPath: str(leg.privacyPath, `${id}.legal.privacyPath`, { max: 200 }),
    },
  };
  if (kind === 'license' && (!p.delivery.appId || !p.delivery.plan))
    throw new ValidationError(`${id}: entrega por licença precisa de appId e plan`);
  if (kind === 'download' && !p.delivery.files?.length)
    throw new ValidationError(`${id}: entrega por download sem arquivos`);
  if (p.environment === 'producao' && p.checkout.liveUrl === null)
    throw new ValidationError(`${id}: produção exige link de checkout real`);
  return p;
}

export function loadCatalog(rootDir: string): Catalog {
  const brandsFile = path.join(rootDir, 'configs', 'brands.json');
  const rawBrands = fs.existsSync(brandsFile)
    ? (JSON.parse(fs.readFileSync(brandsFile, 'utf8')) as unknown)
    : { brands: [] };
  const brands = (isRecord(rawBrands) && Array.isArray(rawBrands.brands) ? rawBrands.brands : []).map(
    parseBrand,
  );
  const productsDir = path.join(rootDir, 'products');
  const products: ProductCommerce[] = [];
  for (const slug of fs.existsSync(productsDir) ? fs.readdirSync(productsDir).sort() : []) {
    const f = path.join(productsDir, slug, 'commerce.json');
    if (slug.startsWith('_') || !fs.existsSync(f)) continue;
    const p = parseProductCommerce(JSON.parse(fs.readFileSync(f, 'utf8')));
    if (p.productId !== slug)
      throw new ValidationError(`products/${slug}/commerce.json: productId deve ser ${slug}`);
    if (!brands.some((b) => b.id === p.brandId))
      throw new ValidationError(`${slug}: marca ${p.brandId} não existe em configs/brands.json`);
    products.push(p);
  }
  return { brands, products };
}

export function findProduct(cat: Catalog, productId: string): ProductCommerce {
  const p = cat.products.find((x) => x.productId === productId);
  if (!p) throw new ValidationError(`produto sem configuração comercial: ${productId}`);
  return p;
}

export function findOffer(p: ProductCommerce, offerId: string | null): Offer {
  const o = offerId ? p.offers.find((x) => x.id === offerId || x.providerOfferCode === offerId) : undefined;
  return o ?? (p.offers.find((x) => x.kind === 'main') as Offer);
}

/** Hotmart: taxa 9,9% + R$ 2,49 por venda (FATO das premissas da Etapa 06, 2026-12-13). */
export const HOTMART_FEE = { bps: 990, fixedCents: 249 } as const;

/** Contribuição estimada por venda de uma oferta (antes de imposto e anúncio). */
export function offerEconomics(o: Offer, currency: Currency = 'BRL') {
  const price = o.prices[currency];
  if (price === undefined) return null;
  const feeCents = Math.round((price * HOTMART_FEE.bps) / 10_000) + HOTMART_FEE.fixedCents;
  const contributionCents = price - feeCents - o.operationalCostCents;
  return {
    priceCents: price,
    feeCents,
    contributionCents,
    marginBps: Math.round((contributionCents * 10_000) / price),
  };
}
