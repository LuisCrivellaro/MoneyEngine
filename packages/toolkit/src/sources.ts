import { ValidationError } from '../../shared/src/index.ts';

/**
 * Fontes de pesquisa de ofertas e mercado, com o modo de acesso legítimo de cada uma.
 * - api_publica: API oficial aberta, sem conta → adaptador neste arquivo.
 * - pagina_publica: leitura pontual da página com `me browse` (sem login, sem captcha, baixo volume).
 * - assistida: pesquisa feita pelo agente no navegador com o Luis supervisionando, ou export manual.
 * - api_com_conta: existe API oficial, mas exige conta/aprovação → pendente de decisão do Luis.
 * Nunca: burlar captcha, login, limites de taxa ou termos de uso.
 */

export type SourceAccess = 'api_publica' | 'pagina_publica' | 'assistida' | 'api_com_conta';

export interface ResearchSource {
  id: string;
  name: string;
  url: string;
  access: SourceAccess;
  use: string;
  howTo: string;
  officialApi: string | null;
  notes: string;
}

export const RESEARCH_SOURCES: ResearchSource[] = [
  {
    id: 'meta-ads-library',
    name: 'Meta Ads Library',
    url: 'https://www.facebook.com/ads/library/',
    access: 'assistida',
    use: 'Anúncios ativos, tempo de veiculação, variações de criativo',
    howTo:
      'Consulta pontual no navegador (sem login) por palavra-chave e país; registrar URL do anúncio e data.',
    officialApi: 'Ad Library API (exige conta Meta de desenvolvedor e verificação de identidade) — pendente',
    notes: 'Os termos da Meta proíbem coleta automatizada sem permissão: nada de raspagem em massa.',
  },
  {
    id: 'tiktok-creative-center',
    name: 'TikTok Creative Center',
    url: 'https://ads.tiktok.com/business/creativecenter/',
    access: 'assistida',
    use: 'Top ads, hashtags, músicas e criadores em alta por país e setor',
    howTo: 'Consulta pontual no navegador; partes exigem login (não criar conta sem aprovação).',
    officialApi: 'Commercial Content API (aprovação do TikTok) — pendente',
    notes: 'Sem API aberta para top ads.',
  },
  {
    id: 'google-trends',
    name: 'Google Trends',
    url: 'https://trends.google.com/trends/',
    access: 'assistida',
    use: 'Sazonalidade e tendência relativa de termos',
    howTo: 'Abrir a comparação no navegador ou o Luis exporta o CSV; o agente lê o arquivo.',
    officialApi: 'Trends API (alfa, por inscrição) — pendente',
    notes: 'Bibliotecas não oficiais (pytrends) violam os termos e quebram com frequência: rejeitadas.',
  },
  {
    id: 'product-hunt',
    name: 'Product Hunt',
    url: 'https://www.producthunt.com/',
    access: 'pagina_publica',
    use: 'Lançamentos, categorias, votos e comentários',
    howTo: '`me browse` em páginas de produto/categoria; WebSearch com site:producthunt.com.',
    officialApi: 'GraphQL API v2 (token de desenvolvedor; uso comercial exige contato) — pendente',
    notes: '',
  },
  {
    id: 'appsumo',
    name: 'AppSumo',
    url: 'https://appsumo.com/',
    access: 'pagina_publica',
    use: 'Ofertas vitalícias de SaaS, avaliações e perguntas de compradores',
    howTo: '`me browse` em páginas de produto; WebSearch com site:appsumo.com.',
    officialApi: null,
    notes: '',
  },
  {
    id: 'gumroad',
    name: 'Gumroad',
    url: 'https://gumroad.com/discover',
    access: 'pagina_publica',
    use: 'Produtos digitais vendidos por criadores, preços e avaliações',
    howTo: '`me browse` no Discover e em páginas de produto; WebSearch com site:gumroad.com.',
    officialApi: 'API só para a própria conta de vendedor',
    notes: '',
  },
  {
    id: 'hotmart',
    name: 'Hotmart (marketplace)',
    url: 'https://hotmart.com/pt-br/marketplace',
    access: 'pagina_publica',
    use: 'Infoprodutos brasileiros, categorias, preços e páginas de venda',
    howTo: '`me browse` no marketplace e nas páginas de venda públicas.',
    officialApi: 'API só para dados da própria conta (Etapa 05)',
    notes: 'Temperatura e vendas não são públicas: não inventar.',
  },
  {
    id: 'reddit',
    name: 'Reddit',
    url: 'https://www.reddit.com/',
    access: 'assistida',
    use: 'Dores, reclamações e linguagem do público em subreddits de nicho',
    howTo: 'WebSearch com site:reddit.com e leitura pontual de threads no navegador.',
    officialApi: 'Data API (OAuth; uso comercial exige acordo com o Reddit) — pendente',
    notes: 'Endpoints .json sem autenticação não são usados (termos e limites).',
  },
  {
    id: 'g2',
    name: 'G2',
    url: 'https://www.g2.com/',
    access: 'assistida',
    use: 'Avaliações de software B2B, prós e contras, alternativas',
    howTo: 'WebSearch com site:g2.com; se a página pedir verificação, parar e registrar.',
    officialApi: 'API para clientes G2 — pendente',
    notes: 'Proteção anti-robô frequente.',
  },
  {
    id: 'capterra',
    name: 'Capterra',
    url: 'https://www.capterra.com/',
    access: 'assistida',
    use: 'Avaliações de software, reclamações recorrentes',
    howTo: 'WebSearch com site:capterra.com; leitura pontual.',
    officialApi: null,
    notes: 'Proteção anti-robô frequente.',
  },
  {
    id: 'indie-hackers',
    name: 'Indie Hackers',
    url: 'https://www.indiehackers.com/',
    access: 'pagina_publica',
    use: 'Produtos de fundadores solo, receita declarada (autodeclarada = indício)',
    howTo: '`me browse` em posts e produtos; WebSearch com site:indiehackers.com.',
    officialApi: null,
    notes: 'Receita declarada não é auditada: registrar como indício.',
  },
  {
    id: 'hacker-news',
    name: 'Hacker News',
    url: 'https://news.ycombinator.com/',
    access: 'api_publica',
    use: 'Show HN, Ask HN, discussões e dores de desenvolvedores',
    howTo: '`me research hn "termo"` (API de busca da Algolia, oficial e aberta).',
    officialApi: 'https://hn.algolia.com/api',
    notes: '',
  },
  {
    id: 'app-store',
    name: 'App Store',
    url: 'https://apps.apple.com/',
    access: 'api_publica',
    use: 'Apps por termo, preço, nota, quantidade de avaliações e reclamações recentes',
    howTo:
      '`me research appstore "termo"` e `me research reviews <id>` (iTunes Search API e RSS de avaliações).',
    officialApi: 'https://performance-partners.apple.com/search-api',
    notes:
      'Limite aproximado de 20 chamadas por minuto. O RSS de avaliações é intermitente: em 2026-12-13 devolveu 50 avaliações do Organizze e veio vazio para o Mobills: trate `reviews` vazio como "fonte indisponível", não como "sem reclamações"; leia avaliações na página pública do app (`me browse`).',
  },
  {
    id: 'google-play',
    name: 'Google Play',
    url: 'https://play.google.com/store/apps',
    access: 'pagina_publica',
    use: 'Apps, notas, número de downloads (faixa) e avaliações',
    howTo: '`me browse` na página do app; raspadores não oficiais rejeitados.',
    officialApi: 'Sem API pública de busca (a API oficial é só para o próprio app)',
    notes: '',
  },
  {
    id: 'marketplaces-digitais',
    name: 'Outros marketplaces (Kiwify, Eduzz, Etsy digital, Creative Market, ThemeForest)',
    url: 'https://www.etsy.com/c/digital',
    access: 'pagina_publica',
    use: 'Preços e formatos de produtos digitais',
    howTo: 'WebSearch + `me browse` pontual; registrar fonte e data.',
    officialApi: null,
    notes: '',
  },
];

