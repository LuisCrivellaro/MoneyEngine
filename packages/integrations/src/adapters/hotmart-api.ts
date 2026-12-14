import type { Currency } from '../../../finance/src/index.ts';
import { HttpClient, type HttpClientOptions, IntegrationError } from '../http.ts';
import { blockFinancial } from '../settings.ts';

/**
 * API da Hotmart (conferida em 2026-12-13 nas páginas oficiais):
 * - token: POST https://api-sec-vlc.hotmart.com/security/oauth/token?grant_type=client_credentials
 *   &client_id=..&client_secret=.., cabeçalho "Authorization: Basic <token Basic da credencial>";
 *   resposta { access_token, token_type, expires_in (s) }. Só o access token expira; depois dele
 *   a API responde 401 e o token é gerado de novo (renovação automática aqui);
 * - histórico: GET /payments/api/v1/sales/history (produção em developers.hotmart.com, sandbox em
 *   sandbox.hotmart.com, mesmo caminho), datas em milissegundos, paginação por page_token;
 * - limite: 500 chamadas por minuto (aqui: no máximo 200).
 * Reembolso, cupom e cobrança pela API existem na Hotmart, mas são BLOQUEADOS no código.
 */

export type HotmartApiEnv = 'sandbox' | 'producao';

export interface HotmartApiOptions
  extends Partial<Pick<HttpClientOptions, 'fetchImpl' | 'onLog' | 'sleep' | 'now'>> {
  clientId: string;
  clientSecret: string;
  basic: string;
  env: HotmartApiEnv;
  authBaseUrl?: string;
  apiBaseUrl?: string;
}

export interface HotmartSale {
  orderId: string;
  status: string; // status interno (approved, refunded...)
  providerStatus: string;
  grossCents: number;
  currency: Currency;
  productId: number | null;
  offerCode: string | null;
  approvedAt: string | null;
  src: string | null;
  sck: string | null;
}

/** transaction_status da API → status interno dos pedidos (mesma linguagem do webhook). */
export const HOTMART_API_STATUS: Record<string, string> = {
  APPROVED: 'approved',
  COMPLETE: 'complete',
  REFUNDED: 'refunded',
  PARTIALLY_REFUNDED: 'refunded',
  CHARGEBACK: 'chargeback',
  CANCELLED: 'canceled',
  EXPIRED: 'expired',
  PROTESTED: 'protest',
  NO_FUNDS: 'canceled',
  BLOCKED: 'canceled',
  WAITING_PAYMENT: 'pending',
  PRINTED_BILLET: 'pending',
  STARTED: 'pending',
  PROCESSING_TRANSACTION: 'pending',
  UNDER_ANALISYS: 'pending',
  OVERDUE: 'pending',
  PRE_ORDER: 'pending',
};

/**
 * A documentação não diz se transaction_status aceita vários valores numa chamada; por isso a
 * consulta é feita status a status (sem filtro, a API devolve só APPROVED e COMPLETE).
 */
export const RECONCILE_STATUSES = [
  'APPROVED',
  'COMPLETE',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
  'CHARGEBACK',
  'CANCELLED',
  'PROTESTED',
  'EXPIRED',
  'WAITING_PAYMENT',
];
const CURRENCIES = new Set(['BRL', 'USD', 'EUR']);
const MAX_PAGES = 50;

export class HotmartApi {
  readonly name = 'hotmart-api';
  readonly env: HotmartApiEnv;
  private readonly auth: HttpClient;
  private readonly api: HttpClient;
  private readonly o: HotmartApiOptions;
  private token: { value: string; expiresAt: number } | null = null;

  constructor(o: HotmartApiOptions) {
    for (const [k, v] of [
      ['HOTMART_CLIENT_ID', o.clientId],
      ['HOTMART_CLIENT_SECRET', o.clientSecret],
      ['HOTMART_BASIC_TOKEN', o.basic],
    ] as const)
      if (!v) throw new IntegrationError(this.name, 'config', `${k} ausente`);
    this.o = o;
    this.env = o.env;
    const common = {
      secrets: [o.clientId, o.clientSecret, o.basic],
      fetchImpl: o.fetchImpl,
      onLog: o.onLog,
      sleep: o.sleep,
      now: o.now,
    };
    this.auth = new HttpClient({
      name: this.name,
      baseUrl: o.authBaseUrl ?? 'https://api-sec-vlc.hotmart.com',
      ...common,
    });
    this.api = new HttpClient({
      name: this.name,
      baseUrl:
        o.apiBaseUrl ??
        (o.env === 'sandbox' ? 'https://sandbox.hotmart.com' : 'https://developers.hotmart.com'),
      rateLimit: { max: 200, windowMs: 60_000 },
      ...common,
    });
  }

