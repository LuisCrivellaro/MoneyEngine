import fs from 'node:fs';
import path from 'node:path';
import { isRecord, str, ValidationError } from '../../shared/src/index.ts';
import { type Brand, type Offer, offerEconomics, type ProductCommerce } from './catalog.ts';
import { funnel, missingForFunnel, type SectionId } from './funnels.ts';
import { envBanner, esc, html, money, type Raw, raw } from './html.ts';

/**
 * Fábrica de páginas de vendas. Cada produto tem `products/<slug>/sales/page.json` (conteúdo) e
 * usa os próprios tokens de design (`design/tokens.css`), logo e, se quiser, CSS próprio
 * (`sales/page.css`). O funil escolhe a ordem das seções e a variante de layout; a marca define
 * o fornecedor e o suporte mostrados. Nada de depoimento, contador ou número de clientes:
 * o esquema nem tem campo para isso.
 */

export interface SalesPageContent {
  title: string;
  description: string;
  headline: string;
  subheadline: string;
  cta: string;
  problem: { title: string; paragraphs: string[] } | null;
  benefits: { title: string; text: string }[];
  features: string[];
  audience: { for: string[]; notFor: string[] } | null;
  screens: { src: string; alt: string; caption: string }[];
  video: { src: string; caption: string; poster?: string } | null;
  faq: { q: string; a: string }[];
  notices: string[];
  theme: { tokens: string | null; logo: string | null; css: string | null };
}

const list = (v: unknown, field: string, max = 400) =>
  (Array.isArray(v) ? v : []).map((x, i) => str(x, `${field}[${i}]`, { max }));
const SAFE_PATH = /^(design|demo|sales|public)\/[\w.-]{1,80}$/;
const assetPath = (v: unknown, field: string) => {
  if (v === null || v === undefined) return null;
  const p = str(v, field, { max: 120 });
  if (!SAFE_PATH.test(p))
    throw new ValidationError(`${field}: caminho fora das pastas permitidas (design, demo, sales, public)`);
  return p;
};

export function parseSalesPage(raw: unknown): SalesPageContent {
  if (!isRecord(raw)) throw new ValidationError('page.json: objeto');
  const forbidden = JSON.stringify(raw).match(
    /depoiment|testimonial|clientes satisfeitos|\b\d{2,}\s*(mil\s*)?(clientes|alunos|vendas)\b|últimas vagas|só hoje/i,
  );
  if (forbidden) throw new ValidationError(`page.json: conteúdo proibido sem prova (${forbidden[0]})`);
  const p = isRecord(raw.problem) ? raw.problem : null;
  const a = isRecord(raw.audience) ? raw.audience : null;
  const v = isRecord(raw.video) ? raw.video : null;
  const t = isRecord(raw.theme) ? raw.theme : {};
  return {
    title: str(raw.title, 'title', { max: 70 }),
    description: str(raw.description, 'description', { max: 170 }),
    headline: str(raw.headline, 'headline', { max: 120 }),
    subheadline: str(raw.subheadline, 'subheadline', { max: 300 }),
    cta: str(raw.cta, 'cta', { max: 40 }),
    problem: p
      ? {
          title: str(p.title, 'problem.title', { max: 120 }),
          paragraphs: list(p.paragraphs, 'problem.paragraphs', 600),
        }
      : null,
    benefits: (Array.isArray(raw.benefits) ? raw.benefits : []).map((b, i) => {
      if (!isRecord(b)) throw new ValidationError(`benefits[${i}]`);
      return {
        title: str(b.title, `benefits[${i}].title`, { max: 100 }),
        text: str(b.text, `benefits[${i}].text`, { max: 300 }),
      };
    }),
    features: list(raw.features, 'features', 200),
    audience: a
      ? { for: list(a.for, 'audience.for', 200), notFor: list(a.notFor, 'audience.notFor', 200) }
      : null,
    screens: (Array.isArray(raw.screens) ? raw.screens : []).map((s, i) => {
      if (!isRecord(s)) throw new ValidationError(`screens[${i}]`);
      return {
        src: assetPath(s.src, `screens[${i}].src`) as string,
        alt: str(s.alt, `screens[${i}].alt`, { max: 200 }),
        caption: str(s.caption, `screens[${i}].caption`, { max: 200 }),
      };
    }),
    video: v
      ? {
          src: assetPath(v.src, 'video.src') as string,
          caption: str(v.caption, 'video.caption', { max: 200 }),
          poster: assetPath(v.poster, 'video.poster') ?? undefined,
        }
      : null,
    faq: (Array.isArray(raw.faq) ? raw.faq : []).map((f, i) => {
      if (!isRecord(f)) throw new ValidationError(`faq[${i}]`);
      return { q: str(f.q, `faq[${i}].q`, { max: 200 }), a: str(f.a, `faq[${i}].a`, { max: 1200 }) };
    }),
    notices: list(raw.notices, 'notices', 200),
    theme: {
      tokens: assetPath(t.tokens, 'theme.tokens'),
      logo: assetPath(t.logo, 'theme.logo'),
      css: assetPath(t.css, 'theme.css'),
    },
  };
}

