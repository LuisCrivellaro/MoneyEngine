import fs from 'node:fs';
import path from 'node:path';
import { ValidationError } from '../../shared/src/index.ts';

/**
 * Navegador local para pesquisa, capturas, criativos e auditoria.
 * Usa o Microsoft Edge já instalado (playwright-core, sem baixar navegador) ou o caminho em
 * MONEYENGINE_BROWSER_PATH. Sem login, sem cookies do usuário (perfil temporário) e sem burlar
 * captcha: se a página pedir verificação humana, a leitura para e devolve `blocked`.
 */

type PwBrowser = import('playwright-core').Browser;
type PwPage = import('playwright-core').Page;

const BLOCK_PATTERNS = [
  /captcha/i,
  /verify (that )?you are (a )?human/i,
  /are you a robot/i,
  /just a moment\.\.\./i,
  /unusual traffic/i,
  /access denied/i,
  /confirme que você é humano/i,
];

export function detectBlock(text: string): string | null {
  for (const p of BLOCK_PATTERNS) if (p.test(text)) return `verificação/bloqueio detectado (${p.source})`;
  return null;
}

export function assertHttpUrl(url: string): URL {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new ValidationError(`URL inválida: ${url}`);
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:')
    throw new ValidationError(`Só http/https: ${u.protocol}`);
  if (isPrivateHost(u.hostname))
    throw new ValidationError(`Endereço local ou de rede interna não é permitido: ${u.hostname}`);
  return u;
}

/**
 * Bloqueia SSRF: uma URL vinda de conteúdo externo não pode levar o navegador à máquina local,
 * à rede interna ou a metadados de nuvem. (Nomes que resolvem para IP interno não são cobertos.)
 */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal'))
    return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  if (h.includes(':'))
    return h === '::' || h === '::1' || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || h.startsWith('::ffff:');
  return false;
}

export async function launchBrowser(): Promise<PwBrowser> {
  const { chromium } = await import('playwright-core');
  const exe = process.env.MONEYENGINE_BROWSER_PATH;
  try {
    return exe
      ? await chromium.launch({ executablePath: exe, headless: true })
      : await chromium.launch({ channel: 'msedge', headless: true });
  } catch (err) {
    throw new ValidationError(
      `Navegador indisponível (Edge ou MONEYENGINE_BROWSER_PATH): ${(err as Error).message.split('\n')[0]}`,
    );
  }
}

export async function withPage<T>(
  fn: (page: PwPage) => Promise<T>,
  viewport = { width: 1366, height: 900 },
): Promise<T> {
  const browser = await launchBrowser();
  try {
    const ctx = await browser.newContext({ viewport, locale: 'pt-BR', acceptDownloads: false });
    const page = await ctx.newPage();
    page.setDefaultTimeout(30_000);
    return await fn(page);
  } finally {
    await browser.close();
  }
}

export interface PageReading {
  url: string;
  finalUrl: string;
  status: number | null;
  title: string;
  text: string;
  links: { text: string; href: string }[];
  blocked: string | null;
  capturedAt: string;
  screenshot: string | null;
}

/** Lê uma página pública: título, texto visível (limitado), links e captura opcional. */
export async function readPage(
  url: string,
  opts: { maxChars?: number; maxLinks?: number; screenshot?: string; fullPage?: boolean } = {},
): Promise<PageReading> {
  assertHttpUrl(url);
  return withPage(async (page) => {
    const res = await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
    const title = await page.title();
    const text = ((await page.evaluate('document.body ? document.body.innerText : ""')) as string)
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    const links = (await page.evaluate(
      `Array.from(document.querySelectorAll('a[href]')).map(a => ({ text: (a.innerText || '').trim().slice(0, 120), href: a.href })).filter(l => l.href.startsWith('http'))`,
    )) as { text: string; href: string }[];
    let shot: string | null = null;
    if (opts.screenshot) {
      fs.mkdirSync(path.dirname(opts.screenshot), { recursive: true });
      await page.screenshot({ path: opts.screenshot, fullPage: opts.fullPage ?? false });
      shot = opts.screenshot;
    }
    return {
      url,
      finalUrl: page.url(),
      status: res?.status() ?? null,
      title,
      text: text.slice(0, opts.maxChars ?? 20_000),
      links: links.slice(0, opts.maxLinks ?? 60),
      blocked: detectBlock(`${title}\n${text.slice(0, 3_000)}`),
      capturedAt: new Date().toISOString(),
      screenshot: shot,
    };
  });
}

/** Renderiza HTML (criativo, mockup, página de teste) em PNG no tamanho exato. */
export async function renderHtmlToPng(
  html: string,
  out: string,
  size: { width: number; height: number },
): Promise<string> {
  return withPage(async (page) => {
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate('document.fonts ? document.fonts.ready : null');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out, clip: { x: 0, y: 0, ...size } });
    return out;
  }, size);
}
