import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { ValidationError } from '../../shared/src/errors.ts';
import { buildManifest, buildServiceWorker, type PwaConfig } from './pwa.ts';

/**
 * Build estático de um produto da fábrica, sem bundler e sem dependências: segue os imports a
 * partir da entrada, tira os tipos com o próprio Node (`stripTypeScriptTypes`), troca `.ts` por
 * `.js` nos imports relativos e grava tudo em `outDir`, preservando os caminhos relativos ao
 * repositório. Depois copia `public/` e gera manifesto e service worker (se houver `pwa`).
 * Só código de navegador: import de `node:` ou de pacote npm é recusado.
 *
 * Arquivo só para o Node (usa fs); não é exportado pelo índice do navegador.
 */

export interface StaticBuildInput {
  /** Raiz do repositório. */
  rootDir: string;
  /** Entrada do app, relativa à raiz (ex.: products/x/src/main.ts). */
  entry: string;
  /** Pastas (relativas à raiz) de onde o app pode importar código. */
  allowedDirs: string[];
  /** Pasta com index.html, ícones e CSS (copiada para a raiz do build). */
  publicDir?: string;
  /**
   * Arquivos avulsos (relativos à raiz) copiados para o build, ex.: tokens do design. Origem e
   * destino não podem sair do repositório nem do build.
   */
  copy?: { from: string; to: string }[];
  outDir: string;
  /** Versão do cache do service worker (ex.: hash curto do commit). */
  version: string;
  /**
   * Troca de módulo no build (caminho relativo à raiz → arquivo que entra no lugar), com a mesma saída.
   * Uso: config de produção do app (chave pública e suporte de produção) sem editar o config de teste.
   */
  substitute?: Record<string, string>;
  pwa?: PwaConfig;
}

export interface StaticBuildResult {
  modules: string[];
  files: string[];
  entryUrl: string;
}

const IMPORT_RE =
  /(\bimport\s*(?:[\s\S]*?\sfrom\s*)?|\bexport\s+(?:\*|\{[\s\S]*?\})\s*from\s*)(['"])([^'"]+)\2/g;

function strip(code: string): string {
  const prev = process.emitWarning;
  // A função ainda é marcada como experimental no Node 24; o aviso não interessa no build.
  process.emitWarning = () => {};
  try {
    return stripTypeScriptTypes(code, { mode: 'strip' });
  } finally {
    process.emitWarning = prev;
  }
}

const toPosix = (p: string) => p.split(path.sep).join('/');

export function buildStatic(i: StaticBuildInput): StaticBuildResult {
  const root = path.resolve(i.rootDir);
  const out = path.resolve(i.outDir);
  const allowed = i.allowedDirs.map((d) => path.resolve(root, d) + path.sep);
  const inAllowed = (abs: string) => allowed.some((d) => abs.startsWith(d));
  if (!out.startsWith(root + path.sep)) throw new ValidationError('build: outDir fora do repositório');

  const seen = new Set<string>();
  const queue = [path.resolve(root, i.entry)];
  const modules: string[] = [];
  fs.rmSync(out, { recursive: true, force: true });

  while (queue.length) {
    const abs = queue.shift() as string;
    if (seen.has(abs)) continue;
    seen.add(abs);
    if (!inAllowed(abs))
      throw new ValidationError(
        `build: import fora das pastas permitidas: ${toPosix(path.relative(root, abs))}`,
      );
    if (!abs.endsWith('.ts') || !fs.existsSync(abs))
      throw new ValidationError(`build: módulo não encontrado: ${toPosix(path.relative(root, abs))}`);
    const swap = i.substitute?.[toPosix(path.relative(root, abs))];
    if (swap && (!inAllowed(path.resolve(root, swap)) || !fs.existsSync(path.resolve(root, swap))))
      throw new ValidationError(`build: substituto fora das pastas permitidas ou ausente: ${swap}`);
    const src = fs.readFileSync(swap ? path.resolve(root, swap) : abs, 'utf8');
    const js = strip(src).replace(IMPORT_RE, (_full, head: string, q: string, spec: string) => {
      if (spec.startsWith('node:') || !spec.startsWith('.'))
        throw new ValidationError(
          `build: import não permitido no navegador ("${spec}") em ${path.basename(abs)}`,
        );
      const target = path.resolve(path.dirname(abs), spec);
      queue.push(target);
      return `${head}${q}${spec.replace(/\.ts$/, '.js')}${q}`;
    });
    const rel = path.relative(root, abs).replace(/\.ts$/, '.js');
    const dest = path.join(out, 'app', rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, js);
    modules.push(toPosix(rel));
  }

  if (i.publicDir) {
    const pub = path.resolve(root, i.publicDir);
    if (!fs.existsSync(pub)) throw new ValidationError(`build: publicDir não existe: ${i.publicDir}`);
    fs.cpSync(pub, out, { recursive: true });
  }

  for (const c of i.copy ?? []) {
    const from = path.resolve(root, c.from);
    const to = path.resolve(out, c.to);
    if (!from.startsWith(root + path.sep) || !to.startsWith(out + path.sep))
      throw new ValidationError(`build: cópia fora do repositório ou do build: ${c.from} -> ${c.to}`);
    if (!fs.existsSync(from) || !fs.statSync(from).isFile())
      throw new ValidationError(`build: arquivo para copiar não existe: ${c.from}`);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }

  const entryUrl = `./app/${toPosix(path.relative(root, path.resolve(root, i.entry))).replace(/\.ts$/, '.js')}`;
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else files.push(`./${toPosix(path.relative(out, p))}`);
    }
  };
  walk(out);

  if (i.pwa) {
    // Manifesto apontando para ícone que não existe deixa o app sem instalação, sem erro visível.
    const missing = [...new Set(i.pwa.icons.map((x) => x.src))].filter((src) => !files.includes(`./${src}`));
    if (missing.length)
      throw new ValidationError(
        `Ícones do manifesto ausentes no build: ${missing.join(', ')}. Gere com: me products icons <slug>`,
      );
    fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify(buildManifest(i.pwa), null, 2));
    // revoked.json fica fora do pré-cache: a lista de cancelamentos vem sempre da rede.
    const shell = [
      './',
      ...files.filter((f) => f !== './index.html' && !f.endsWith('/revoked.json')),
      './manifest.webmanifest',
    ];
    fs.writeFileSync(path.join(out, 'sw.js'), buildServiceWorker(i.pwa.id, i.version, shell));
    files.push('./manifest.webmanifest', './sw.js');
  }
  return { modules, files: files.sort(), entryUrl };
}
