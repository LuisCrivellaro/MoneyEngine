import type { Ga4Client, Ga4Payload } from '../../integrations/src/adapters/ga4.ts';
import type { MetaPixelClient } from '../../integrations/src/adapters/meta.ts';
import type { EmailSender } from '../../integrations/src/contracts.ts';
import { IntegrationError, redact } from '../../integrations/src/http.ts';
import {
  type CheckRecord,
  type ConnectionView,
  deriveConnection,
  envPresence,
  INTEGRATIONS,
  type IntegrationInfo,
} from '../../integrations/src/registry.ts';
import type { IntegrationSettings } from '../../integrations/src/settings.ts';
import type { Env, SalesDb } from './store.ts';

/**
 * Central de integrações (Etapa 09), do lado do banco de vendas:
 * - registro dos testes de conexão (evidência da situação mostrada na central);
 * - envio do outbox de e-mails com limite diário, idempotência e novas tentativas;
 * - trabalhador da fila de conversões (GA4, Meta);
 * - alertas de falha.
 * Uma integração com problema só para o próprio trabalho: as outras seguem.
 */

export const MAX_JOB_ATTEMPTS = 5;
const backoff = (attempts: number, now: Date) =>
  new Date(now.getTime() + Math.min(2 ** attempts, 60) * 60_000).toISOString();

// ---------------- testes de conexão ----------------

export function recordCheck(db: SalesDb, env: Env, rec: CheckRecord, actor: string) {
  db.run(
    'INSERT INTO integration_checks (integration, ok, outcome, detail, at, actor, environment) VALUES (?,?,?,?,?,?,?)',
    rec.integration,
    rec.ok ? 1 : 0,
    rec.outcome,
    redact(rec.detail).slice(0, 400),
    rec.at,
    actor,
    env,
  );
  db.audit(actor, rec.ok ? 'integracao_teste_ok' : 'integracao_teste_falhou', rec.integration, rec.outcome);
}

type CheckRow = {
  integration: string;
  ok: number;
  outcome: string;
  detail: string;
  at: string;
  actor: string;
};
const toRecord = (r: CheckRow): CheckRecord => ({
  integration: r.integration,
  ok: r.ok === 1,
  outcome: r.outcome as CheckRecord['outcome'],
  detail: r.detail,
  at: r.at,
});

export function lastCheck(db: SalesDb, env: Env, id: string): CheckRecord | null {
  const r = db.get<CheckRow>(
    'SELECT integration, ok, outcome, detail, at, actor FROM integration_checks WHERE integration = ? AND environment = ? ORDER BY id DESC LIMIT 1',
    id,
    env,
  );
  return r ? toRecord(r) : null;
}

export function lastSuccess(db: SalesDb, env: Env, id: string): string | null {
  return (
    db.get<{ at: string }>(
      'SELECT at FROM integration_checks WHERE integration = ? AND environment = ? AND ok = 1 ORDER BY id DESC LIMIT 1',
      id,
      env,
    )?.at ?? null
  );
}

export function checkHistory(db: SalesDb, env: Env, limit = 30) {
  return db.all<CheckRow>(
    'SELECT integration, ok, outcome, detail, at, actor FROM integration_checks WHERE environment = ? ORDER BY id DESC LIMIT ?',
    env,
    limit,
  );
}

/** Evidência de webhook real: o primeiro evento aceito com o hottok do .env vira teste registrado. */
export function recordWebhookEvidence(db: SalesDb, env: Env, at: string) {
  const last = lastCheck(db, env, 'hotmart');
  if (last?.ok && Date.parse(at) - Date.parse(last.at) < 3600_000) return; // no máximo 1 registro/hora
  recordCheck(
    db,
    env,
    {
      integration: 'hotmart',
      ok: true,
      outcome: env === 'producao' ? 'validated_production' : 'validated_test',
      detail: `webhook recebido e autenticado com o hottok real (ambiente ${env})`,
      at,
    },
    'hotmart',
  );
}

// ---------------- visão da central ----------------

export interface CenterRow {
  info: IntegrationInfo;
  view: ConnectionView;
  enabled: boolean | null; // null: não tem ativação (sempre ligada ou sem uso real)
  lastSync: string | null;
  present: string[];
}

export function integrationCenter(
  db: SalesDb,
  env: Env,
  settings: IntegrationSettings,
  processEnv: NodeJS.ProcessEnv = process.env,
  now = new Date(),
): CenterRow[] {
  return INTEGRATIONS.map((info) => {
    const names = [...info.envVars, ...(info.optionalEnv ?? [])];
    const present = envPresence(names, processEnv);
    const view = deriveConnection(info, present, lastCheck(db, env, info.id), now);
    const enabled = info.id in settings ? settings[info.id as keyof IntegrationSettings].enabled : null;
    return { info, view, enabled, lastSync: lastSuccess(db, env, info.id), present: [...present] };
  });
}

