/**
 * Contratos das integrações externas. Nenhuma está conectada nesta etapa: os adaptadores reais
 * serão escritos na etapa de conexão, implementando estas interfaces. Valores em centavos.
 */
import type { Currency } from '../../finance/src/index.ts';

// ---------------- Comércio (Hotmart e similares) ----------------

export type CommerceEventType =
  | 'purchase.approved'
  | 'purchase.refunded'
  | 'purchase.chargeback'
  | 'purchase.canceled'
  | 'cart.abandoned'
  | 'subscription.started'
  | 'subscription.renewed'
  | 'subscription.canceled';

/** Evento normalizado, independente da plataforma. Sem dados pessoais em claro. */
export interface CommerceEvent {
  provider: string;
  providerEventId: string;
  type: CommerceEventType;
  occurredAt: string;
  productId: string; // id interno do produto (products/<slug>)
  offerCode: string | null; // plano/oferta (principal, order bump, upsell...)
  orderId: string;
  /** Hash do e-mail do comprador (sha256), para deduplicar e controlar acesso sem guardar o e-mail em logs. */
  buyerRef: string;
  grossCents: number;
  platformFeeCents: number | null;
  currency: Currency;
  paymentMethod: 'pix' | 'card' | 'boleto' | 'other' | null;
  isOrderBump: boolean;
  isUpsell: boolean;
}

export interface CheckoutProvider {
  readonly name: string;
  /** Verifica a autenticidade do webhook (token/assinatura) em tempo constante. */
  verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): boolean;
  /** Converte o payload da plataforma no evento normalizado; lança ValidationError se inválido. */
  parseWebhook(rawBody: string): CommerceEvent;
}

// ---------------- Entrega e área de membros ----------------

export interface DeliveryProvider {
  readonly name: string;
  grantAccess(input: { productId: string; buyerRef: string; orderId: string }): Promise<{ accessId: string }>;
  revokeAccess(input: {
    productId: string;
    buyerRef: string;
    orderId: string;
    reason: 'refund' | 'chargeback' | 'canceled';
  }): Promise<void>;
}

// ---------------- Anúncios (somente leitura por agentes) ----------------

export interface AdMetrics {
  campaignId: string;
  date: string;
  spendCents: number;
  impressions: number;
  clicks: number;
  conversions: number;
  conversionValueCents: number;
  currency: Currency;
}

export interface AdsReader {
  readonly name: string;
  getDailyMetrics(range: { from: string; to: string }): Promise<AdMetrics[]>;
}

/** Alterar orçamento/ativar campanha: só via tarefa aprovada pelo Luis (ação sensível change_budget/spend_money). */
export interface AdsWriter {
  readonly name: string;
  applyApprovedBudget(input: {
    campaignId: string;
    dailyBudgetCents: number;
    approvalTaskId: string;
  }): Promise<void>;
}

// ---------------- E-mail ----------------

export interface EmailMessage {
  to: string;
  subject: string;
  html?: string;
  text?: string;
  /** Ex.: List-Unsubscribe e List-Unsubscribe-Post (RFC 8058) nos e-mails de marketing. */
  headers?: Record<string, string>;
  kind: 'transactional' | 'marketing';
}

export interface EmailSender {
  readonly name: string;
  /** Marketing exige opt-in e aprovação (send_email). Transacional (entrega, recibo) segue o fluxo da venda. */
  send(
    message: EmailMessage,
    ctx: { approvalTaskId?: string; idempotencyKey?: string },
  ): Promise<{ messageId: string }>;
}

// ---------------- Executor de agentes ----------------

export interface AgentRunResult {
  /** rate_limited: o provedor recusou por limite de uso da conta (não conta como tentativa). */
  status: 'done' | 'failed' | 'needs_person' | 'timed_out' | 'unreachable' | 'rate_limited';
  exitCode: number;
  output: string;
  /** Custo informado pelo executor (USD). null quando o executor não informa. */
  costUsd?: number | null;
  turns?: number | null;
}

export interface AgentRunOptions {
  timeoutMs: number;
  idempotencyKey?: string;
  /** Id do agente no MoneyEngine (o executor traduz para o nome dele). */
  agentId?: string;
  maxBudgetUsd?: number;
  maxTurns?: number;
  /** Regras de ferramentas pré-aprovadas (Claude Code headless). */
  allowedTools?: string[];
}

export interface AgentExecutor {
  readonly name: string;
  isAvailable(): Promise<{ available: boolean; detail: string }>;
  run(agent: string, prompt: string, opts: AgentRunOptions): Promise<AgentRunResult>;
}
