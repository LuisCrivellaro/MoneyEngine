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

/**
 * Código do service worker. `version` deve mudar a cada publicação (ex.: hash do build);
 * `files` são caminhos relativos ao escopo, incluindo "./" (index).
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
  e.respondWith(
    caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then(
      (hit) => hit || fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('./') : Response.error())),
    ),
  );
});
`;
}
