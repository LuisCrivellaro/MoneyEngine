import type { Currency } from '../../../finance/src/index.ts';
import type { AdMetrics, AdsReader } from '../contracts.ts';
import { HttpClient, type HttpClientOptions, IntegrationError } from '../http.ts';

/**
 * Meta Graph API (conferida em 2026-12-13): versão atual nos exemplos oficiais v27.0.
 * - API de Conversões: POST /{versão}/{pixel_id}/events com access_token; resposta
 *   { events_received, messages, fbtrace_id }. Eventos com test_event_code NÃO são descartados
 *   (entram no Gerenciador de Eventos): por isso o teste de conexão só LÊ o pixel.
 * - Insights: GET /{versão}/act_{conta}/insights (level, fields, time_range, time_increment).
 * Somente leitura e envio de eventos. Criar campanha, orçamento ou saldo: bloqueado (BlockedAdsWriter).
 */
export const META_DEFAULT_VERSION = 'v27.0';

type Common = Partial<Pick<HttpClientOptions, 'fetchImpl' | 'onLog' | 'sleep' | 'now'>> & {
  accessToken: string;
  version?: string;
  baseUrl?: string;
};

function client(name: string, o: Common) {
  if (!o.accessToken) throw new IntegrationError(name, 'config', 'token de acesso ausente');
  if (o.version && !/^v\d{1,3}\.\d$/.test(o.version))
    throw new IntegrationError(name, 'config', 'META_GRAPH_VERSION inválida (ex.: v27.0)');
  return new HttpClient({
    name,
    baseUrl: o.baseUrl ?? 'https://graph.facebook.com',
    rateLimit: { max: 60, windowMs: 60_000 },
    secrets: [o.accessToken],
    fetchImpl: o.fetchImpl,
    onLog: o.onLog,
    sleep: o.sleep,
    now: o.now,
  });
}

export class MetaPixelClient {
  readonly name = 'meta-pixel';
  private readonly http: HttpClient;
  private readonly v: string;
  private readonly bearer: string;
  private readonly pixelId: string;

  constructor(o: Common & { pixelId: string }) {
    if (!/^\d{5,20}$/.test(o.pixelId))
      throw new IntegrationError(this.name, 'config', 'META_PIXEL_ID inválido');
    this.http = client(this.name, o);
    this.v = o.version ?? META_DEFAULT_VERSION;
    this.bearer = o.accessToken;
    this.pixelId = o.pixelId;
  }

  circuit() {
    return this.http.circuitState();
  }

  /** Teste de conexão sem efeito: lê id e nome do pixel. */
  async pixelInfo(): Promise<{ id: string; name: string | null }> {
    const r = await this.http.request({
      path: `/${this.v}/${this.pixelId}`,
      query: { fields: 'id,name', access_token: this.bearer },
    });
    const j = r.json as { id?: unknown; name?: unknown } | null;
    if (typeof j?.id !== 'string')
      throw new IntegrationError(this.name, 'server', 'resposta sem id do pixel');
    return { id: j.id, name: typeof j.name === 'string' ? j.name : null };
  }

  /**
   * Envia eventos do servidor. Todo evento precisa de event_id: o Meta deduplica pelo par
   * (event_name, event_id), então repetir após falha de rede não conta a compra duas vezes.
   */
  async sendEvents(events: { event_id?: unknown }[], testEventCode?: string): Promise<{ received: number }> {
    if (!events.length) return { received: 0 };
    if (events.some((e) => typeof e.event_id !== 'string' || !e.event_id))
      throw new IntegrationError(this.name, 'client', 'evento sem event_id (risco de contar duas vezes)');
    const r = await this.http.request({
      method: 'POST',
      path: `/${this.v}/${this.pixelId}/events`,
      query: { access_token: this.bearer },
      json: { data: events, ...(testEventCode ? { test_event_code: testEventCode } : {}) },
      retrySafe: true,
    });
    const n = (r.json as { events_received?: unknown } | null)?.events_received;
    if (typeof n !== 'number')
      throw new IntegrationError(this.name, 'server', 'resposta sem events_received');
    return { received: n };
  }
}

