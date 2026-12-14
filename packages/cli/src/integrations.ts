import {
  Ga4Client,
  HotmartApi,
  INTEGRATIONS,
  integration,
  loadIntegrationSettings,
  MetaAdsReader,
  MetaPixelClient,
  ProbeUnavailable,
  ResendSender,
  runProbe,
} from '../../integrations/src/index.ts';
import {
  deliverOutbox,
  integrationAlerts,
  integrationCenter,
  notifyOps,
  queueSummary,
  recordCheck,
  runConversionJobs,
} from '../../sales/src/integrations.ts';
import { reconcile } from '../../sales/src/reports.ts';
import type { Env } from '../../sales/src/store.ts';
import { ValidationError } from '../../shared/src/index.ts';
import { openSalesDb } from './sales.ts';
import type { CliArgs, TeamContext } from './team.ts';

/**
 * `me integrations`: central de integrações na CLI (Etapa 09). Credenciais vêm só do ambiente
 * (.env); nada aqui imprime valor de credencial. Uso em fluxo real (envio de e-mail, conversões,
 * sincronização) exige a integração ativada pelo Luis em configs/integrations.json.
 */

const flag = (a: CliArgs, k: string): string | undefined =>
  typeof a.flags[k] === 'string' ? (a.flags[k] as string) : undefined;

function envOf(a: CliArgs, allowProd: boolean): Env {
  const e = flag(a, 'env') ?? 'teste';
  if (e === 'teste') return e;
  if (e === 'producao' && allowProd) return e;
  throw new ValidationError(
    allowProd
      ? '--env teste|producao'
      : 'Só o ambiente de teste opera nesta etapa: produção depende do lançamento aprovado pelo Luis.',
  );
}

const v = (k: string) => (process.env[k] ?? '').trim();

export const USAGE = `me integrations status [--env teste|producao]
  me integrations check <id>|--all [--env teste|producao]
  me integrations env-example
  me integrations send-emails [--limit N]
  me integrations conversions [--limit N]
  me integrations sync-hotmart [--days 30]
  me integrations meta-insights --from AAAA-MM-DD --to AAAA-MM-DD
  me integrations alerts [--notify]`;

