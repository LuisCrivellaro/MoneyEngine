import type { EmailMessage, EmailSender } from '../contracts.ts';
import { HttpClient, type HttpClientOptions, IntegrationError } from '../http.ts';

/**
 * Envio de e-mail pelo Resend (POST https://api.resend.com/emails, conferido em 2026-12-13).
 * Usa Idempotency-Key (válida por 24 h no Resend): repetir o envio do mesmo item do outbox não
 * duplica a mensagem. Limite da conta: 10 requisições/s; aqui fica bem abaixo (5/s).
 */
export const RESEND_TEST_ADDRESS = 'delivered@resend.dev';

export interface ResendOptions
  extends Partial<Pick<HttpClientOptions, 'fetchImpl' | 'onLog' | 'sleep' | 'now'>> {
  apiKey: string;
  from: string;
  baseUrl?: string;
}

export class ResendSender implements EmailSender {
  readonly name = 'email';
  private readonly http: HttpClient;
  private readonly from: string;
  private readonly authHeader: string;

  constructor(o: ResendOptions) {
    if (!o.apiKey) throw new IntegrationError('email', 'config', 'EMAIL_PROVIDER_API_KEY ausente');
    if (!/^.{0,80}<?[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+>?$/.test(o.from))
      throw new IntegrationError(
        'email',
        'config',
        'EMAIL_FROM inválido (ex.: Calda <acesso@seudominio.com.br>)',
      );
    this.authHeader = `Bearer ${o.apiKey}`;
    this.from = o.from;
    this.http = new HttpClient({
      name: 'email',
      baseUrl: o.baseUrl ?? 'https://api.resend.com',
      rateLimit: { max: 5, windowMs: 1000 },
      secrets: [o.apiKey],
      fetchImpl: o.fetchImpl,
      onLog: o.onLog,
      sleep: o.sleep,
      now: o.now,
    });
  }

  circuit() {
    return this.http.circuitState();
  }

  async send(m: EmailMessage, ctx: { idempotencyKey?: string } = {}): Promise<{ messageId: string }> {
    const res = await this.http.request({
      method: 'POST',
      path: '/emails',
      headers: { authorization: this.authHeader },
      json: {
        from: this.from,
        to: [m.to],
        subject: m.subject,
        ...(m.html ? { html: m.html } : {}),
        ...(m.text ? { text: m.text } : {}),
        ...(m.headers ? { headers: m.headers } : {}),
      },
      idempotencyKey: ctx.idempotencyKey,
    });
    const id = (res.json as { id?: unknown } | null)?.id;
    if (typeof id !== 'string') throw new IntegrationError('email', 'server', 'resposta sem id da mensagem');
    return { messageId: id };
  }
}
