import { HttpClient, type HttpClientOptions, IntegrationError } from '../http.ts';

/**
 * GA4 Measurement Protocol (conferido em 2026-12-13):
 * - envio: POST https://www.google-analytics.com/mp/collect?measurement_id=G-..&api_secret=..
 *   com { client_id, events: [{ name, params }] }; compra exige currency, transaction_id, value;
 * - validação: POST /debug/mp/collect (mesmo corpo), responde { validationMessages: [] } e não grava.
 * O servidor de validação confere o formato; o segredo só fica comprovado quando o evento aparece
 * nos relatórios em tempo real do GA4 (passo manual descrito em SETUP_INTEGRATIONS.md).
 */
export interface Ga4Event {
  name: string;
  params: Record<string, unknown>;
}
export interface Ga4Payload {
  client_id: string;
  events: Ga4Event[];
}

export class Ga4Client {
  readonly name = 'ga4';
  private readonly http: HttpClient;
  private readonly q: { measurement_id: string; api_secret: string };

  constructor(
    o: Partial<Pick<HttpClientOptions, 'fetchImpl' | 'onLog' | 'sleep' | 'now'>> & {
      measurementId: string;
      apiSecret: string;
      baseUrl?: string;
    },
  ) {
    if (!/^G-[A-Z0-9]{4,20}$/.test(o.measurementId))
      throw new IntegrationError(this.name, 'config', 'GA4_MEASUREMENT_ID inválido (formato G-XXXXXXX)');
    if (!o.apiSecret) throw new IntegrationError(this.name, 'config', 'GA4_API_SECRET ausente');
    this.q = { measurement_id: o.measurementId, api_secret: o.apiSecret };
    this.http = new HttpClient({
      name: this.name,
      baseUrl: o.baseUrl ?? 'https://www.google-analytics.com',
      rateLimit: { max: 60, windowMs: 60_000 },
      // Sem nova tentativa automática no envio: o Measurement Protocol não promete deduplicar.
      maxRetries: 0,
      secrets: [o.apiSecret],
      fetchImpl: o.fetchImpl,
      onLog: o.onLog,
      sleep: o.sleep,
      now: o.now,
    });
  }

  circuit() {
    return this.http.circuitState();
  }

  async validate(p: Ga4Payload): Promise<string[]> {
    const r = await this.http.request({
      method: 'POST',
      path: '/debug/mp/collect',
      query: this.q,
      json: p,
      retrySafe: true,
    });
    const msgs = (r.json as { validationMessages?: { description?: string }[] } | null)?.validationMessages;
    if (!Array.isArray(msgs))
      throw new IntegrationError(this.name, 'server', 'resposta de validação inesperada');
    return msgs.map((m) => String(m.description ?? 'mensagem sem descrição'));
  }

  async send(p: Ga4Payload): Promise<void> {
    await this.http.request({ method: 'POST', path: '/mp/collect', query: this.q, json: p });
  }
}

/** Evento de compra/reembolso sem dado pessoal: client_id é derivado do pedido, não da pessoa. */
export function ga4CommerceEvent(i: {
  kind: 'purchase' | 'refund';
  clientId: string;
  transactionId: string;
  valueCents: number;
  currency: string;
  productId: string;
  productName: string;
  campaign?: string | null;
}): Ga4Payload {
  return {
    client_id: i.clientId,
    events: [
      {
        name: i.kind,
        params: {
          currency: i.currency,
          transaction_id: i.transactionId,
          value: i.valueCents / 100,
          items: [{ item_id: i.productId, item_name: i.productName, quantity: 1, price: i.valueCents / 100 }],
          ...(i.campaign ? { campaign: i.campaign } : {}),
        },
      },
    ],
  };
}
