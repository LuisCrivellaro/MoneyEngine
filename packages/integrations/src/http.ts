import { redactText } from '../../shared/src/redact.ts';

/**
 * Cliente HTTP das integrações externas (Etapa 09). Uma instância por integração:
 * - tempo limite por chamada;
 * - novas tentativas limitadas (no máximo 3), só em falha de rede, tempo esgotado, 429 e 5xx,
 *   e só quando repetir é seguro (GET ou chamada com chave de idempotência);
 * - respeita Retry-After (teto de 30 s) e limita a própria taxa de chamadas;
 * - disjuntor: depois de N falhas seguidas, recusa chamadas por um tempo (uma integração com
 *   problema não trava o resto do sistema);
 * - log sem segredo: URL, cabeçalhos e corpo de erro passam por `redact`.
 */

export type IntegrationErrorKind =
  | 'config' // credencial ausente ou inválida no .env
  | 'auth' // 401/403: credencial recusada (expirada ou revogada)
  | 'rate_limited' // 429 depois das tentativas
  | 'timeout'
  | 'network'
  | 'server' // 5xx depois das tentativas
  | 'client' // 4xx de dados inválidos
  | 'circuit_open' // disjuntor aberto
  | 'blocked'; // operação proibida pela política (dinheiro, envio desligado)

export class IntegrationError extends Error {
  readonly integration: string;
  readonly kind: IntegrationErrorKind;
  readonly status: number | null;
  constructor(
    integration: string,
    kind: IntegrationErrorKind,
    message: string,
    status: number | null = null,
  ) {
    super(`${integration}: ${message}`);
    this.name = 'IntegrationError';
    this.integration = integration;
    this.kind = kind;
    this.status = status;
  }
}