// ---------------- envio do outbox ----------------

export interface OutboxRunOptions {
  sender: EmailSender;
  settings: IntegrationSettings;
  environment: Env;
  /** Ambiente de teste: só estes destinatários recebem (EMAIL_TEST_RECIPIENTS). */
  testRecipients: string[];
  limit?: number;
  now?: Date;
}

export interface OutboxRunResult {
  sent: number;
  failed: number;
  retry: number;
  skippedTestEnv: number;
  skippedMarketing: number;
  canceledNoConsent: number;
  remainingToday: number;
  stoppedBy: string | null;
}

const UNSUB = /https?:\/\/[^\s]+\/descadastro\?r=[a-f0-9]{64}&t=[a-f0-9]{40}/;

export function sentToday(db: SalesDb, env: Env, now: Date) {
  const day = now.toISOString().slice(0, 10);
  return (
    db.get<{ n: number }>(
      "SELECT COUNT(*) n FROM email_sends WHERE status = 'sent' AND environment = ? AND sent_at >= ?",
      env,
      `${day}T00:00:00.000Z`,
    )?.n ?? 0
  );
}

/**
 * Envia os e-mails preparados. Recusa tudo se a integração estiver desligada. Respeita o limite
 * diário, o consentimento (conferido de novo no envio) e, no ambiente de teste, a lista de
 * destinatários de teste. Falha de credencial ou disjuntor aberto interrompe a rodada (sem
 * insistir); outras falhas reagendam o item com espera crescente, até 5 tentativas.
 */
export async function deliverOutbox(db: SalesDb, o: OutboxRunOptions): Promise<OutboxRunResult> {
  if (!o.settings.email.enabled)
    throw new IntegrationError(
      'email',
      'blocked',
      'envio desligado em configs/integrations.json (email.enabled)',
    );
  const now = o.now ?? new Date();
  const iso = now.toISOString();
  const res: OutboxRunResult = {
    sent: 0,
    failed: 0,
    retry: 0,
    skippedTestEnv: 0,
    skippedMarketing: 0,
    canceledNoConsent: 0,
    remainingToday: 0,
    stoppedBy: null,
  };
  let remaining = Math.max(0, o.settings.email.dailyLimit - sentToday(db, o.environment, now));
  const allowed = new Set(o.testRecipients.map((r) => r.trim().toLowerCase()).filter(Boolean));
  const rows = db.all<{
    id: string;
    subject: string;
    body: string;
    marketing: number;
    template: string;
    email: string | null;
    ref: string | null;
    attempts: number | null;
  }>(
    `SELECT o.id, o.subject, o.body, o.marketing, o.template, c.email, c.ref, s.attempts
     FROM email_outbox o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN email_sends s ON s.outbox_id = o.id
     WHERE o.status = 'prepared' AND o.environment = ? AND (s.status IS NULL OR (s.status = 'retry' AND s.next_attempt_at <= ?))
     ORDER BY o.created_at LIMIT ?`,
    o.environment,
    iso,
    Math.min(o.limit ?? 50, 200),
  );
  const upsert = (
    id: string,
    status: string,
    attempts: number,
    extra: { next?: string | null; error?: string | null; provider?: string | null; sentAt?: string | null },
  ) =>
    db.run(
      `INSERT INTO email_sends (outbox_id, status, attempts, next_attempt_at, last_error, provider_id, sent_at, updated_at, environment) VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(outbox_id) DO UPDATE SET status = excluded.status, attempts = excluded.attempts, next_attempt_at = excluded.next_attempt_at,
       last_error = excluded.last_error, provider_id = excluded.provider_id, sent_at = excluded.sent_at, updated_at = excluded.updated_at`,
      id,
      status,
      attempts,
      extra.next ?? null,
      extra.error ?? null,
      extra.provider ?? null,
      extra.sentAt ?? null,
      iso,
      o.environment,
    );

  for (const r of rows) {
    if (remaining <= 0) {
      res.stoppedBy = 'limite diário de e-mails atingido';
      break;
    }
    if (!r.email) {
      upsert(r.id, 'dead', r.attempts ?? 0, { error: 'sem destinatário' });
      db.run("UPDATE email_outbox SET status = 'failed' WHERE id = ?", r.id);
      res.failed++;
      continue;
    }
    if (r.marketing) {
      if (!o.settings.email.allowMarketing) {
        res.skippedMarketing++;
        continue;
      }
      const consent = r.ref
        ? db.get<{ granted: number }>(
            "SELECT granted FROM consents WHERE customer_ref = ? AND kind = 'marketing'",
            r.ref,
          )
        : undefined;
      if (consent?.granted !== 1 || !UNSUB.test(r.body)) {
        db.run("UPDATE email_outbox SET status = 'canceled_opt_out' WHERE id = ?", r.id);
        res.canceledNoConsent++;
        continue;
      }
    }
    if (o.environment === 'teste' && !allowed.has(r.email.toLowerCase())) {
      res.skippedTestEnv++;
      continue;
    }
    const unsub = r.marketing ? UNSUB.exec(r.body)?.[0] : undefined;
    const attempts = (r.attempts ?? 0) + 1;
    try {
      const sent = await o.sender.send(
        {
          to: r.email,
          subject: r.subject,
          text: r.body,
          kind: r.marketing ? 'marketing' : 'transactional',
          ...(unsub
            ? {
                headers: {
                  'List-Unsubscribe': `<${unsub}>`,
                  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
                },
              }
            : {}),
        },
        { idempotencyKey: `outbox-${r.id}` },
      );
      db.tx(() => {
        upsert(r.id, 'sent', attempts, { provider: sent.messageId, sentAt: iso });
        db.run("UPDATE email_outbox SET status = 'sent' WHERE id = ?", r.id);
        db.audit('sistema', 'email_enviado', r.id, r.template);
      });
      res.sent++;
      remaining--;
    } catch (e) {
      const ie = e instanceof IntegrationError ? e : null;
      const msg = redact(ie ? `${ie.kind}: ${ie.message}` : (e as Error).message).slice(0, 300);
      if (attempts >= MAX_JOB_ATTEMPTS || ie?.kind === 'client') {
        upsert(r.id, 'dead', attempts, { error: msg });
        db.run("UPDATE email_outbox SET status = 'failed' WHERE id = ?", r.id);
        res.failed++;
      } else {
        upsert(r.id, 'retry', attempts, { error: msg, next: backoff(attempts, now) });
        res.retry++;
      }
      if (ie && ['auth', 'config', 'blocked', 'circuit_open', 'rate_limited'].includes(ie.kind)) {
        res.stoppedBy = msg;
        break;
      }
    }
  }
  res.remainingToday = remaining;
  return res;
}