const PURCHASE_ACTIONS = new Set(['purchase', 'offsite_conversion.fb_pixel_purchase', 'omni_purchase']);

export class MetaAdsReader implements AdsReader {
  readonly name = 'meta-ads';
  private readonly http: HttpClient;
  private readonly v: string;
  private readonly bearer: string;
  private readonly account: string;

  constructor(o: Common & { adAccountId: string }) {
    const id = o.adAccountId.replace(/^act_/, '');
    if (!/^\d{5,20}$/.test(id))
      throw new IntegrationError(this.name, 'config', 'META_AD_ACCOUNT_ID inválido');
    this.http = client(this.name, o);
    this.v = o.version ?? META_DEFAULT_VERSION;
    this.bearer = o.accessToken;
    this.account = `act_${id}`;
  }

  circuit() {
    return this.http.circuitState();
  }

  /** Teste de conexão sem efeito: lê a conta de anúncios. */
  async accountInfo(): Promise<{ id: string; currency: string | null; status: number | null }> {
    const r = await this.http.request({
      path: `/${this.v}/${this.account}`,
      query: { fields: 'id,currency,account_status', access_token: this.bearer },
    });
    const j = r.json as { id?: unknown; currency?: unknown; account_status?: unknown } | null;
    if (typeof j?.id !== 'string')
      throw new IntegrationError(this.name, 'server', 'resposta sem id da conta');
    return {
      id: j.id,
      currency: typeof j.currency === 'string' ? j.currency : null,
      status: typeof j.account_status === 'number' ? j.account_status : null,
    };
  }

  async getDailyMetrics(range: { from: string; to: string }): Promise<AdMetrics[]> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(range.from) || !/^\d{4}-\d{2}-\d{2}$/.test(range.to))
      throw new IntegrationError(this.name, 'client', 'datas no formato AAAA-MM-DD');
    const out: AdMetrics[] = [];
    let after: string | undefined;
    for (let page = 0; page < 20; page++) {
      const r = await this.http.request({
        path: `/${this.v}/${this.account}/insights`,
        query: {
          level: 'campaign',
          fields: 'campaign_id,spend,impressions,clicks,actions,action_values,account_currency',
          time_range: JSON.stringify({ since: range.from, until: range.to }),
          time_increment: 1,
          limit: 100,
          after,
          access_token: this.bearer,
        },
      });
      const j = r.json as {
        data?: Record<string, unknown>[];
        paging?: { cursors?: { after?: string }; next?: string };
      } | null;
      for (const row of j?.data ?? []) out.push(mapInsight(row));
      after = j?.paging?.next ? j.paging.cursors?.after : undefined;
      if (!after) break;
    }
    return out;
  }
}

const cents = (v: unknown) => {
  const n = typeof v === 'string' || typeof v === 'number' ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

function sumActions(list: unknown, asMoney: boolean): number {
  if (!Array.isArray(list)) return 0;
  let s = 0;
  for (const a of list as { action_type?: unknown; value?: unknown }[])
    if (typeof a.action_type === 'string' && PURCHASE_ACTIONS.has(a.action_type)) {
      s += asMoney ? cents(a.value) : Math.round(Number(a.value) || 0);
      break; // os tipos de compra se sobrepõem: conta um só
    }
  return s;
}

function mapInsight(row: Record<string, unknown>): AdMetrics {
  const currency = String(row.account_currency ?? 'BRL') as Currency;
  return {
    campaignId: String(row.campaign_id ?? ''),
    date: String(row.date_start ?? ''),
    spendCents: cents(row.spend),
    impressions: Math.round(Number(row.impressions) || 0),
    clicks: Math.round(Number(row.clicks) || 0),
    conversions: sumActions(row.actions, false),
    conversionValueCents: sumActions(row.action_values, true),
    currency,
  };
}