const SECRET_PATTERNS: [RegExp, string][] = [
  [/(Bearer|Basic)\s+[\w.~+/=-]+/gi, '$1 [oculto]'],
  [/((?:access_token|api_secret|client_secret|client_id|hottok|token|key)=)[^&\s"']+/gi, '$1[oculto]'],
  [/("(?:access_token|api_secret|client_secret|password|secret|token)"\s*:\s*")[^"]*"/gi, '$1[oculto]"'],
  [/\bre_[A-Za-z0-9_]{8,}/g, 're_[oculto]'],
  [/\bEAA[A-Za-z0-9]{20,}/g, 'EAA[oculto]'],
];

/** Tira segredos conhecidos (valores exatos) e formatos comuns de credencial de um texto. */
export function redact(text: string, secrets: readonly (string | undefined)[] = []): string {
  let out = text;
  for (const s of secrets) if (s && s.length >= 4) out = out.split(s).join('[oculto]');
  for (const [re, rep] of SECRET_PATTERNS) out = out.replace(re, rep);
  // Padrões gerais do projeto (chaves conhecidas, JWT) e e-mails: logs sem dado pessoal.
  return redactText(out);
}

export interface HttpLog {
  integration: string;
  method: string;
  url: string; // já sem segredo
  status: number | null;
  attempt: number;
  ms: number;
  error?: string;
}

export interface HttpClientOptions {
  name: string;
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Tentativas extras em falha transitória (0 a 3). */
  maxRetries?: number;
  backoffMs?: number;
  /** Máximo de chamadas por janela (controle de taxa local, abaixo do limite do provedor). */
  rateLimit?: { max: number; windowMs: number };
  circuit?: { failures: number; coolDownMs: number };
  /** Valores a esconder em logs e mensagens de erro (credenciais desta integração). */
  secrets?: readonly (string | undefined)[];
  onLog?: (l: HttpLog) => void;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export interface HttpRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  query?: Record<string, string | number | undefined>;
  headers?: Record<string, string>;
  json?: unknown;
  form?: Record<string, string>;
  /** Com chave, um POST pode ser repetido com segurança (o provedor descarta a duplicata). */
  idempotencyKey?: string;
  idempotencyHeader?: string;
  /** POST cuja repetição é inofensiva (ex.: pedir token OAuth; evento com event_id que o provedor deduplica). */
  retrySafe?: boolean;
}

export interface HttpResponse {
  status: number;
  headers: Headers;
  text: string;
  json: unknown;
}

const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);
const MAX_RETRY_AFTER_MS = 30_000;

export class HttpClient {
  readonly name: string;
  private readonly o: Required<
    Pick<HttpClientOptions, 'timeoutMs' | 'maxRetries' | 'backoffMs' | 'circuit' | 'secrets'>
  > &
    HttpClientOptions;
  private calls: number[] = [];
  private consecutiveFailures = 0;
  private openUntil = 0;

  constructor(o: HttpClientOptions) {
    this.name = o.name;
    this.o = {
      timeoutMs: 15_000,
      backoffMs: 500,
      circuit: { failures: 5, coolDownMs: 5 * 60_000 },
      secrets: [],
      ...o,
      maxRetries: Math.min(Math.max(o.maxRetries ?? 2, 0), 3),
    };
  }

  private now() {
    return this.o.now?.() ?? Date.now();
  }

  private sleep(ms: number) {
    return this.o.sleep ? this.o.sleep(ms) : new Promise<void>((r) => setTimeout(r, ms));
  }

  /** Estado do disjuntor, para a central de integrações. */
  circuitState(): { open: boolean; until: number | null; failures: number } {
    const open = this.openUntil > this.now();
    return { open, until: open ? this.openUntil : null, failures: this.consecutiveFailures };
  }

  /** Reconexão manual: fecha o disjuntor e zera as falhas. */
  reset() {
    this.consecutiveFailures = 0;
    this.openUntil = 0;
  }

  private async throttle() {
    const rl = this.o.rateLimit;
    if (!rl) return;
    for (;;) {
      const t = this.now();
      this.calls = this.calls.filter((c) => t - c < rl.windowMs);
      if (this.calls.length < rl.max) {
        this.calls.push(t);
        return;
      }
      const oldest = this.calls[0] as number;
      await this.sleep(Math.max(1, rl.windowMs - (t - oldest)));
    }
  }

  private fail(kind: IntegrationErrorKind, msg: string, status: number | null): never {
    this.consecutiveFailures++;
    if (this.consecutiveFailures >= this.o.circuit.failures)
      this.openUntil = this.now() + this.o.circuit.coolDownMs;
    throw new IntegrationError(this.name, kind, redact(msg, this.o.secrets), status);
  }

  async request(r: HttpRequest): Promise<HttpResponse> {
    if (this.openUntil > this.now())
      throw new IntegrationError(
        this.name,
        'circuit_open',
        `pausada depois de ${this.consecutiveFailures} falhas seguidas; nova tentativa após ${new Date(this.openUntil).toISOString()}`,
      );
    const method = r.method ?? 'GET';
    const url = new URL(r.path, this.o.baseUrl);
    for (const [k, v] of Object.entries(r.query ?? {}))
      if (v !== undefined) url.searchParams.set(k, String(v));
    const headers: Record<string, string> = { accept: 'application/json', ...r.headers };
    let body: string | undefined;
    if (r.json !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(r.json);
    } else if (r.form) {
      headers['content-type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams(r.form).toString();
    }
    if (r.idempotencyKey) headers[r.idempotencyHeader ?? 'Idempotency-Key'] = r.idempotencyKey;
    const canRetry = method === 'GET' || !!r.idempotencyKey || !!r.retrySafe;
    const fetchImpl = this.o.fetchImpl ?? fetch;
    const safeUrl = redact(url.href, this.o.secrets);

    for (let attempt = 1; ; attempt++) {
      await this.throttle();
      const started = this.now();
      let res: Response;
      try {
        res = await fetchImpl(url, { method, headers, body, signal: AbortSignal.timeout(this.o.timeoutMs) });
      } catch (e) {
        const timeout = (e as Error).name === 'TimeoutError' || (e as Error).name === 'AbortError';
        const msg = timeout
          ? `tempo esgotado (${this.o.timeoutMs} ms)`
          : `falha de rede: ${(e as Error).message}`;
        this.o.onLog?.({
          integration: this.name,
          method,
          url: safeUrl,
          status: null,
          attempt,
          ms: this.now() - started,
          error: msg,
        });
        if (canRetry && attempt <= this.o.maxRetries) {
          await this.sleep(this.o.backoffMs * 2 ** (attempt - 1));
          continue;
        }
        this.fail(timeout ? 'timeout' : 'network', msg, null);
      }
      const text = await res.text();
      this.o.onLog?.({
        integration: this.name,
        method,
        url: safeUrl,
        status: res.status,
        attempt,
        ms: this.now() - started,
      });
      if (res.ok) {
        this.consecutiveFailures = 0;
        let json: unknown = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch {
          json = null;
        }
        return { status: res.status, headers: res.headers, text, json };
      }
      if (RETRYABLE.has(res.status) && canRetry && attempt <= this.o.maxRetries) {
        const ra = Number(res.headers.get('retry-after'));
        const wait =
          Number.isFinite(ra) && ra > 0
            ? Math.min(ra * 1000, MAX_RETRY_AFTER_MS)
            : this.o.backoffMs * 2 ** (attempt - 1);
        await this.sleep(wait);
        continue;
      }
      const detail = `HTTP ${res.status}: ${text.slice(0, 300)}`;
      if (res.status === 401 || res.status === 403)
        this.fail('auth', `credencial recusada (${detail})`, res.status);
      if (res.status === 429)
        this.fail('rate_limited', `limite de chamadas do provedor (${detail})`, res.status);
      if (res.status >= 500) this.fail('server', `erro no provedor (${detail})`, res.status);
      // 4xx de dado inválido não abre o disjuntor: o problema é a requisição, não o serviço.
      throw new IntegrationError(
        this.name,
        'client',
        redact(`requisição recusada (${detail})`, this.o.secrets),
        res.status,
      );
    }
  }
}