// ---------------- fila de conversões ----------------

export interface ConversionClients {
  ga4?: Ga4Client;
  meta?: MetaPixelClient;
  metaTestEventCode?: string;
}

export interface ConversionRunResult {
  sent: number;
  retry: number;
  dead: number;
  waiting: number;
  stopped: string[];
}

export async function runConversionJobs(
  db: SalesDb,
  env: Env,
  clients: ConversionClients,
  opts: { now?: Date; limit?: number } = {},
): Promise<ConversionRunResult> {
  const now = opts.now ?? new Date();
  const iso = now.toISOString();
  const res: ConversionRunResult = { sent: 0, retry: 0, dead: 0, waiting: 0, stopped: [] };
  const jobs = db.all<{ id: string; integration: string; payload: string; attempts: number }>(
    "SELECT id, integration, payload, attempts FROM conversion_jobs WHERE status IN ('queued','retry') AND environment = ? AND next_attempt_at <= ? ORDER BY created_at LIMIT ?",
    env,
    iso,
    Math.min(opts.limit ?? 50, 200),
  );
  const stopped = new Set<string>();
  for (const j of jobs) {
    if (stopped.has(j.integration)) continue;
    const attempts = j.attempts + 1;
    try {
      if (j.integration === 'ga4') {
        if (!clients.ga4) {
          res.waiting++;
          continue;
        }
        await clients.ga4.send(JSON.parse(j.payload) as Ga4Payload);
      } else if (j.integration === 'meta-pixel') {
        if (!clients.meta) {
          res.waiting++;
          continue;
        }
        await clients.meta.sendEvents(
          [JSON.parse(j.payload) as { event_id: string }],
          clients.metaTestEventCode,
        );
      } else throw new IntegrationError(j.integration, 'config', 'plataforma desconhecida');
      // Enviado: o corpo (com hash de e-mail, quando houver) não fica guardado.
      db.run(
        "UPDATE conversion_jobs SET status = 'sent', attempts = ?, payload = '{}', last_error = NULL, updated_at = ? WHERE id = ?",
        attempts,
        iso,
        j.id,
      );
      res.sent++;
    } catch (e) {
      const ie = e instanceof IntegrationError ? e : null;
      const msg = redact(ie ? `${ie.kind}: ${ie.message}` : (e as Error).message).slice(0, 300);
      const dead = attempts >= MAX_JOB_ATTEMPTS || ie?.kind === 'client';
      db.run(
        'UPDATE conversion_jobs SET status = ?, attempts = ?, last_error = ?, next_attempt_at = ?, updated_at = ? WHERE id = ?',
        dead ? 'dead' : 'retry',
        attempts,
        msg,
        dead ? iso : backoff(attempts, now),
        iso,
        j.id,
      );
      if (dead) res.dead++;
      else res.retry++;
      if (ie && ['auth', 'config', 'circuit_open', 'rate_limited'].includes(ie.kind)) {
        stopped.add(j.integration);
        res.stopped.push(`${j.integration}: ${msg}`);
      }
    }
  }
  return res;
}

