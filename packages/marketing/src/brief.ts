import fs from 'node:fs';
import path from 'node:path';
import { ValidationError } from '../../shared/src/index.ts';
import type { ProductBrief, Sourced } from './types.ts';

/**
 * Monta a ficha do produto automaticamente a partir dos arquivos que o produto já tem:
 * commerce.json (preço, checkout, garantia), sales/page.json (promessa, benefícios, público,
 * objeções, telas), product.json (marca), design/tokens.css (cores) e, se existir,
 * marketing/brief.json (dores, desejos e diferenciais com fonte; promessas proibidas; avisos).
 * Nada é inventado: campo ausente fica vazio e vira pendência.
 */

const readJson = (f: string): Record<string, unknown> | null =>
  fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, 'utf8')) as Record<string, unknown>) : null;

export function parseTokens(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  // Primeira definição vence: é o tema principal (:root). Temas escuros vêm depois e não
  // definem a identidade do anúncio.
  for (const m of css.matchAll(/--c-([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\b/g))
    out[m[1] as string] ??= (m[2] as string).toLowerCase();
  return out;
}

interface BriefExtra {
  priceStatus?: 'hipotese' | 'decidido';
  icp?: Sourced;
  pains?: Sourced[];
  desires?: Sourced[];
  differentiators?: Sourced[];
  forbiddenClaims?: string[];
  requiredDisclaimers?: { when: string; text: string }[];
  sources?: string[];
}

export function loadProductBrief(rootDir: string, slug: string): ProductBrief {
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug)) throw new ValidationError(`produto inválido: ${slug}`);
  const dir = path.join(rootDir, 'products', slug);
  if (!fs.existsSync(dir)) throw new ValidationError(`produto não encontrado: products/${slug}`);
  const commerce = readJson(path.join(dir, 'commerce.json')) ?? {};
  const pageJ = readJson(path.join(dir, 'sales', 'page.json')) ?? {};
  const product = readJson(path.join(dir, 'product.json')) ?? {};
  const extra = (readJson(path.join(dir, 'marketing', 'brief.json')) ?? {}) as BriefExtra;
  const tokensFile = path.join(dir, 'design', 'tokens.css');
  const colors = fs.existsSync(tokensFile) ? parseTokens(fs.readFileSync(tokensFile, 'utf8')) : {};

  const offers = (commerce.offers as { kind: string; prices: Record<string, number> }[] | undefined) ?? [];
  const main = offers.find((o) => o.kind === 'main');
  const currency = 'BRL';
  const priceCents = main?.prices?.[currency] ?? null;
  const checkout = (commerce.checkout as { liveUrl?: string | null } | undefined) ?? {};
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  const arr = <T>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);
  const audience = (pageJ.audience as { for?: string[]; notFor?: string[] } | undefined) ?? {};
  const brand = (product.brand as { name?: string; faceless?: boolean } | undefined) ?? {};
  const screens = arr<{ src: string; alt: string; caption?: string }>(pageJ.screens)
    .filter((x) => fs.existsSync(path.join(dir, x.src)))
    .map((x) => ({ path: x.src, alt: x.alt, caption: x.caption ?? '' }));
  const priceStatus = extra.priceStatus ?? 'hipotese';

  const blockers: string[] = [];
  if (priceStatus !== 'decidido') blockers.push('Preço ainda em hipótese: decisão do Luis.');
  if (!checkout.liveUrl) blockers.push('Checkout real não conectado (SETUP_INTEGRATIONS.md, Hotmart).');
  if (!extra.pains?.length) blockers.push('Dores sem fonte (marketing/brief.json).');
  if (!screens.length) blockers.push('Sem telas reais do produto para demonstração.');

  return {
    slug,
    name: s(commerce.name) || s(product.name) || slug,
    description: s(pageJ.description),
    priceCents,
    priceStatus,
    currency,
    monetization: s(commerce.monetization) || 'one_time',
    landingPath: `/p/${slug}/`,
    checkoutUrl: checkout.liveUrl ?? null,
    headline: s(pageJ.headline),
    subheadline: s(pageJ.subheadline),
    cta: s(pageJ.cta),
    benefits: arr<{ title: string; text: string }>(pageJ.benefits),
    features: arr<string>(pageJ.features),
    audience: { for: audience.for ?? [], notFor: audience.notFor ?? [] },
    icp: extra.icp ?? null,
    pains: extra.pains ?? [],
    desires: extra.desires ?? [],
    objections: arr<{ q: string; a: string }>(pageJ.faq),
    differentiators: extra.differentiators ?? [],
    forbiddenClaims: extra.forbiddenClaims ?? [],
    requiredDisclaimers: extra.requiredDisclaimers ?? [],
    notices: arr<string>(pageJ.notices),
    brand: {
      name: brand.name ?? s(product.name),
      colors,
      logoPath: fs.existsSync(path.join(dir, 'design', 'logo.svg')) ? 'design/logo.svg' : null,
      faceless: brand.faceless !== false,
    },
    screens,
    guarantee: s((commerce.guarantee as { text?: string } | undefined)?.text),
    publishBlockers: blockers,
    sources: [
      `products/${slug}/commerce.json`,
      `products/${slug}/sales/page.json`,
      `products/${slug}/product.json`,
      ...(extra.sources ?? []),
    ],
  };
}
