import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { CURRENCIES, type LedgerEntry } from '../../finance/src/index.ts';
import type { CommerceEvent, CommerceEventType } from '../../integrations/src/contracts.ts';
import {
  ConflictError,
  int,
  isRecord,
  oneOf,
  PermissionDeniedError,
  str,
  ValidationError,
} from '../../shared/src/index.ts';

/**
 * Workflow 07 (vendas e atendimento): processamento de eventos de pagamento, com prevenção de
 * processamento duplicado. Nada é executado fora do sistema: o resultado é a lista de ações
 * planejadas (liberar acesso, e-mail, tarefa de atendimento) e os lançamentos do ledger.
 *
 * Regras:
 * - Evento real só é aceito com a integração conectada e o token do webhook conferido.
 *   Enquanto a Hotmart estiver `pending`, só eventos de sandbox (fixtures de teste) são processados,
 *   e eles nunca entram no ledger real.
 * - Duplicidade: mesmo (provedor, id do evento) ou mesmo (provedor, pedido, tipo) não é processado
 *   de novo, mesmo que o provedor reenvie com outro id.
 * - O e-mail do comprador nunca entra no sistema: só o hash (buyerRef).
 */

export const COMMERCE_EVENT_TYPES: readonly CommerceEventType[] = [
  'purchase.approved',
  'purchase.refunded',
  'purchase.chargeback',
  'purchase.canceled',
  'cart.abandoned',
  'subscription.started',
  'subscription.renewed',
  'subscription.canceled',
];

export interface PlannedAction {
  kind: 'grant_access' | 'revoke_access' | 'send_email' | 'support_task' | 'notify_luis' | 'cart_recovery';
  detail: string;
  /** Nível 2: só acontece com aprovação do Luis (ex.: mensagem ao cliente). */
  requiresApproval: boolean;
  /** Integração que executa a ação; enquanto pendente, a ação fica só planejada. */
  integration: string | null;
}

export interface ProcessResult {
  eventKey: string;
  duplicate: boolean;
  sandbox: boolean;
  event: CommerceEvent;
  actions: PlannedAction[];
  ledger: LedgerEntry[];
}

const SHA256 = /^[a-f0-9]{64}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Valida e normaliza um evento (formato do contrato). Recusa e-mail em claro. */
export function parseCommerceEvent(raw: unknown): CommerceEvent {
  if (!isRecord(raw)) throw new ValidationError('evento: objeto JSON');
  if (JSON.stringify(raw).includes('@'))
    throw new ValidationError('evento com e-mail em claro: use buyerRef (sha256)');
  const buyerRef = str(raw.buyerRef, 'buyerRef');
  if (!SHA256.test(buyerRef)) throw new ValidationError('buyerRef: sha256 em hexadecimal (64 caracteres)');
  const occurredAt = str(raw.occurredAt, 'occurredAt', { pattern: ISO });
  const pm = raw.paymentMethod ?? null;
  return {
    provider: str(raw.provider, 'provider', { max: 40 }),
    providerEventId: str(raw.providerEventId, 'providerEventId', { max: 120 }),
    type: oneOf(raw.type, 'type', COMMERCE_EVENT_TYPES),
    occurredAt,
    productId: str(raw.productId, 'productId', { max: 80 }),
    offerCode: raw.offerCode === null || raw.offerCode === undefined ? null : str(raw.offerCode, 'offerCode'),
    orderId: str(raw.orderId, 'orderId', { max: 120 }),
    buyerRef,
    grossCents: int(raw.grossCents, 'grossCents', { min: 0 }) as number,
    platformFeeCents:
      raw.platformFeeCents === null || raw.platformFeeCents === undefined
        ? null
        : (int(raw.platformFeeCents, 'platformFeeCents', { min: 0 }) as number),
    currency: oneOf(raw.currency, 'currency', CURRENCIES),
    paymentMethod:
      pm === null ? null : oneOf(pm, 'paymentMethod', ['pix', 'card', 'boleto', 'other'] as const),
    isOrderBump: raw.isOrderBump === true,
    isUpsell: raw.isUpsell === true,
  };
}

