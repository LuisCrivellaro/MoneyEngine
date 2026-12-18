import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { HOTMART_TOKEN_HEADER } from '../../commerce/src/hotmart.ts';
import { verifyWebhookToken } from '../../commerce/src/index.ts';
import type { LedgerEntry } from '../../finance/src/index.ts';
import { ProbeUnavailable, runProbe } from '../../integrations/src/probes.ts';
import type { CheckRecord } from '../../integrations/src/registry.ts';
import type { IntegrationSettings } from '../../integrations/src/settings.ts';
import type { MarketingStore } from '../../marketing/src/store.ts';
import { ValidationError } from '../../shared/src/index.ts';
import * as admin from './admin.ts';
import { ASSET_TYPES, adsCenter, adsPost, creativeFilePath } from './admin-ads.ts';
import {
  checkAdminToken,
  clearCookie,
  consumeLoginToken,
  createLoginToken,
  createSession,
  destroySession,
  loginTokenUsable,
  parseCookies,
  purgeExpired,
  RateLimiter,
  readSession,
  SESSION_COOKIE,
  type Session,
  sameToken,
  sessionCookie,
} from './auth.ts';
import type { Catalog, ProductCommerce } from './catalog.ts';
import { type DeliveryOptions, revokedList, runDeliveries } from './deliveries.ts';
import { queueEmail, unsubscribe } from './emails.ts';
import {
  adminGrant,
  type EngineContext,
  ingestSaleEvent,
  purgeOldFailures,
  recordFailure,
  track,
} from './engine.ts';
import { normalizeEmail, parseHotmartSale } from './hotmart-sales.ts';
import { CSP, html, money, type Raw, SECURITY_HEADERS } from './html.ts';
import { recordCheck, recordWebhookEvidence } from './integrations.ts';
import { homePage, loginPage, page, productDocsPage } from './member.ts';
import { loadSalesPage, pageAssets, renderSalesPage } from './pages.ts';
import { productMaps, type SimEvent, simulateHotmart } from './simulator.ts';
import type { Env, SalesDb } from './store.ts';
import { addTicketNote, createTicket } from './support.ts';
import { checkoutRedirect, parseTrackingBody, SAFE_UTM } from './tracking.ts';

/**
 * Servidor local de vendas: páginas de venda, checkout (teste: simulado; produção: redireciona
 * para a Hotmart), webhook, área do cliente e Command Center. Escuta só em 127.0.0.1 nesta
 * etapa. Em produção (Etapa 09+) roda atrás de HTTPS; o desenho não muda.
 */

export interface SalesServerOptions {
  rootDir: string;
  dataDir: string;
  db: SalesDb;
  catalog: Catalog;
  environment: Env;
  baseUrl: string;
  /** Token local de teste (simulador) no cabeçalho X-HOTMART-HOTTOK. null = sem token local. */
  hotmartToken: string | null;
  /**
   * Hottok real da Hotmart (HOTMART_WEBHOOK_HOTTOK). O primeiro evento aceito com ele vira
   * evidência na central de integrações. Sem nenhum dos dois tokens, o webhook fica desligado (503).
   */
  hotmartRealToken?: string | null;
  /**
   * Atrás do proxy HTTPS da hospedagem todo pedido chega do IP do proxy. Com `clientIpHeader`, o IP do
   * visitante vem do cabeçalho que a PRÓPRIA hospedagem grava (Fly.io: fly-client-ip; Railway:
   * x-real-ip), para que o limite de tentativas seja por visitante e não para todos juntos. Nunca
   * x-forwarded-for, que o visitante consegue preencher (e cujo último item, na Fly.io, é o IP do app).
   */
  clientIpHeader?: string;
  /** Ativação das integrações (configs/integrations.json). */
  integrationSettings?: IntegrationSettings;
  /** Variáveis de ambiente para a central (só nomes presentes são mostrados). */
  processEnv?: NodeJS.ProcessEnv;
  /** Teste de conexão (padrão: runProbe com a raiz do projeto). Injetável nos testes. */
  probe?: (id: string) => Promise<CheckRecord>;
  delivery: DeliveryOptions;
  ops?: () => admin.OpsSnapshot | null;
  /** Banco de marketing (Etapa 10) para a central de anúncios. */
  marketing?: MarketingStore | null;
  extraLedger?: () => LedgerEntry[];
  log?: (line: string) => void;
  now?: () => Date;
}

const ASSETS = path.join(import.meta.dirname, '..', 'assets');
/** Política do app entregue: a mesma do index.html do app (blob: para imagens geradas, worker próprio). */
const APP_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.html': 'text/html; charset=utf-8',
  '.zip': 'application/zip',
  '.pdf': 'application/pdf',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** IP do visitante: o cabeçalho gravado pela hospedagem, quando configurado e válido; senão o socket. */
export function clientIp(req: http.IncomingMessage, header?: string): string {
  if (header) {
    const raw = req.headers[header.toLowerCase()];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
    if (value && /^[0-9a-fA-F:.]{2,45}$/.test(value)) return value;
  }
  return req.socket.remoteAddress ?? 'local';
}