// ---------------- alertas ----------------

export interface IntegrationAlert {
  level: 'erro' | 'atencao';
  integration: string;
  message: string;
}

export function integrationAlerts(db: SalesDb, env: Env, rows: CenterRow[]): IntegrationAlert[] {
  const out: IntegrationAlert[] = [];
  for (const r of rows) {
    if (r.view.status === 'auth_expired')
      out.push({
        level: 'erro',
        integration: r.info.id,
        message: `${r.info.name}: credencial recusada. ${r.info.reconnect}`,
      });
    else if (r.view.status === 'connection_error')
      out.push({
        level: 'erro',
        integration: r.info.id,
        message: `${r.info.name}: último teste falhou (${r.view.lastCheck?.detail ?? ''})`,
      });
    else if (r.enabled && !['connected', 'validated_test', 'validated_production'].includes(r.view.status))
      out.push({
        level: 'atencao',
        integration: r.info.id,
        message: `${r.info.name}: ativada, mas sem teste positivo (${r.view.label}).`,
      });
  }
  const dead = (sql: string) => db.get<{ n: number }>(sql, env)?.n ?? 0;
  const deadEmails = dead("SELECT COUNT(*) n FROM email_sends WHERE status = 'dead' AND environment = ?");
  if (deadEmails)
    out.push({
      level: 'erro',
      integration: 'email',
      message: `${deadEmails} e-mail(s) não enviados após ${MAX_JOB_ATTEMPTS} tentativas.`,
    });
  const deadJobs = dead("SELECT COUNT(*) n FROM conversion_jobs WHERE status = 'dead' AND environment = ?");
  if (deadJobs)
    out.push({
      level: 'erro',
      integration: 'conversoes',
      message: `${deadJobs} conversão(ões) descartada(s) após falhas.`,
    });
  const webhookFail = db.get<{ n: number }>("SELECT COUNT(*) n FROM failures WHERE status = 'open'")?.n ?? 0;
  if (webhookFail)
    out.push({
      level: 'atencao',
      integration: 'hotmart',
      message: `${webhookFail} webhook(s) com falha aguardando reprocessamento.`,
    });
  return out;
}

export function queueSummary(db: SalesDb, env: Env) {
  return {
    emails: db.all<{ status: string; n: number }>(
      'SELECT status, COUNT(*) n FROM email_sends WHERE environment = ? GROUP BY status ORDER BY status',
      env,
    ),
    prepared:
      db.get<{ n: number }>(
        "SELECT COUNT(*) n FROM email_outbox WHERE status = 'prepared' AND environment = ?",
        env,
      )?.n ?? 0,
    conversions: db.all<{ integration: string; status: string; n: number }>(
      'SELECT integration, status, COUNT(*) n FROM conversion_jobs WHERE environment = ? GROUP BY integration, status ORDER BY integration, status',
      env,
    ),
  };
}

/**
 * Notificação operacional por e-mail para o Luis (OPS_ALERT_EMAIL), só com "ops-alerts" ativado.
 * No máximo uma mensagem por dia com o mesmo conjunto de alertas.
 */
export async function notifyOps(
  db: SalesDb,
  env: Env,
  sender: EmailSender,
  to: string,
  alerts: IntegrationAlert[],
  settings: IntegrationSettings,
  now = new Date(),
): Promise<'sent' | 'nothing' | 'already_sent' | 'disabled'> {
  if (!settings['ops-alerts'].enabled) return 'disabled';
  if (!alerts.length) return 'nothing';
  const day = now.toISOString().slice(0, 10);
  const sig = `${day}:${alerts
    .map((a) => `${a.integration}:${a.level}`)
    .sort()
    .join('|')}`.slice(0, 200);
  if (db.get("SELECT 1 FROM audit_log WHERE action = 'alerta_enviado' AND ref = ?", sig))
    return 'already_sent';
  await sender.send(
    {
      to,
      subject: `MoneyEngine (${env}): ${alerts.length} alerta(s) de integração`,
      text: `${alerts.map((a) => `[${a.level}] ${a.message}`).join('\n')}\n\nDetalhes: Command Center > Integrações.`,
      kind: 'transactional',
    },
    { idempotencyKey: `ops-${sig}`.slice(0, 250) },
  );
  db.audit('sistema', 'alerta_enviado', sig, `${alerts.length} alerta(s)`, now);
  return 'sent';
}