const UA = 'MoneyEngine-research/0.4 (uso interno, baixo volume)';

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
  if (!res.ok) throw new ValidationError(`Fonte respondeu ${res.status}: ${new URL(url).host}`);
  return res.json();
}

export interface HnHit {
  title: string;
  url: string | null;
  hnUrl: string;
  points: number;
  comments: number;
  createdAt: string;
}

/** Busca no Hacker News (Algolia, API oficial). `tags`: story, show_hn, ask_hn, comment. */
export async function hackerNewsSearch(
  query: string,
  opts: { tags?: string; limit?: number; byDate?: boolean } = {},
): Promise<HnHit[]> {
  if (!query.trim()) throw new ValidationError('hn: termo vazio');
  const base = opts.byDate ? 'search_by_date' : 'search';
  const u = new URL(`https://hn.algolia.com/api/v1/${base}`);
  u.searchParams.set('query', query);
  u.searchParams.set('tags', opts.tags ?? 'story');
  u.searchParams.set('hitsPerPage', String(Math.min(opts.limit ?? 20, 50)));
  const data = (await getJson(u.toString())) as { hits: Record<string, unknown>[] };
  return data.hits.map((h) => ({
    title: String(h.title ?? h.story_title ?? ''),
    url: (h.url as string | null) ?? null,
    hnUrl: `https://news.ycombinator.com/item?id=${h.objectID}`,
    points: Number(h.points ?? 0),
    comments: Number(h.num_comments ?? 0),
    createdAt: String(h.created_at ?? ''),
  }));
}