export function createSalesServer(o: SalesServerOptions) {
  const now = () => o.now?.() ?? new Date();
  const ctx: EngineContext = {
    db: o.db,
    catalog: o.catalog,
    environment: o.environment,
    memberUrl: `${o.baseUrl}/conta`,
    now,
    conversions: [
      ...(o.integrationSettings?.ga4.enabled ? (['ga4'] as const) : []),
      ...(o.integrationSettings?.['meta-pixel'].enabled ? (['meta-pixel'] as const) : []),
    ],
  };
  const secure = o.baseUrl.startsWith('https://');
  // Com HTTPS, o navegador passa a recusar a versão sem criptografia do endereço (HSTS).
  const baseHeaders: Record<string, string> = secure
    ? { ...SECURITY_HEADERS, 'Strict-Transport-Security': 'max-age=31536000' }
    : SECURITY_HEADERS;
  const origin = new URL(o.baseUrl).origin;
  const appIds = new Set(
    o.catalog.products
      .filter((x) => x.delivery.kind === 'license' && x.delivery.appId)
      .map((x) => x.delivery.appId as string),
  );
  const limits = {
    memberLogin: new RateLimiter(20, 15 * 60_000),
    memberLoginEmail: new RateLimiter(5, 15 * 60_000),
    adminLogin: new RateLimiter(5, 15 * 60_000),
    webhook: new RateLimiter(120, 60_000),
    track: new RateLimiter(120, 60_000),
    checkout: new RateLimiter(20, 60_000),
    checkoutView: new RateLimiter(60, 60_000),
    support: new RateLimiter(5, 60 * 60_000),
    unsubscribe: new RateLimiter(30, 15 * 60_000),
    integrationProbe: new RateLimiter(10, 60_000),
  };
  const maps = () => productMaps(o.catalog.products);
  const log = o.log ?? (() => {});

  async function processWebhook(headers: Record<string, string | undefined>, body: string) {
    const real = o.hotmartRealToken || null;
    if (!o.hotmartToken && !real) throw new HttpError(503, 'webhook não configurado neste ambiente');
    const given = headers[HOTMART_TOKEN_HEADER];
    const isReal = !!real && verifyWebhookToken(given, real);
    if (!isReal && !(o.hotmartToken && verifyWebhookToken(given, o.hotmartToken)))
      throw new HttpError(401, 'token inválido');

    let ev: ReturnType<typeof parseHotmartSale>;
    try {
      ev = parseHotmartSale(body, maps());
    } catch (e) {
      recordFailure(
        o.db,
        'webhook',
        crypto.createHash('sha256').update(body).digest('hex').slice(0, 32),
        (e as Error).message,
        body,
      );
      throw new HttpError(422, (e as Error).message);
    }
    if ('ignored' in ev) return { ignored: ev.ignored };
    let r: ReturnType<typeof ingestSaleEvent>;
    try {
      r = ingestSaleEvent(ctx, ev, body);
      if (isReal) recordWebhookEvidence(o.db, o.environment, now().toISOString());
    } catch (e) {
      recordFailure(o.db, 'webhook', `${ev.provider}:${ev.eventId}`, (e as Error).message, body);
      throw e instanceof ValidationError
        ? new HttpError(422, e.message)
        : new HttpError(500, 'falha ao processar');
    }
    try {
      await runDeliveries(ctx, o.delivery);
    } catch (e) {
      log(`entrega: ${(e as Error).message}`);
    }
    return r;
  }

  async function reprocess(actor: string) {
    const discarded = purgeOldFailures(o.db, now());
    if (discarded) o.db.audit(actor, 'failures_discarded', null, `${discarded} falha(s) com mais de 30 dias`);
    const open = o.db.all<{ id: string; kind: string; body: string | null }>(
      "SELECT id, kind, body FROM failures WHERE status = 'open'",
    );
    let ok = 0;
    for (const f of open) {
      if (f.kind !== 'webhook' || !f.body) continue;
      try {
        const ev = parseHotmartSale(f.body, maps());
        if (!('ignored' in ev)) ingestSaleEvent(ctx, ev, f.body);
        o.db.run(
          "UPDATE failures SET status = 'resolved', body = NULL, updated_at = ? WHERE id = ?",
          now().toISOString(),
          f.id,
        );
        ok++;
      } catch (e) {
        o.db.run(
          'UPDATE failures SET attempts = attempts + 1, error = ?, updated_at = ? WHERE id = ?',
          (e as Error).message.slice(0, 300),
          now().toISOString(),
          f.id,
        );
      }
    }
    // Entregas que esgotaram as tentativas voltam para a fila (decisão registrada na auditoria).
    o.db.run("UPDATE deliveries SET attempts = 0 WHERE status = 'failed'");
    const d = await runDeliveries(ctx, o.delivery);
    o.db.audit(actor, 'reprocess', null, `webhooks ok ${ok}; entregas ${JSON.stringify(d)}`);
    return { webhooks: ok, deliveries: d };
  }

  // Nenhum erro pode escapar do handler: rejeição sem tratamento derruba o processo (S01).
  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      log(`erro fora do tratamento ${req.method}: ${(e as Error).message}`);
      try {
        if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end();
      } catch {
        res.destroy();
      }
    });
  });

  async function handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<unknown> {
    const started = Date.now();
    let url: URL;
    try {
      url = new URL(req.url ?? '/', origin);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', ...baseHeaders });
      res.end('requisição inválida');
      return;
    }
    const ip = clientIp(req, o.clientIpHeader);
    const send = (
      status: number,
      body: string | Buffer,
      type = 'text/html; charset=utf-8',
      extra: Record<string, string | string[]> = {},
    ) => {
      res.writeHead(status, {
        ...baseHeaders,
        'Content-Security-Policy': CSP,
        'Content-Type': type,
        'Cache-Control': 'no-store',
        ...extra,
      });
      res.end(body);
    };
    const redirect = (to: string, extra: Record<string, string | string[]> = {}) =>
      send(303, '', 'text/plain', { Location: to, ...extra });
    const readBody = (max: number) =>
      new Promise<string>((resolve, reject) => {
        let size = 0;
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => {
          size += c.length;
          if (size > max) {
            // Descarta o resto sem guardar; corta a conexão só se for absurdamente grande.
            reject(new HttpError(413, 'corpo grande demais'));
            if (size > max * 8) req.destroy();
          } else chunks.push(c);
        });
        req.on('end', () =>
          size > max
            ? reject(new HttpError(413, 'corpo grande demais'))
            : resolve(Buffer.concat(chunks).toString('utf8')),
        );
        req.on('error', reject);
      });
    const form = async () => new URLSearchParams(await readBody(16 * 1024));
    const cookies = parseCookies(req.headers.cookie);
    const session = (): Session | null => readSession(o.db, cookies[SESSION_COOKIE], now());
    const requireSameOrigin = () => {
      const h = req.headers.origin;
      if (h && h !== origin) throw new HttpError(403, 'origem não permitida');
    };
    const requireCsrf = (s: Session, f: URLSearchParams) => {
      if (!sameToken(f.get('csrf') ?? '', s.csrf))
        throw new HttpError(403, 'formulário expirado: recarregue a página');
    };
    const product = (id: string): ProductCommerce => {
      const p = o.catalog.products.find((x) => x.productId === id);
      if (!p || (o.environment === 'producao' && p.status !== 'published'))
        throw new HttpError(404, 'produto não encontrado');
      return p;
    };
    const serveFile = (file: string, download = false, opts: { csp?: string; cache?: string } = {}) => {
      if (!fs.existsSync(file) || !fs.statSync(file).isFile())
        throw new HttpError(404, 'arquivo não encontrado');
      const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
      const size = fs.statSync(file).size;
      const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
      const base: Record<string, string> = {
        ...baseHeaders,
        'Content-Security-Policy': opts.csp ?? CSP,
        'Content-Type': type,
        'Accept-Ranges': 'bytes',
        'Cache-Control': opts.cache ?? (download ? 'no-store' : 'public, max-age=300'),
      };
      if (download)
        base['Content-Disposition'] =
          `attachment; filename="${path.basename(file).replace(/[^\w.-]/g, '_')}"`;
      if (range && (range[1] || range[2])) {
        const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        if (start > end || start >= size) {
          res.writeHead(416, { ...base, 'Content-Range': `bytes */${size}` });
          return res.end();
        }
        res.writeHead(206, {
          ...base,
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Content-Length': String(end - start + 1),
        });
        pipeline(fs.createReadStream(file, { start, end }), res, () => {});
        return;
      }
      res.writeHead(200, { ...base, 'Content-Length': String(size) });
      // pipeline fecha a resposta se o arquivo sumir no meio da leitura (S09).
      pipeline(fs.createReadStream(file), res, () => {});
    };

    try {
      const p = url.pathname;
      const m = (re: RegExp) => p.match(re);
      let mm: RegExpMatchArray | null;

      const revocationPath = /^\/apps\/([a-z0-9-]+)\/revoked\.json$/.exec(p);
      if (
        req.method === 'GET' &&
        revocationPath &&
        o.catalog.products.some((x) => x.delivery.appId === revocationPath[1])
      ) {
        res.setHeader('Cache-Control', 'no-store');
        return send(200, JSON.stringify(revokedList(ctx, revocationPath[1] as string)), 'application/json');
      }
      // ---------- app entregue (PWA) no mesmo endereço: ./revoked.json acima fica no lugar certo ----------
      const appPath = /^\/apps\/([a-z0-9-]+)(\/.*)?$/.exec(p);
      if (req.method === 'GET' && appPath && appIds.has(appPath[1] as string)) {
        const id = appPath[1] as string;
        if (!appPath[2]) return redirect(`/apps/${id}/`);
        const rel = (appPath[2] as string).slice(1) || 'index.html';
        if (!/^[\w./-]{1,200}$/.test(rel) || rel.split('/').some((s) => !s || s.startsWith('.')))
          throw new HttpError(404, 'arquivo não encontrado');
        const dir = path.join(o.rootDir, 'products', id, 'dist');
        const file = path.resolve(dir, rel);
        if (path.relative(dir, file).startsWith('..')) throw new HttpError(404, 'arquivo não encontrado');
        // index e service worker sem cache longo: a versão nova do app chega na próxima abertura.
        const fresh = rel === 'index.html' || rel === 'sw.js' || rel.endsWith('.webmanifest');
        return serveFile(file, false, { csp: APP_CSP, cache: fresh ? 'no-cache' : 'public, max-age=3600' });
      }
      // ---------- arquivos comuns ----------
      mm = req.method === 'GET' ? m(/^\/p\/_\/(sales\.css|sales\.js|app\.css)$/) : null;

      if (mm) return serveFile(path.join(ASSETS, mm[1] as string));

      // ---------- vitrine e páginas de venda ----------
      // ---------- monitor de disponibilidade (sem dado sensível) ----------
      if (p === '/saude') {
        if (req.method !== 'GET') throw new HttpError(405, 'use GET');
        o.db.get('SELECT 1');
        return send(
          200,
          JSON.stringify({ ok: true, environment: o.environment, at: now().toISOString() }),
          'application/json',
        );
      }

      if (req.method === 'GET' && p === '/') {
        const list = o.catalog.products.filter((x) => o.environment === 'teste' || x.status === 'published');
        return send(
          200,
          page(
            'Produtos',
            o.environment,
            html`<main class="narrow"><h1>Produtos</h1>${list.length ? html`<ul>${list.map((x) => html`<li><a href="/p/${x.productId}/">${x.name}</a></li>`)}</ul>` : html`<p class="empty">Nenhum produto publicado.</p>`}<p><a href="/conta">Área do cliente</a></p></main>`,
          ),
        );
      }
      mm = req.method === 'GET' ? m(/^\/p\/([a-z0-9-]{2,41})\/?$/) : null;

      if (mm) {
        if (!p.endsWith('/')) return redirect(`${p}/${url.search}`);
        const prod = product(mm[1] as string);
        const brand = o.catalog.brands.find((b) => b.id === prod.brandId);
        const content = loadSalesPage(o.rootDir, prod.productId);
        if (!content || !brand) throw new HttpError(404, 'página de vendas não criada');
        return send(
          200,
          renderSalesPage({
            product: prod,
            brand,
            content,
            environment: o.environment,
            baseUrl: o.environment === 'producao' ? o.baseUrl : null,
          }),
        );
      }
      mm =
        req.method === 'GET'
          ? m(/^\/p\/([a-z0-9-]{2,41})\/f\/((?:design|demo|sales|public)\/[\w.-]{1,80})$/)
          : null;

      if (mm) {
        const prod = product(mm[1] as string);
        const content = loadSalesPage(o.rootDir, prod.productId);
        if (!content || !pageAssets(content).has(mm[2] as string))
          throw new HttpError(404, 'arquivo não encontrado');
        return serveFile(path.join(o.rootDir, 'products', prod.productId, mm[2] as string));
      }
      mm = req.method === 'GET' ? m(/^\/p\/([a-z0-9-]{2,41})\/(termos|privacidade)$/) : null;

      if (mm) {
        const prod = product(mm[1] as string);
        return serveFile(
          path.join(o.rootDir, mm[2] === 'termos' ? prod.legal.termsPath : prod.legal.privacyPath),
        );
      }

      // ---------- tracking primário ----------
      if (req.method === 'POST' && p === '/t') {
        requireSameOrigin();
        if (!limits.track.allow(ip)) throw new HttpError(429, 'muitas requisições');
        const t = parseTrackingBody(await readBody(4096), o.catalog);
        o.db.run(
          'INSERT OR IGNORE INTO tracking_events (id, name, product_id, offer_id, session_id, utm_source, utm_medium, utm_campaign, utm_content, utm_term, value_cents, currency, created_at, environment) VALUES (?,?,?,?,NULL,?,?,?,?,?,NULL,NULL,?,?)',
          t.id,
          t.name,
          t.productId,
          t.offerId,
          t.utm.utm_source ?? null,
          t.utm.utm_medium ?? null,
          t.utm.utm_campaign ?? null,
          t.utm.utm_content ?? null,
          t.utm.utm_term ?? null,
          now().toISOString(),
          o.environment,
        );
        return send(204, '', 'text/plain');
      }

      // ---------- checkout ----------
      mm = m(/^\/checkout\/([a-z0-9-]{2,41})$/);

      if (mm) {
        const prod = product(mm[1] as string);
        const offer =
          prod.offers.find((x) => x.id === (url.searchParams.get('offer') ?? 'principal')) ??
          prod.offers.find((x) => x.kind === 'main');
        if (!offer) throw new HttpError(404, 'oferta não encontrada');
        if (req.method === 'GET') {
          // Limite também no GET: cada visita grava um evento (S07).
          if (!limits.checkoutView.allow(ip)) throw new HttpError(429, 'muitas requisições');
          const campaign = url.searchParams.get('utm_campaign');
          track(ctx, {
            name: 'checkout_start',
            productId: prod.productId,
            offerId: offer.id,
            valueCents: null,
            currency: null,
            campaign: campaign && SAFE_UTM.test(campaign) ? campaign.toLowerCase() : null,
            dedupe: `chk:${crypto.randomUUID()}`,
            at: now().toISOString(),
          });
          if (o.environment === 'producao') {
            const to = checkoutRedirect(prod, offer, url.searchParams);
            if (!to) throw new HttpError(503, 'checkout não configurado');
            return redirect(to);
          }
          const utm = [...url.searchParams].filter(([k]) => k.startsWith('utm_'));
          return send(
            200,
            page(
              'Checkout de teste',
              o.environment,
              html`<main class="narrow"><div class="card checkout-test">
                <h1>Checkout de teste</h1>
                <p><strong>Simulação local.</strong> Nenhuma cobrança acontece e nenhum dado de pagamento é pedido. Em produção, este passo é o checkout da Hotmart.</p>
                <p>${prod.name}: ${offer.name}, ${money(offer.prices.BRL)}</p>
                <form method="post" action="/checkout/${prod.productId}?offer=${offer.id}">
                  ${utm.map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}
                  <label for="ce">E-mail de quem compra (teste)</label><input id="ce" name="email" type="email" required maxlength="254" autocomplete="email">
                  <p class="small">O e-mail fica só no banco local de teste, para a entrega e o acesso.</p>
                  <div class="choices">
                    <button type="submit" name="result" value="PURCHASE_APPROVED">Simular pagamento aprovado</button>
                    <button type="submit" name="result" value="PURCHASE_BILLET_PRINTED" class="secondary">Simular boleto pendente</button>
                    <button type="submit" name="result" value="PURCHASE_CANCELED" class="secondary">Simular pagamento recusado</button>
                    <button type="submit" name="result" value="PURCHASE_OUT_OF_SHOPPING_CART" class="secondary">Simular abandono</button>
                  </div>
                </form></div></main>`,
            ),
          );
        }
        if (req.method === 'POST') {
          requireSameOrigin();
          if (o.environment !== 'teste') throw new HttpError(404, 'não encontrado');
          if (!limits.checkout.allow(ip)) throw new HttpError(429, 'muitas requisições');
          const f = await form();
          const result = f.get('result') as SimEvent;
          if (
            ![
              'PURCHASE_APPROVED',
              'PURCHASE_BILLET_PRINTED',
              'PURCHASE_CANCELED',
              'PURCHASE_OUT_OF_SHOPPING_CART',
            ].includes(result)
          )
            throw new HttpError(400, 'resultado inválido');
          const email = normalizeEmail(f.get('email'));
          const transaction = `HP-TESTE-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
          const body = simulateHotmart({
            event: result,
            product: prod,
            email,
            transaction,
            offerCode: offer.providerOfferCode ?? offer.id,
            valueCents: offer.prices.BRL,
            src: f.get('utm_source') ?? undefined,
            sck: f.get('utm_campaign') ?? undefined,
          });
          // Caminho real: o evento passa pela mesma autenticação e validação do webhook.
          await processWebhook({ [HOTMART_TOKEN_HEADER]: o.hotmartToken ?? '' }, body);
          return redirect(`/obrigado/${prod.productId}`);
        }
      }
      mm = req.method === 'GET' ? m(/^\/obrigado\/([a-z0-9-]{2,41})$/) : null;

      if (mm) {
        const prod = product(mm[1] as string);
        return send(
          200,
          page(
            'Pedido recebido',
            o.environment,
            html`<main class="narrow"><h1>Pedido recebido</h1>
            <p>O acesso a ${prod.name} é liberado quando a plataforma de pagamento confirmar o pagamento. Você recebe um e-mail com as instruções.</p>
            <p>Esta página não libera acesso por si só.</p>
            <p><a class="button" href="/conta">Ir para a área do cliente</a></p></main>`,
          ),
        );
      }

      // ---------- webhook ----------
      if (p === '/webhooks/hotmart') {
        if (req.method !== 'POST') throw new HttpError(405, 'use POST');
        if (!limits.webhook.allow(ip)) throw new HttpError(429, 'muitas requisições');
        const body = await readBody(256 * 1024);
        const headers: Record<string, string | undefined> = {};
        for (const [k, v] of Object.entries(req.headers))
          headers[k.toLowerCase()] = Array.isArray(v) ? v[0] : v;
        const r = await processWebhook(headers, body);
        return send(200, JSON.stringify(r), 'application/json');
      }

      // ---------- descadastro (link assinado nos e-mails de marketing) ----------
      if (p === '/descadastro') {
        if (req.method !== 'GET' && req.method !== 'POST') throw new HttpError(405, 'use GET ou POST');
        if (!limits.unsubscribe.allow(ip)) throw new HttpError(429, 'muitas requisições');
        // POST aceita os campos no corpo (botão da página) ou na URL (descadastro em um clique, RFC 8058).
        const f = req.method === 'POST' ? await form() : url.searchParams;
        const r = f.get('r') ?? url.searchParams.get('r') ?? '';
        const t = f.get('t') ?? url.searchParams.get('t') ?? '';
        const valid = o.db.checkUnsubscribeToken(r, t);
        const frame = (status: number, body: Raw) =>
          send(status, page('Descadastro', o.environment, html`<main class="narrow">${body}</main>`));
        if (!valid)
          return frame(
            400,
            html`<h1>Link inválido</h1><p class="msg msg--err" role="status">Este link de descadastro não é válido. Use o link do e-mail mais recente ou responda à mensagem pedindo o descadastro.</p>`,
          );
        if (req.method === 'GET')
          // GET não muda nada: leitores de e-mail abrem links sozinhos.
          return frame(
            200,
            html`<h1>Parar de receber mensagens de marketing</h1><p>Você deixa de receber lembretes e ofertas. Mensagens sobre compras, acesso e suporte continuam.</p><form method="post" action="/descadastro"><input type="hidden" name="r" value="${r}"><input type="hidden" name="t" value="${t}"><button type="submit">Confirmar descadastro</button></form>`,
          );
        requireSameOrigin();
        unsubscribe(o.db, r, now());
        o.db.audit('cliente', 'descadastro', null, r.slice(0, 12));
        return frame(
          200,
          html`<h1>Descadastro feito</h1><p class="msg" role="status">Pronto. Você não vai mais receber mensagens de marketing. Mensagens sobre compras, acesso e suporte continuam.</p>`,
        );
      }

      // ---------- área do cliente ----------
      if (p === '/conta' && req.method === 'GET') {
        const s = session();
        const notice = url.searchParams.get('ok');
        if (s?.role !== 'member' || !s.customerId)
          return send(
            200,
            loginPage(
              o.environment,
              notice === 'link'
                ? 'Se houver compra com este e-mail, o link de acesso foi preparado. Ele vale por 15 minutos.'
                : null,
            ),
          );
        return send(
          200,
          homePage(
            o.db,
            o.catalog,
            o.environment,
            s.customerId,
            s.csrf,
            notice === 'suporte' ? 'Mensagem enviada ao suporte.' : null,
          ),
        );
      }
      if (p === '/conta/entrar' && req.method === 'POST') {
        requireSameOrigin();
        const f = await form();
        let email = '';
        try {
          email = normalizeEmail(f.get('email'));
        } catch {
          return send(400, loginPage(o.environment, 'Digite um e-mail válido.', true));
        }
        if (!limits.memberLogin.allow(ip) || !limits.memberLoginEmail.allow(o.db.customerRef(email)))
          return send(429, loginPage(o.environment, 'Muitas tentativas. Espere alguns minutos.', true));
        const c = o.db.get<{ id: string; ref: string }>(
          'SELECT id, ref FROM customers WHERE ref = ?',
          o.db.customerRef(email),
        );
        // Mesma resposta exista ou não a compra (não revela quem é cliente).
        if (c) {
          const ent = o.db.get<{ product_id: string }>(
            'SELECT product_id FROM entitlements WHERE customer_id = ? ORDER BY granted_at DESC',
            c.id,
          );
          const prod = ent ? o.catalog.products.find((x) => x.productId === ent.product_id) : undefined;
          const brand = prod ? o.catalog.brands.find((b) => b.id === prod.brandId) : undefined;
          if (prod && brand) {
            const t = createLoginToken(o.db, c.id, now());
            queueEmail(o.db, {
              template: 'login_link',
              customerId: c.id,
              customerRef: c.ref,
              product: prod,
              brand,
              vars: { loginUrl: `${o.baseUrl}/conta/link?t=${t}` },
              dedupeKey: `login:${crypto.randomUUID()}`,
              environment: o.environment,
            });
          }
        }
        return redirect('/conta?ok=link');
      }
      if (p === '/conta/link' && req.method === 'GET') {
        // GET não entra: antivírus e prévias de e-mail abrem links sozinhos e gastariam o token (S05).
        purgeExpired(o.db, now());
        const t = url.searchParams.get('t') ?? '';
        if (!loginTokenUsable(o.db, t, now()))
          return send(
            400,
            loginPage(o.environment, 'Link inválido, vencido ou já usado. Peça um novo.', true),
          );
        return send(
          200,
          page(
            'Entrar',
            o.environment,
            html`<main class="narrow"><h1>Área do cliente</h1><p>Confirme para entrar. O link vale uma vez.</p><form method="post" action="/conta/link"><input type="hidden" name="t" value="${t}"><button type="submit">Entrar na área do cliente</button></form></main>`,
          ),
        );
      }
      if (p === '/conta/link' && req.method === 'POST') {
        requireSameOrigin();
        const customerId = consumeLoginToken(o.db, (await form()).get('t') ?? '', now());
        if (!customerId)
          return send(
            400,
            loginPage(o.environment, 'Link inválido, vencido ou já usado. Peça um novo.', true),
          );
        destroySession(o.db, cookies[SESSION_COOKIE]);
        const s = createSession(o.db, 'member', customerId, now());
        return redirect('/conta', { 'Set-Cookie': sessionCookie(s.id, s.maxAgeSec, secure) });
      }
      if (p.startsWith('/conta/')) {
        const s = session();
        if (s?.role !== 'member' || !s.customerId) return redirect('/conta');
        if (p === '/conta/sair' && req.method === 'POST') {
          requireSameOrigin();
          requireCsrf(s, await form());
          destroySession(o.db, cookies[SESSION_COOKIE]);
          return redirect('/conta', { 'Set-Cookie': clearCookie(secure) });
        }
        if (p === '/conta/suporte' && req.method === 'POST') {
          requireSameOrigin();
          const f = await form();
          requireCsrf(s, f);
          if (!limits.support.allow(s.customerId))
            throw new HttpError(429, 'muitas mensagens: espere um pouco');
          const ref =
            o.db.get<{ ref: string }>('SELECT ref FROM customers WHERE id = ?', s.customerId)?.ref ?? null;
          createTicket(o.db, o.catalog, o.rootDir, {
            customerId: s.customerId,
            customerRef: ref,
            productId: f.get('product') || null,
            subject: f.get('subject') ?? '',
            body: f.get('body') ?? '',
            environment: o.environment,
            now: now(),
          });
          return redirect('/conta?ok=suporte');
        }
        mm = req.method === 'GET' ? m(/^\/conta\/produto\/([a-z0-9-]{2,41})$/) : null;

        if (mm) {
          const owns = o.db.get(
            "SELECT 1 FROM entitlements WHERE customer_id = ? AND product_id = ? AND status = 'active'",
            s.customerId,
            mm[1] as string,
          );
          if (!owns) throw new HttpError(404, 'não encontrado');
          const doc = productDocsPage(o.rootDir, o.catalog, o.environment, mm[1] as string);
          if (!doc) throw new HttpError(404, 'não encontrado');
          return send(200, doc);
        }
        mm = req.method === 'GET' ? m(/^\/conta\/download\/([a-z0-9-]{2,41})\/([\w.%-]{1,120})$/) : null;

        if (mm) {
          const pid = mm[1] as string;
          const file = decodeURIComponent(mm[2] as string);
          const row = o.db.get<{ payload: string }>(
            "SELECT d.payload FROM entitlements e JOIN deliveries d ON d.order_id = e.order_id WHERE e.customer_id = ? AND e.product_id = ? AND e.status = 'active' AND d.status = 'delivered' AND d.kind = 'download'",
            s.customerId,
            pid,
          );
          const files = row ? ((JSON.parse(row.payload) as { files?: string[] }).files ?? []) : [];
          if (!files.includes(file) || !/^[\w.-]{1,80}$/.test(file))
            throw new HttpError(404, 'não encontrado');
          o.db.audit(`cliente:${s.customerId}`, 'download', pid, file);
          return serveFile(path.join(o.rootDir, 'products', pid, 'delivery', file), true);
        }
        throw new HttpError(404, 'não encontrado');
      }

      // ---------- Command Center ----------
      if (p === '/admin/entrar' && req.method === 'POST') {
        requireSameOrigin();
        if (!limits.adminLogin.allow(ip))
          return send(429, admin.adminLogin(o.environment, 'Muitas tentativas. Espere 15 minutos.'));
        const f = await form();
        if (!checkAdminToken(o.dataDir, f.get('token') ?? '')) {
          o.db.audit('desconhecido', 'admin_login_falhou', null, ip);
          return send(401, admin.adminLogin(o.environment, 'Token inválido.'));
        }
        destroySession(o.db, cookies[SESSION_COOKIE]);
        const s = createSession(o.db, 'admin', null, now());
        o.db.audit('luis', 'admin_login', null, '');
        return redirect('/admin/', { 'Set-Cookie': sessionCookie(s.id, s.maxAgeSec, secure) });
      }
      if (p === '/admin' || p.startsWith('/admin/')) {
        const s = session();
        if (s?.role !== 'admin') {
          if (req.method !== 'GET') throw new HttpError(401, 'faça login');
          return send(401, admin.adminLogin(o.environment, null));
        }
        const view: admin.AdminView = {
          db: o.db,
          catalog: o.catalog,
          env: o.environment,
          rootDir: o.rootDir,
          csrf: s.csrf,
          ops: o.ops?.() ?? null,
          extraLedger: o.extraLedger ?? (() => []),
          integrationSettings: o.integrationSettings,
          processEnv: o.processEnv ?? process.env,
          marketing: o.marketing ?? null,
        };
        const notice = url.searchParams.get('ok');
        if (req.method === 'POST') {
          requireSameOrigin();
          const f = await form();
          requireCsrf(s, f);
          if (p === '/admin/sair') {
            destroySession(o.db, cookies[SESSION_COOKIE]);
            return redirect('/admin/', { 'Set-Cookie': clearCookie(secure) });
          }
          if (p === '/admin/falhas/reprocessar') {
            const r = await reprocess('luis');
            return redirect(
              `/admin/entregas?ok=${encodeURIComponent(`Reprocessado: ${r.webhooks} evento(s); entregas ${r.deliveries.delivered} ok, ${r.deliveries.failed} com falha.`)}`,
            );
          }
          if (p === '/admin/integracoes/testar') {
            const id = f.get('id') ?? '';
            if (!limits.integrationProbe.allow('admin'))
              throw new HttpError(429, 'muitos testes seguidos; espere um minuto');
            let msg: string;
            try {
              const rec = await (
                o.probe ?? ((x: string) => runProbe(x, { rootDir: o.rootDir, env: o.processEnv }))
              )(id);
              recordCheck(o.db, o.environment, rec, 'luis');
              msg = rec.ok ? `${id}: teste passou.` : `${id}: teste falhou (${rec.detail}).`;
            } catch (e) {
              if (!(e instanceof ProbeUnavailable)) throw e;
              msg = e.message;
            }
            return redirect(`/admin/integracoes?ok=${encodeURIComponent(msg)}`);
          }
          if (p === '/admin/clientes/liberar') {
            adminGrant(ctx, {
              email: normalizeEmail(f.get('email')),
              productId: f.get('product') ?? '',
              reason: f.get('reason') ?? '',
              actor: 'luis',
            });
            await runDeliveries(ctx, o.delivery);
            return redirect(
              `/admin/clientes?ok=${encodeURIComponent('Acesso liberado e registrado na auditoria.')}`,
            );
          }
          if (p === '/admin/atendimento/nota') {
            const ticket = f.get('ticket') ?? '';
            const st = f.get('status');
            addTicketNote(
              o.db,
              ticket,
              'luis',
              f.get('body') ?? '',
              st === 'open' || st === 'waiting' || st === 'resolved' ? st : undefined,
            );
            return redirect(
              `/admin/atendimento?t=${encodeURIComponent(ticket)}&ok=${encodeURIComponent('Nota registrada.')}`,
            );
          }
          if (p === '/admin/anuncios/acao' || p === '/admin/anuncios/editar') {
            try {
              return redirect(adsPost(view, p, f, now()));
            } catch (e) {
              if (e instanceof HttpError) throw e;
              throw new HttpError(400, (e as Error).message);
            }
          }
          throw new HttpError(404, 'não encontrado');
        }
        if (p === '/admin/anuncios/arquivo') {
          // Arquivo de criativo: o cliente informa só id e índice; o caminho vem do banco e
          // precisa ficar dentro de products/<produto>/marketing.
          const c = o.marketing?.creative(url.searchParams.get('id') ?? '');
          const idx = Number(url.searchParams.get('i') ?? '0');
          const file = c && Number.isInteger(idx) && idx >= 0 ? creativeFilePath(o.rootDir, c, idx) : null;
          if (!file) throw new HttpError(404, 'arquivo não encontrado');
          const size = fs.statSync(file).size;
          const headers: Record<string, string | number> = {
            ...baseHeaders,
            'Content-Security-Policy': CSP,
            'Content-Type': ASSET_TYPES[path.extname(file)] ?? 'application/octet-stream',
            'Cache-Control': 'private, no-store',
            'Accept-Ranges': 'bytes',
          };
          if (url.searchParams.get('download') === '1')
            headers['Content-Disposition'] =
              `attachment; filename="${path.basename(file).replace(/[^\w.-]/g, '_')}"`;
          const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
          if (m && (m[1] || m[2])) {
            const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
            const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
            if (start >= size || start > end) {
              res.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}` });
              return res.end();
            }
            res.writeHead(206, {
              ...headers,
              'Content-Range': `bytes ${start}-${end}/${size}`,
              'Content-Length': end - start + 1,
            });
            return pipeline(fs.createReadStream(file, { start, end }), res, () => {});
          }
          res.writeHead(200, { ...headers, 'Content-Length': size });
          return pipeline(fs.createReadStream(file), res, () => {});
        }
        const mod = p.replace(/^\/admin\/?/, '').replace(/\/$/, '');
        const pages: Record<string, () => string> = {
          '': () => admin.dashboard(view, notice),
          produtos: () => admin.products(view),
          vendas: () => admin.sales(view),
          clientes: () => admin.customers(view, url.searchParams.get('c'), notice),
          marketing: () => admin.marketing(view),
          anuncios: () => adsCenter(view, url.searchParams, notice),
          emails: () => admin.emails(view, url.searchParams.get('m')),
          atendimento: () => admin.support(view, url.searchParams.get('t'), notice),
          entregas: () => admin.deliveriesPage(view, notice),
          financeiro: () => admin.finance(view, url.searchParams),
          agentes: () => admin.agents(view),
          integracoes: () => admin.integrations(view, notice),
          configuracoes: () => admin.settings(view),
          auditoria: () => admin.audit(view),
        };
        const render = Object.hasOwn(pages, mod) ? pages[mod] : undefined;
        if (!render) throw new HttpError(404, 'não encontrado');
        return send(200, render());
      }
      throw new HttpError(404, 'não encontrado');
    } catch (e) {
      const status = e instanceof HttpError ? e.status : e instanceof ValidationError ? 400 : 500;
      const msg = status === 500 ? 'Erro interno. Tente de novo.' : (e as Error).message;
      if (status === 500) log(`erro 500 ${req.method} ${url.pathname}: ${(e as Error).message}`);
      if (res.headersSent) return res.end();
      if (url.pathname.startsWith('/webhooks/') || url.pathname === '/t')
        return send(status, JSON.stringify({ error: msg }), 'application/json');
      return send(
        status,
        page(
          'Erro',
          o.environment,
          html`<main class="narrow"><h1>Não foi possível continuar</h1><p>${msg}</p><p><a href="/">Início</a></p></main>`,
        ),
      );
    } finally {
      res.on('finish', () =>
        log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - started}ms`),
      );
    }
  }

  return { server, ctx, processWebhook, reprocess };
}
