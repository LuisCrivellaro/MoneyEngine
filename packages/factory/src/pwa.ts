import { ValidationError } from '../../shared/src/errors.ts';

/**
 * Casca PWA: manifesto e service worker gerados a partir de uma lista de arquivos.
 * O service worker guarda o app inteiro em cache (funciona offline) e troca de versão de forma
 * atômica: o cache novo só substitui o antigo depois de baixado por completo.
 * Dados do cliente nunca passam pelo service worker (ficam no IndexedDB).
 */

export interface PwaConfig {
  /** Slug do produto (vira prefixo do cache). */
  id: string;
  name: string;
  shortName: string;
  description: string;
  lang: string;
  themeColor: string;
  backgroundColor: string;
  /** Ícones já gerados (png 192 e 512 são o mínimo para instalar). */
  icons: { src: string; sizes: string; type: string; purpose?: string }[];
}

const COLOR = /^#[0-9a-fA-F]{6}$/;

export function buildManifest(c: PwaConfig): Record<string, unknown> {
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(c.id)) throw new ValidationError('pwa: id é o slug do produto');
  if (!c.name || c.shortName.length === 0 || c.shortName.length > 12)
    throw new ValidationError('pwa: name obrigatório e shortName com até 12 caracteres');
  if (!COLOR.test(c.themeColor) || !COLOR.test(c.backgroundColor))
    throw new ValidationError('pwa: cores em #rrggbb');
  const sizes = new Set(c.icons.map((i) => i.sizes));
  if (!sizes.has('192x192') || !sizes.has('512x512'))
    throw new ValidationError('pwa: ícones 192x192 e 512x512 são obrigatórios para instalar');
  return {
    id: `./?app=${c.id}`,
    name: c.name,
    short_name: c.shortName,
    description: c.description,
    lang: c.lang,
    start_url: './',
    scope: './',
    display: 'standalone',
    theme_color: c.themeColor,
    background_color: c.backgroundColor,
    icons: c.icons,
  };
}

export interface IconJob {
  /** Nome do arquivo de saída (relativo à pasta public do produto). */
  file: string;
  size: number;
  /** Página mínima que desenha o SVG no tamanho exato, para um navegador sem janela fotografar. */
  html: string;
}

/**
 * Plano para gerar os PNGs do manifesto a partir de um SVG quadrado.
 * Só aceita SVG (sem script nem referência externa) e ícones PNG quadrados com nome simples.
 */
export function iconJobs(svg: string, icons: PwaConfig['icons']): IconJob[] {
  if (!/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(svg)) throw new ValidationError('ícone: o arquivo não é SVG');
  if (/<script|\bon[a-z]+\s*=|(?:href|src)\s*=\s*["'](?!#)/i.test(svg))
    throw new ValidationError('ícone: SVG com script ou referência externa');
  const out = new Map<string, IconJob>();
  for (const i of icons) {
    if (i.type !== 'image/png') continue;
    const m = /^(\d{2,4})x(\d{2,4})$/.exec(i.sizes);
    if (!m || m[1] !== m[2]) throw new ValidationError(`ícone: tamanho inválido ${i.sizes}`);
    if (!/^[a-z0-9][a-z0-9._-]*\.png$/i.test(i.src))
      throw new ValidationError(`ícone: nome inválido ${i.src}`);
    const size = Number(m[1]);
    const prev = out.get(i.src);
    if (prev && prev.size !== size) throw new ValidationError(`ícone: ${i.src} com dois tamanhos`);
    const data = Buffer.from(svg, 'utf8').toString('base64');
    out.set(i.src, {
      file: i.src,
      size,
      html: `<!doctype html><html><body style="margin:0"><img alt="" width="${size}" height="${size}" style="display:block" src="data:image/svg+xml;base64,${data}"></body></html>`,
    });
  }
  return [...out.values()];
}

/**
 * Código do service worker. `version` deve mudar a cada publicação (ex.: hash do build);
 * `files` são caminhos relativos ao escopo, incluindo "./" (index).
 * Arquivos do app: cache primeiro. Pedido com `cache: 'no-store' | 'no-cache' | 'reload'`: rede primeiro.
 * A versão nova fica esperando até o app mandar 'skip-waiting' (ver `registerServiceWorker`).
 */
export function buildServiceWorker(id: string, version: string, files: string[]): string {
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(id)) throw new ValidationError('sw: id é o slug do produto');
  if (!/^[A-Za-z0-9._-]{1,40}$/.test(version)) throw new ValidationError('sw: versão inválida');
  if (files.length === 0) throw new ValidationError('sw: lista de arquivos vazia');
  for (const f of files)
    if (!/^\.\/[A-Za-z0-9._/-]*$/.test(f) || f.includes('..'))
      throw new ValidationError(`sw: caminho inválido ${f}`);
  const cache = `${id}-${version}`;
  return `// Gerado por packages/factory/src/pwa.ts. Não editar à mão.
const CACHE = ${JSON.stringify(cache)};
const PREFIX = ${JSON.stringify(`${id}-`)};
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});
self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Pedido explícito de dado fresco (ex.: lista de licenças canceladas): rede primeiro, cache se offline.
  if (req.cache === 'no-store' || req.cache === 'reload' || req.cache === 'no-cache') {
    e.respondWith(fetch(req).catch(() => caches.match(req).then((hit) => hit || Response.error())));
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then(
      (hit) => hit || fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('./') : Response.error())),
    ),
  );
});
`;
}