export function loadSalesPage(rootDir: string, productId: string): SalesPageContent | null {
  const f = path.join(rootDir, 'products', productId, 'sales', 'page.json');
  return fs.existsSync(f) ? parseSalesPage(JSON.parse(fs.readFileSync(f, 'utf8'))) : null;
}

/** Arquivos que a página pode servir (só os citados no page.json). */
export function pageAssets(c: SalesPageContent): Set<string> {
  const s = new Set<string>();
  for (const x of c.screens) s.add(x.src);
  if (c.video) {
    s.add(c.video.src);
    if (c.video.poster) s.add(c.video.poster);
  }
  for (const x of [c.theme.tokens, c.theme.logo, c.theme.css]) if (x) s.add(x);
  return s;
}

const pend = (v: string | null, what: string) => v ?? `PENDENTE: ${what}`;

export interface RenderOptions {
  product: ProductCommerce;
  brand: Brand;
  content: SalesPageContent;
  environment: 'teste' | 'producao';
  /** URL base pública (canônica). null = ainda sem domínio. */
  baseUrl: string | null;
}

export function renderSalesPage(o: RenderOptions): string {
  const { product: p, brand: b, content: c } = o;
  const f = funnel(p.funnel);
  const missing = missingForFunnel(f.id, {
    demo_media: c.screens.length > 0,
    video: !!c.video,
    plans: p.offers.filter((x) => x.kind === 'subscription' || x.kind === 'premium_license').length > 0,
    bundle_items: p.offers.some((x) => x.kind === 'bundle'),
  });
  if (missing.length)
    throw new ValidationError(`funil ${f.id} exige conteúdo que não existe: ${missing.join(', ')}`);
  const main = p.offers.find((x) => x.kind === 'main') as Offer;
  const a = (src: string) => `/p/${p.productId}/f/${src}`;
  const checkoutHref = `/checkout/${p.productId}?offer=${encodeURIComponent(main.id)}`;
  const price = main.prices.BRL;
  const cta = (label = c.cta, extra = '') =>
    html`<a class="cta ${raw(extra)}" href="${checkoutHref}" data-cta="${label}">${label}</a>`;

  const sections: Record<SectionId, () => Raw> = {
    hero: () => html`<header class="hero">
        ${c.theme.logo ? html`<img class="hero__logo" src="${a(c.theme.logo)}" alt="${b.name}" width="140" height="48">` : html`<p class="hero__brand">${b.name}</p>`}
        <h1>${c.headline}</h1>
        <p class="hero__sub">${c.subheadline}</p>
        <div class="hero__actions">${cta()}<p class="hero__price">${price !== undefined ? html`Pagamento único de <strong>${money(price)}</strong>` : ''}</p></div>
        ${f.layout === 'demo-first' && c.screens[0] ? html`<figure class="hero__shot"><img src="${a(c.screens[0].src)}" alt="${c.screens[0].alt}" loading="eager" width="360" height="780"><figcaption>${c.screens[0].caption}</figcaption></figure>` : ''}
      </header>`,
    video: () =>
      c.video
        ? html`<section class="video" aria-labelledby="s-video"><h2 id="s-video">Veja funcionando</h2><video controls preload="metadata" src="${a(c.video.src)}"${c.video.poster ? html` poster="${a(c.video.poster)}"` : ''}></video><p class="caption">${c.video.caption}</p></section>`
        : html``,
    demo: () =>
      c.screens.length
        ? html`<section class="demo" aria-labelledby="s-demo"><h2 id="s-demo">Como é por dentro</h2>
            ${c.video ? html`<figure class="demo__video"><video controls preload="metadata" src="${a(c.video.src)}"></video><figcaption>${c.video.caption}</figcaption></figure>` : ''}
            <ul class="shots">${c.screens.map((s) => html`<li><figure><img src="${a(s.src)}" alt="${s.alt}" loading="lazy" width="360" height="780"><figcaption>${s.caption}</figcaption></figure></li>`)}</ul></section>`
        : html``,
    quiz: () => html``,
    problem: () =>
      c.problem
        ? html`<section class="problem" aria-labelledby="s-problem"><h2 id="s-problem">${c.problem.title}</h2>${c.problem.paragraphs.map((x) => html`<p>${x}</p>`)}</section>`
        : html``,
    benefits: () =>
      c.benefits.length
        ? html`<section class="benefits" aria-labelledby="s-benefits"><h2 id="s-benefits">O que você consegue fazer</h2><ul class="cards">${c.benefits.map((x) => html`<li><h3>${x.title}</h3><p>${x.text}</p></li>`)}</ul></section>`
        : html``,
    features: () =>
      c.features.length
        ? html`<section class="features" aria-labelledby="s-features"><h2 id="s-features">Funcionalidades</h2><ul class="checks">${c.features.map((x) => html`<li>${x}</li>`)}</ul></section>`
        : html``,
    audience: () =>
      c.audience
        ? html`<section class="audience" aria-labelledby="s-audience"><h2 id="s-audience">Para quem é</h2><div class="split"><div><h3>É para você se</h3><ul>${c.audience.for.map((x) => html`<li>${x}</li>`)}</ul></div><div><h3>Não é para você se</h3><ul>${c.audience.notFor.map((x) => html`<li>${x}</li>`)}</ul></div></div></section>`
        : html``,
    screens: () => (f.layout === 'demo-first' ? html`` : sections.demo()),
    offer:
      () => html`<section class="offer" id="oferta" aria-labelledby="s-offer"><h2 id="s-offer">Oferta</h2>
        <div class="offer__box"><h3>${main.name}</h3>
          <p class="offer__price">${price !== undefined ? money(price) : 'Preço pendente'}</p>
          <p>${main.conditions || 'Condições: PENDENTE'}</p>
          ${cta(c.cta, 'cta--big')}
          <p class="offer__note">O pagamento é processado pela plataforma de checkout${p.checkout.provider === 'hotmart' ? ' (Hotmart)' : ''}. Não guardamos dados de cartão.</p>
        </div></section>`,
    plans: () => {
      const plans = p.offers.filter(
        (x) => x.kind === 'subscription' || x.kind === 'premium_license' || x.kind === 'main',
      );
      return html`<section class="plans" aria-labelledby="s-plans"><h2 id="s-plans">Planos</h2><ul class="cards">${plans.map(
        (x) =>
          html`<li><h3>${x.name}</h3><p class="offer__price">${money(x.prices.BRL)}</p><p>${x.benefit}</p><p class="small">${x.conditions}</p></li>`,
      )}</ul></section>`;
    },
    bundle: () => html``,
    faq: () =>
      c.faq.length
        ? html`<section class="faq" aria-labelledby="s-faq"><h2 id="s-faq">Perguntas frequentes</h2>${c.faq.map((x) => html`<details><summary>${x.q}</summary><p>${x.a}</p></details>`)}</section>`
        : html``,
    support: () => html`<section class="support" aria-labelledby="s-support"><h2 id="s-support">Suporte</h2>
        <p>Atendimento: ${pend(p.support.channel ?? b.supplier.supportEmail, 'canal de atendimento')}.${p.support.responseTime ? ` Prazo de resposta: ${p.support.responseTime}.` : ''}</p>
        <p>Depois da compra, a área do cliente reúne seus produtos, o guia de uso e o pedido de ajuda.</p></section>`,
    conditions:
      () => html`<section class="conditions" aria-labelledby="s-cond"><h2 id="s-cond">Condições de compra</h2>
        <p>${p.guarantee.text}</p>
        <p><a href="/p/${p.productId}/termos">Termos de uso</a> · <a href="/p/${p.productId}/privacidade">Política de privacidade</a></p>
        ${c.notices.length ? html`<ul class="notices">${c.notices.map((x) => html`<li>${x}</li>`)}</ul>` : ''}</section>`,
    supplier: () =>
      html`<footer class="supplier"><p><strong>${b.name}</strong>. Fornecedor: ${pend(b.supplier.legalName, 'razão social')}, ${pend(b.supplier.document, 'CNPJ/CPF')}, ${pend(b.supplier.address, 'endereço')}. Contato: ${pend(b.supplier.supportEmail, 'e-mail')}.</p></footer>`,
  };

  const body = f.sections.map((s) => sections[s]().html).join('\n');
  const canonical = o.baseUrl ? `${o.baseUrl}/p/${p.productId}/` : null;
  const jsonLd =
    o.environment === 'producao' && price !== undefined && canonical
      ? raw(
          `<script type="application/ld+json">${JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: p.name,
            description: c.description,
            brand: { '@type': 'Brand', name: b.name },
            offers: {
              '@type': 'Offer',
              price: (price / 100).toFixed(2),
              priceCurrency: 'BRL',
              url: canonical,
            },
          }).replace(/</g, '\\u003c')}</script>`,
        )
      : raw('');
  return `<!doctype html>
<html lang="${esc(p.locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.title)}</title>
<meta name="description" content="${esc(c.description)}">
${o.environment === 'teste' ? '<meta name="robots" content="noindex, nofollow">' : ''}
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:title" content="${esc(c.title)}">
<meta property="og:description" content="${esc(c.description)}">
<meta property="og:type" content="product">
${c.theme.tokens ? `<link rel="stylesheet" href="${esc(a(c.theme.tokens))}">` : ''}
<link rel="stylesheet" href="/p/_/sales.css">
${c.theme.css ? `<link rel="stylesheet" href="${esc(a(c.theme.css))}">` : ''}
<script src="/p/_/sales.js" defer></script>
${jsonLd}
</head>
<body class="sales layout-${f.layout}" data-product="${esc(p.productId)}" data-offer="${esc(main.id)}">
${envBanner(o.environment)}
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
<main id="conteudo">
${body}
</main>
<div class="sticky-cta" aria-hidden="true">${cta(c.cta).html.replace('<a ', '<a tabindex="-1" ')}</div>
</body>
</html>`;
}