export interface AppStoreApp {
  id: number;
  name: string;
  seller: string;
  price: number;
  currency: string;
  rating: number | null;
  ratingCount: number;
  genre: string;
  url: string;
  released: string;
  updated: string;
}

/** Busca apps na App Store (iTunes Search API, oficial e aberta). */
export async function appStoreSearch(
  term: string,
  opts: { country?: string; limit?: number } = {},
): Promise<AppStoreApp[]> {
  if (!term.trim()) throw new ValidationError('appstore: termo vazio');
  const u = new URL('https://itunes.apple.com/search');
  u.searchParams.set('term', term);
  u.searchParams.set('entity', 'software');
  u.searchParams.set('country', (opts.country ?? 'br').toLowerCase());
  u.searchParams.set('limit', String(Math.min(opts.limit ?? 20, 50)));
  const data = (await getJson(u.toString())) as { results: Record<string, unknown>[] };
  return data.results.map((r) => ({
    id: Number(r.trackId),
    name: String(r.trackName),
    seller: String(r.sellerName ?? ''),
    price: Number(r.price ?? 0),
    currency: String(r.currency ?? ''),
    rating: typeof r.averageUserRating === 'number' ? Math.round(r.averageUserRating * 100) / 100 : null,
    ratingCount: Number(r.userRatingCount ?? 0),
    genre: String(r.primaryGenreName ?? ''),
    url: String(r.trackViewUrl ?? ''),
    released: String(r.releaseDate ?? ''),
    updated: String(r.currentVersionReleaseDate ?? ''),
  }));
}

export interface AppReview {
  rating: number;
  title: string;
  text: string;
  version: string;
  updated: string;
}

/** Avaliações recentes de um app (feed RSS público da Apple). Útil para mapear reclamações. */
export async function appStoreReviews(appId: number, country = 'br'): Promise<AppReview[]> {
  if (!Number.isInteger(appId) || appId <= 0) throw new ValidationError('reviews: id inválido');
  const url = `https://itunes.apple.com/${country.toLowerCase()}/rss/customerreviews/id=${appId}/sortBy=mostRecent/json`;
  const data = (await getJson(url)) as { feed?: { entry?: Record<string, { label?: string }>[] } };
  const entries = data.feed?.entry ?? [];
  return entries
    .filter((e) => e['im:rating'])
    .map((e) => ({
      rating: Number(e['im:rating']?.label ?? 0),
      title: String(e.title?.label ?? ''),
      text: String(e.content?.label ?? ''),
      version: String(e['im:version']?.label ?? ''),
      updated: String(e.updated?.label ?? ''),
    }));
}

/** Resumo de reclamações: distribuição de notas e avaliações de 1–2 estrelas. */
export function complaintSummary(reviews: AppReview[]) {
  const dist = [1, 2, 3, 4, 5].map((n) => ({
    stars: n,
    count: reviews.filter((r) => r.rating === n).length,
  }));
  const negative = reviews.filter((r) => r.rating <= 2);
  return {
    total: reviews.length,
    distribution: dist,
    negativeShareBps: reviews.length ? Math.round((negative.length * 10_000) / reviews.length) : null,
    negative: negative.map((r) => ({ rating: r.rating, title: r.title, text: r.text.slice(0, 400) })),
  };
}