export async function integrationsCmd(
  ctx: TeamContext,
  sub: string,
  a: CliArgs,
  rest: string[],
): Promise<number> {
  const { rootDir, dataDir } = ctx.config;
  const settings = loadIntegrationSettings(rootDir);
  switch (sub || 'status') {
    case 'status': {
      const env = envOf(a, true);
      const db = openSalesDb(dataDir, env);
      try {
        const rows = integrationCenter(db, env, settings);
        ctx.out(`Integrações (${env}). Nada aparece conectado sem teste real registrado.`);
        for (const r of rows) {
          const act = r.enabled === null ? '' : r.enabled ? ' [ativada]' : ' [desligada]';
          const miss = r.view.missing.length ? ` faltam: ${r.view.missing.join(', ')}` : '';
          ctx.out(
            `${r.info.id.padEnd(12)} ${r.view.label.padEnd(30)} ${r.info.need.padEnd(11)}${act}${miss}`,
          );
        }
        const alerts = integrationAlerts(db, env, rows);
        if (alerts.length) {
          ctx.out('\nAlertas:');
          for (const al of alerts) ctx.out(`  [${al.level}] ${al.message}`);
        }
        const q = queueSummary(db, env);
        ctx.out(
          `\nOutbox: ${q.prepared} e-mail(s) preparado(s). Conversões na fila: ${q.conversions.reduce((s, c) => s + (c.status === 'queued' || c.status === 'retry' ? c.n : 0), 0)}.`,
        );
        return 0;
      } finally {
        db.close();
      }
    }
    case 'check': {
      const env = envOf(a, true);
      const ids = a.flags.all
        ? INTEGRATIONS.filter((i) => i.probe === 'api' || i.probe === 'local').map((i) => i.id)
        : [rest[0] ?? ''];
      if (!ids[0]) throw new ValidationError('me integrations check <id> ou --all');
      const db = openSalesDb(dataDir, env);
      let bad = 0;
      try {
        for (const id of ids) {
          if (!integration(id)) throw new ValidationError(`integração desconhecida: ${id}`);
          try {
            const rec = await runProbe(id, { rootDir });
            recordCheck(db, env, rec, 'cli');
            ctx.out(`${id}: ${rec.ok ? 'PASSOU' : 'FALHOU'} (${rec.outcome}) ${rec.detail}`);
            if (!rec.ok) bad++;
          } catch (e) {
            if (!(e instanceof ProbeUnavailable)) throw e;
            ctx.out(`${id}: NÃO TESTADO: ${e.message}`);
          }
        }
        return bad ? 1 : 0;
      } finally {
        db.close();
      }
    }
    case 'env-example': {
      ctx.out('# Integrações externas (Etapa 09). Só NOMES: valores ficam no .env local, nunca no Git.');
      for (const i of INTEGRATIONS) {
        const names = [...i.envVars, ...(i.optionalEnv ?? [])];
        if (!names.length) continue;
        ctx.out(`\n# ${i.name} (${i.need})`);
        for (const n of i.envVars) ctx.out(`${n}=`);
        for (const n of i.optionalEnv ?? []) ctx.out(`# ${n}=   (opcional)`);
      }
      return 0;
    }
    case 'send-emails': {
      const env = envOf(a, false);
      const sender = new ResendSender({ apiKey: v('EMAIL_PROVIDER_API_KEY'), from: v('EMAIL_FROM') });
      const db = openSalesDb(dataDir, env);
      try {
        const r = await deliverOutbox(db, {
          sender,
          settings,
          environment: env,
          testRecipients: v('EMAIL_TEST_RECIPIENTS').split(','),
          limit: Number(flag(a, 'limit') ?? 50),
        });
        ctx.out(
          `Enviados ${r.sent}, nova tentativa ${r.retry}, falharam ${r.failed}, fora da lista de teste ${r.skippedTestEnv}, marketing não liberado ${r.skippedMarketing}, cancelados sem consentimento ${r.canceledNoConsent}. Restam hoje: ${r.remainingToday}.`,
        );
        if (r.stoppedBy) ctx.out(`Rodada interrompida: ${r.stoppedBy}`);
        return r.stoppedBy && !r.stoppedBy.startsWith('limite') ? 1 : 0;
      } finally {
        db.close();
      }
    }
    case 'conversions': {
      const env = envOf(a, false);
      const clients = {
        ga4: settings.ga4.enabled
          ? new Ga4Client({ measurementId: v('GA4_MEASUREMENT_ID'), apiSecret: v('GA4_API_SECRET') })
          : undefined,
        meta: settings['meta-pixel'].enabled
          ? new MetaPixelClient({
              accessToken: v('META_CAPI_ACCESS_TOKEN'),
              pixelId: v('META_PIXEL_ID'),
              version: v('META_GRAPH_VERSION') || undefined,
            })
          : undefined,
        metaTestEventCode: env === 'teste' ? v('META_TEST_EVENT_CODE') || undefined : undefined,
      };
      if (!clients.ga4 && !clients.meta)
        return ctx.out(
          'Nenhuma plataforma de conversão ativada em configs/integrations.json (ga4, meta-pixel).',
        );
      const db = openSalesDb(dataDir, env);
      try {
        const r = await runConversionJobs(db, env, clients, { limit: Number(flag(a, 'limit') ?? 50) });
        ctx.out(
          `Conversões: enviadas ${r.sent}, nova tentativa ${r.retry}, descartadas ${r.dead}, aguardando plataforma ${r.waiting}.`,
        );
        for (const s of r.stopped) ctx.out(`  interrompida: ${s}`);
        return r.stopped.length ? 1 : 0;
      } finally {
        db.close();
      }
    }
    case 'sync-hotmart': {
      const env = envOf(a, false);
      if (!settings['hotmart-api'].enabled)
        throw new ValidationError('hotmart-api desligada em configs/integrations.json (ativação é do Luis).');
      const days = Number(flag(a, 'days') ?? 30);
      if (!Number.isInteger(days) || days < 1 || days > 90) throw new ValidationError('--days entre 1 e 90');
      const api = new HotmartApi({
        clientId: v('HOTMART_CLIENT_ID'),
        clientSecret: v('HOTMART_CLIENT_SECRET'),
        basic: v('HOTMART_BASIC_TOKEN'),
        env: v('HOTMART_API_ENV') === 'producao' ? 'producao' : 'sandbox',
      });
      const to = new Date();
      const sales = await api.salesHistory({ from: new Date(to.getTime() - days * 86400_000), to });
      const db = openSalesDb(dataDir, env);
      try {
        recordCheck(
          db,
          env,
          {
            integration: 'hotmart-api',
            ok: true,
            outcome: api.env === 'sandbox' ? 'validated_test' : 'connected',
            detail: `sincronização: ${sales.length} venda(s) lidas`,
            at: to.toISOString(),
          },
          'cli',
        );
        return ctx.out(
          JSON.stringify(
            { api: api.env, vendas: sales.length, conciliacao: reconcile(db, env, 'hotmart', sales) },
            null,
            2,
          ),
        );
      } finally {
        db.close();
      }
    }
    case 'meta-insights': {
      if (!settings['meta-ads'].enabled)
        throw new ValidationError('meta-ads desligada em configs/integrations.json (ativação é do Luis).');
      const reader = new MetaAdsReader({
        accessToken: v('META_ADS_ACCESS_TOKEN'),
        adAccountId: v('META_AD_ACCOUNT_ID'),
        version: v('META_GRAPH_VERSION') || undefined,
      });
      const from = flag(a, 'from');
      const to = flag(a, 'to');
      if (!from || !to) throw new ValidationError('--from e --to (AAAA-MM-DD)');
      return ctx.out(JSON.stringify(await reader.getDailyMetrics({ from, to }), null, 2));
    }
    case 'alerts': {
      const env = envOf(a, false);
      const db = openSalesDb(dataDir, env);
      try {
        const alerts = integrationAlerts(db, env, integrationCenter(db, env, settings));
        if (!alerts.length) ctx.out('Nenhum alerta.');
        for (const al of alerts) ctx.out(`[${al.level}] ${al.message}`);
        if (a.flags.notify) {
          const to = v('OPS_ALERT_EMAIL');
          if (!to) throw new ValidationError('OPS_ALERT_EMAIL ausente no .env');
          const r = await notifyOps(
            db,
            env,
            new ResendSender({ apiKey: v('EMAIL_PROVIDER_API_KEY'), from: v('EMAIL_FROM') }),
            to,
            alerts,
            settings,
          );
          ctx.out(`Notificação: ${r}`);
        }
        return 0;
      } finally {
        db.close();
      }
    }
    default:
      throw new ValidationError(`Uso:\n  ${USAGE}`);
  }
}