/**
 * O que impede publicar a página e o checkout de verdade. Lista vazia é condição necessária,
 * não suficiente: a publicação ainda exige a aprovação do Luis (workflow de lançamento).
 */
export function publishBlockers(p: ProductCommerce, b: Brand, c: SalesPageContent | null): string[] {
  const out: string[] = [];
  if (!c) out.push('página de vendas ausente (sales/page.json)');
  if (p.environment !== 'producao') out.push('produto em ambiente de teste');
  if (!p.checkout.liveUrl) out.push('link de checkout real ausente (Hotmart, Etapa 09)');
  if (!p.checkout.productUcode) out.push('produto não cadastrado na Hotmart (ucode)');
  if (!b.supplier.legalName || !b.supplier.document) out.push('fornecedor sem razão social ou documento');
  if (!b.supplier.supportEmail && !p.support.channel) out.push('sem canal de atendimento');
  if (/PENDENTE/.test(JSON.stringify(p)) || (c && /PENDENTE/.test(JSON.stringify(c))))
    out.push('texto com PENDENTE');
  const main = p.offers.find((x) => x.kind === 'main');
  if (main?.status !== 'active') out.push('oferta principal não está ativa');
  const eco = main ? offerEconomics(main) : null;
  if (eco && eco.contributionCents <= 0) out.push('oferta principal sem margem depois da taxa da plataforma');
  return out;
}