  private now() {
    return this.o.now?.() ?? Date.now();
  }

  circuit() {
    return this.api.circuitState();
  }

  /** Reconexão: descarta o token em cache e fecha os disjuntores. */
  reset() {
    this.token = null;
    this.auth.reset();
    this.api.reset();
  }

  async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > this.now()) return this.token.value;
    const res = await this.auth.request({
      method: 'POST',
      path: '/security/oauth/token',
      query: {
        grant_type: 'client_credentials',
        client_id: this.o.clientId,
        client_secret: this.o.clientSecret,
      },
      headers: { authorization: `Basic ${this.o.basic}` },
      retrySafe: true,
    });
    const j = res.json as { access_token?: unknown; expires_in?: unknown } | null;
    if (typeof j?.access_token !== 'string' || typeof j.expires_in !== 'number')
      throw new IntegrationError(this.name, 'server', 'resposta de token sem access_token/expires_in');
    // Renova 5 minutos antes do vencimento.
    this.token = { value: j.access_token, expiresAt: this.now() + Math.max(60, j.expires_in - 300) * 1000 };
    return j.access_token;
  }

  private async get(path: string, query: Record<string, string | number | undefined>) {
    for (let renewed = false; ; renewed = true) {
      const token = await this.accessToken();
      try {
        return await this.api.request({ path, query, headers: { authorization: `Bearer ${token}` } });
      } catch (e) {
        // Token vencido antes do previsto: gera outro uma única vez.
        if (!renewed && e instanceof IntegrationError && e.kind === 'auth') {
          this.token = null;
          this.api.reset();
          continue;
        }
        throw e;
      }
    }
  }

  /** Histórico de vendas no período (todas as situações). Não guarda nome nem e-mail do comprador. */
  async salesHistory(range: {
    from: Date;
    to: Date;
    productId?: number;
    maxResults?: number;
    statuses?: string[];
  }): Promise<HotmartSale[]> {
    const out = new Map<string, HotmartSale>();
    for (const status of range.statuses ?? RECONCILE_STATUSES) {
      let pageToken: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const res = await this.get('/payments/api/v1/sales/history', {
          start_date: range.from.getTime(),
          end_date: range.to.getTime(),
          product_id: range.productId,
          max_results: range.maxResults ?? 50,
          transaction_status: status,
          page_token: pageToken,
        });
        const j = res.json as { items?: unknown[]; page_info?: { next_page_token?: string } } | null;
        for (const raw of j?.items ?? []) {
          const sale = mapSale(raw);
          out.set(sale.orderId, sale);
        }
        pageToken = j?.page_info?.next_page_token || undefined;
        if (!pageToken || range.maxResults) break;
      }
    }
    return [...out.values()];
  }

  /** Reembolso pela API: nunca. O reembolso é feito pelo Luis no painel da Hotmart. */
  refund(): never {
    blockFinancial('hotmart.refund', this.name);
  }
}

function mapSale(raw: unknown): HotmartSale {
  const it = (raw ?? {}) as {
    product?: { id?: unknown };
    purchase?: {
      transaction?: unknown;
      status?: unknown;
      approved_date?: unknown;
      price?: { value?: unknown; currency_code?: unknown };
      offer?: { code?: unknown };
      tracking?: { source?: unknown; source_sck?: unknown };
    };
  };
  const p = it.purchase ?? {};
  if (typeof p.transaction !== 'string' || typeof p.status !== 'string')
    throw new IntegrationError('hotmart-api', 'client', 'venda sem transaction/status na resposta');
  const value = typeof p.price?.value === 'number' ? p.price.value : Number.NaN;
  const cur = String(p.price?.currency_code ?? '');
  if (!Number.isFinite(value) || !CURRENCIES.has(cur))
    throw new IntegrationError(
      'hotmart-api',
      'client',
      `venda ${p.transaction} com valor ou moeda inválidos`,
    );
  return {
    orderId: p.transaction,
    providerStatus: p.status,
    status: HOTMART_API_STATUS[p.status] ?? 'pending',
    grossCents: Math.round(value * 100),
    currency: cur as Currency,
    productId: typeof it.product?.id === 'number' ? it.product.id : null,
    offerCode: typeof p.offer?.code === 'string' ? p.offer.code : null,
    approvedAt: typeof p.approved_date === 'number' ? new Date(p.approved_date).toISOString() : null,
    src: typeof p.tracking?.source === 'string' ? p.tracking.source : null,
    sck: typeof p.tracking?.source_sck === 'string' ? p.tracking.source_sck : null,
  };
}