/** Compara o token do webhook em tempo constante. */
export function verifyWebhookToken(received: string | undefined, expected: string | undefined): boolean {
  if (!received || !expected) return false;
  const a = crypto.createHash('sha256').update(received).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

/** Ações e lançamentos que um evento gera (função pura, testável). */
export function planCommerceEvent(
  e: CommerceEvent,
  sandbox: boolean,
): { actions: PlannedAction[]; ledger: LedgerEntry[] } {
  const day = e.occurredAt.slice(0, 10);
  const source = sandbox
    ? `sandbox:${e.provider}:${e.providerEventId}`
    : `${e.provider}:${e.providerEventId}`;
  const entry = (category: LedgerEntry['category'], cents: number, suffix: string): LedgerEntry => ({
    id: `${e.provider}:${e.orderId}:${suffix}`,
    occurredOn: day,
    settledOn: null,
    category,
    amountCents: cents,
    currency: e.currency,
    productId: e.productId,
    source,
  });
  const delivery = 'members-area';
  const email = 'email';
  const actions: PlannedAction[] = [];
  const ledger: LedgerEntry[] = [];
  switch (e.type) {
    case 'purchase.approved':
    case 'subscription.started':
    case 'subscription.renewed':
      ledger.push(entry('gross_revenue', e.grossCents, e.type));
      if (e.platformFeeCents !== null)
        ledger.push(entry('platform_fee', e.platformFeeCents, `${e.type}:fee`));
      if (e.type !== 'subscription.renewed') {
        actions.push({
          kind: 'grant_access',
          detail: `Liberar ${e.productId} para ${e.buyerRef.slice(0, 8)}…`,
          requiresApproval: false,
          integration: delivery,
        });
        actions.push({
          kind: 'send_email',
          detail: 'E-mail de acesso e onboarding (modelo aprovado pelo Luis)',
          requiresApproval: true,
          integration: email,
        });
        actions.push({
          kind: 'support_task',
          detail: 'Customer Success: onboarding e primeira dúvida',
          requiresApproval: false,
          integration: null,
        });
      }
      break;
    case 'purchase.refunded':
      ledger.push(entry('refund', e.grossCents, 'refund'));
      actions.push({
        kind: 'revoke_access',
        detail: `Revogar acesso de ${e.buyerRef.slice(0, 8)}… (reembolso)`,
        requiresApproval: false,
        integration: delivery,
      });
      actions.push({
        kind: 'support_task',
        detail: 'Customer Success: registrar motivo do reembolso (feedback)',
        requiresApproval: false,
        integration: null,
      });
      break;
    case 'purchase.chargeback':
      ledger.push(entry('chargeback', e.grossCents, 'chargeback'));
      actions.push({
        kind: 'revoke_access',
        detail: 'Revogar acesso (chargeback)',
        requiresApproval: false,
        integration: delivery,
      });
      actions.push({
        kind: 'notify_luis',
        detail: `Chargeback no pedido ${e.orderId}: revisar evidências`,
        requiresApproval: false,
        integration: null,
      });
      break;
    case 'purchase.canceled':
    case 'subscription.canceled':
      actions.push({
        kind: 'revoke_access',
        detail: 'Revogar acesso ao fim do período pago',
        requiresApproval: false,
        integration: delivery,
      });
      break;
    case 'cart.abandoned':
      actions.push({
        kind: 'cart_recovery',
        detail: 'Recuperação de carrinho: só com consentimento de contato (LGPD) e mensagem aprovada',
        requiresApproval: true,
        integration: email,
      });
      break;
  }
  return { actions, ledger };
}

/** Registro de eventos processados (mesmo banco SQLite da fila). */
export class CommerceEventStore {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    this.db.exec(`CREATE TABLE IF NOT EXISTS commerce_events (
      event_key TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      provider_event_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      type TEXT NOT NULL,
      product_id TEXT NOT NULL,
      sandbox INTEGER NOT NULL,
      received_at TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      actions TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_commerce_order_type ON commerce_events(provider, order_id, type, sandbox);`);
    const cols = (this.db.prepare('PRAGMA table_info(commerce_events)').all() as { name: string }[]).map(
      (c) => c.name,
    );
    if (!cols.includes('ledger'))
      this.db.exec("ALTER TABLE commerce_events ADD COLUMN ledger TEXT NOT NULL DEFAULT '[]'");
  }

  /**
   * Lançamentos planejados pelos eventos de sandbox. Nunca entram no ledger real: servem para
   * testar o resumo e a recomendação financeira com dados marcados como simulados.
   */
  sandboxLedger(): LedgerEntry[] {
    return (
      this.db.prepare('SELECT ledger FROM commerce_events WHERE sandbox = 1 ORDER BY received_at').all() as {
        ledger: string;
      }[]
    ).flatMap((r) => JSON.parse(r.ledger) as LedgerEntry[]);
  }

  /**
   * Processa um evento uma única vez. `connected` diz se a integração do provedor está conectada
   * e com token conferido; sem isso, só sandbox.
   */
  process(raw: unknown, opts: { sandbox: boolean; connected: boolean; now?: Date }): ProcessResult {
    const event = parseCommerceEvent(raw);
    if (!opts.sandbox && !opts.connected)
      throw new PermissionDeniedError(
        `Integração ${event.provider} não conectada: eventos reais são recusados (só sandbox nesta etapa).`,
      );
    const eventKey = `${event.provider}:${event.providerEventId}`;
    const hash = crypto.createHash('sha256').update(JSON.stringify(event)).digest('hex');
    const plan = planCommerceEvent(event, opts.sandbox);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const byKey = this.db
        .prepare('SELECT payload_hash FROM commerce_events WHERE event_key = ?')
        .get(eventKey) as { payload_hash: string } | undefined;
      if (byKey) {
        this.db.exec('COMMIT');
        if (byKey.payload_hash !== hash)
          throw new ConflictError(
            `Evento ${eventKey} já processado com conteúdo diferente: revisar manualmente`,
          );
        return { eventKey, duplicate: true, sandbox: opts.sandbox, event, actions: [], ledger: [] };
      }
      const byOrder = this.db
        .prepare(
          'SELECT event_key FROM commerce_events WHERE provider = ? AND order_id = ? AND type = ? AND sandbox = ?',
        )
        .get(event.provider, event.orderId, event.type, opts.sandbox ? 1 : 0) as
        | { event_key: string }
        | undefined;
      if (byOrder) {
        this.db.exec('COMMIT');
        return {
          eventKey: byOrder.event_key,
          duplicate: true,
          sandbox: opts.sandbox,
          event,
          actions: [],
          ledger: [],
        };
      }
      this.db
        .prepare(
          'INSERT INTO commerce_events (event_key, provider, provider_event_id, order_id, type, product_id, sandbox, received_at, payload_hash, actions, ledger) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .run(
          eventKey,
          event.provider,
          event.providerEventId,
          event.orderId,
          event.type,
          event.productId,
          opts.sandbox ? 1 : 0,
          (opts.now ?? new Date()).toISOString(),
          hash,
          JSON.stringify(plan.actions),
          JSON.stringify(plan.ledger),
        );
      this.db.exec('COMMIT');
    } catch (err) {
      if (this.db.isTransaction) this.db.exec('ROLLBACK');
      throw err;
    }
    return { eventKey, duplicate: false, sandbox: opts.sandbox, event, ...plan };
  }

  list(
    limit = 20,
  ): { eventKey: string; type: string; orderId: string; sandbox: boolean; receivedAt: string }[] {
    return (
      this.db
        .prepare(
          'SELECT event_key, type, order_id, sandbox, received_at FROM commerce_events ORDER BY received_at DESC LIMIT ?',
        )
        .all(limit) as Record<string, unknown>[]
    ).map((r) => ({
      eventKey: String(r.event_key),
      type: String(r.type),
      orderId: String(r.order_id),
      sandbox: Number(r.sandbox) === 1,
      receivedAt: String(r.received_at),
    }));
  }
}
