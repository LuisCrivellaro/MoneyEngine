import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { closedPeriod, closePosition } from '../../finance/src/closing.ts';
import { parseFinancePolicy } from '../../finance/src/index.ts';
import { caldaScenarios } from '../../finance/src/planning.ts';
import { INTEGRATIONS, loadIntegrationSettings } from '../../integrations/src/index.ts';
import type { OpsSnapshot } from '../../sales/src/admin.ts';
import { rotateAdminToken } from '../../sales/src/auth.ts';
import { cartRecovery } from '../../sales/src/cart.ts';
import { type Catalog, findProduct, loadCatalog } from '../../sales/src/catalog.ts';
import { type DeliveryOptions, runDeliveries, scheduleFeedback } from '../../sales/src/deliveries.ts';
import { purgeOldFailures } from '../../sales/src/engine.ts';
import { recommendFunnel } from '../../sales/src/funnels.ts';
import { loadSalesPage, publishBlockers, renderSalesPage } from '../../sales/src/pages.ts';
import { financialReport, type ProviderSale, reconcile } from '../../sales/src/reports.ts';
import { createSalesServer } from '../../sales/src/server.ts';
import { type SimEvent, simulateHotmart } from '../../sales/src/simulator.ts';
import { importStatement } from '../../sales/src/statement.ts';
import { backupTargetProblem, loadOrCreateSecret, SalesDb } from '../../sales/src/store.ts';
import { ticketContext } from '../../sales/src/support.ts';
import { ValidationError } from '../../shared/src/index.ts';
import { openMarketing } from './marketing.ts';
import {
  licenseKeyEnvName,
  licensePrivateKey,
  productionServeSettings,
  startOutboxLoop,
} from './sales-prod.ts';
import type { CliArgs, TeamContext } from './team.ts';

/**
 * `me sales`: infraestrutura comercial (Etapa 08). Só o ambiente de TESTE funciona nesta etapa:
 * produção exige integrações conectadas e aprovadas (Etapa 09).
 */

const flag = (a: CliArgs, k: string): string | undefined =>
  typeof a.flags[k] === 'string' ? (a.flags[k] as string) : undefined;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Leitura e manutenção (backup, status) também valem no banco de produção, dentro da hospedagem. */
function envMaintenance(a: CliArgs): 'teste' | 'producao' {
  return flag(a, 'env') === 'producao' ? 'producao' : env(a);
}

function env(a: CliArgs): 'teste' {
  const e = flag(a, 'env') ?? 'teste';
  if (e !== 'teste')
    throw new ValidationError(
      'Só o ambiente de teste existe nesta etapa. Produção: Etapa 09, com integrações conectadas e aprovação do Luis.',
    );
  return e;
}

export function openSalesDb(dataDir: string, environment: 'teste' | 'producao') {
  return new SalesDb(path.join(dataDir, `sales-${environment}.sqlite`), loadOrCreateSecret(dataDir));
}

/** Token de teste do webhook (local, aleatório). Nunca é uma credencial da Hotmart. */
export function testHottok(dataDir: string): string {
  const f = path.join(dataDir, 'keys', 'hotmart-teste-hottok.txt');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const t = `teste_${crypto.randomUUID()}`;
  fs.writeFileSync(f, t, { mode: 0o600 });
  return t;
}

export function deliveryOptions(
  rootDir: string,
  dataDir: string,
  environment: 'teste' | 'producao' = 'teste',
): DeliveryOptions {
  return {
    licenseKey: (appId) => licensePrivateKey(dataDir, appId, environment),
    fileExists: (productId, file) =>
      /^[\w.-]{1,80}$/.test(file) &&
      fs.existsSync(path.join(rootDir, 'products', productId, 'delivery', file)),
  };
}

export function opsSnapshot(ctx: TeamContext): OpsSnapshot {
  const q = ctx.queue();
  try {
    const usage = q.usageSummary(q.dayStartIso());
    const policyFile = path.join(ctx.config.rootDir, 'configs', 'finance-policy.json');
    let approved = false;
    try {
      approved = parseFinancePolicy(JSON.parse(fs.readFileSync(policyFile, 'utf8'))).status === 'approved';
    } catch {
      approved = false;
    }
    return {
      paused: q.pauseState(),
      queue: q.stats(),
      agents: ctx
        .agents()
        .list()
        .map((d) => ({ id: d.id, name: d.name, role: d.role })),
      awaiting: q
        .list({ status: 'awaiting_approval' })
        .map((t) => ({ id: t.id, agent: t.agent, title: t.title, reason: t.approvalReason ?? null })),
      failed: q
        .list({ status: 'failed' })
        .map((t) => ({ id: t.id, agent: t.agent, title: t.title, error: t.lastError ?? null })),
      blocked: q.list({ status: 'blocked' }).map((t) => ({ id: t.id, agent: t.agent, title: t.title })),
      costTodayUsd: usage.reduce((s, u) => s + u.costUsd, 0),
      dailyBudgetUsd: ctx.config.limits.execution.dailyBudgetUsd,
      runsToday: usage.map((u) => ({ agent: u.agent, runs: u.runs, costUsd: u.costUsd })),
      integrations: INTEGRATIONS.map((i) => ({ id: i.id, name: i.name, status: i.status })),
      limits: { ...ctx.config.limits.execution },
      financePolicyApproved: approved,
    };
  } finally {
    q.close();
  }
}

/** Os 14 passos do lançamento (workflows/product-launch) com o estado verificado de cada um. */
export function launchChecklist(rootDir: string, cat: Catalog, productId: string) {
  const p = findProduct(cat, productId);
  const brand = cat.brands.find((b) => b.id === p.brandId);
  const content = loadSalesPage(rootDir, productId);
  const exists = (rel: string | undefined) => !!rel && fs.existsSync(path.join(rootDir, rel));
  const blockers = brand ? publishBlockers(p, brand, content) : ['marca ausente'];
  const main = p.offers.find((o) => o.kind === 'main');
  const steps: [string, boolean, string][] = [
    [
      'Produto aprovado',
      fs.existsSync(path.join(rootDir, 'products', productId, 'product.json')),
      'product.json e decisão do Luis no cofre',
    ],
    [
      'Identidade comercial',
      !!brand && exists(`products/${productId}/design/tokens.css`),
      'marca em configs/brands.json e tokens de design',
    ],
    ['Página de vendas', !!content, 'sales/page.json renderiza sem erro'],
    ['Oferta definida', !!main, 'oferta principal em commerce.json'],
    ['Preço configurado', !!main?.prices.BRL, 'preço em centavos na oferta principal'],
    [
      'Checkout preparado',
      !!p.checkout.liveUrl,
      p.checkout.liveUrl ? 'link real' : 'só simulação local (Hotmart na Etapa 09)',
    ],
    ['Entrega configurada', !!p.delivery.kind, `formato ${p.delivery.kind}`],
    ['Documentação', exists(p.delivery.docsPath), p.delivery.docsPath ?? 'docsPath ausente'],
    [
      'Atendimento',
      exists(p.support.kbPath) && !!(p.support.channel ?? brand?.supplier.supportEmail),
      'base de conhecimento e canal de atendimento',
    ],
    ['Tracking', !!content, 'eventos primários na página; pixels só na Etapa 09'],
    ['Auditoria', false, 'tarefa do Auditor (audit.compliance) com aprovação registrada'],
    ['Aprovação humana', p.status === 'published', 'aprovação do Luis pela fila (approvals)'],
    [
      'Publicação autorizada',
      p.status === 'published' && blockers.length === 0,
      blockers.length ? `bloqueios: ${blockers.join('; ')}` : 'pronto',
    ],
    ['Monitoramento', p.status === 'published', 'Command Center e relatório semanal'],
  ];
  return {
    productId,
    steps: steps.map(([step, done, note], i) => ({ n: i + 1, step, done, note })),
    blockers,
  };
}

export async function salesCmd(
  ctx: TeamContext,
  sub: string | undefined,
  a: CliArgs,
  rest: string[],
): Promise<number> {
  const { rootDir, dataDir } = ctx.config;
  const cat = () => loadCatalog(rootDir);
  switch (sub) {
    case 'check': {
      const c = cat();
      if (!c.products.length) return ctx.out('Nenhum produto com commerce.json.');
      let bad = 0;
      for (const p of c.products) {
        const brand = c.brands.find((b) => b.id === p.brandId);
        const content = loadSalesPage(rootDir, p.productId);
        let render = 'sem página';
        if (content && brand)
          try {
            renderSalesPage({ product: p, brand, content, environment: 'teste', baseUrl: null });
            render = 'página ok';
          } catch (e) {
            bad++;
            render = `ERRO na página: ${(e as Error).message}`;
          }
        const main = p.offers.find((o) => o.kind === 'main');
        const rec = recommendFunnel({
          priceCents: main?.prices.BRL ?? 0,
          monetization: p.monetization,
          hasDemoMedia: !!content?.screens.length,
          hasVideo: !!content?.video,
          hasFreeVersion: false,
          bundleItems: 0,
        });
        ctx.out(
          `${p.productId} (${brand?.name}): ${render}; funil ${p.funnel} (recomendado: ${rec.id}, ${rec.reason})`,
        );
        for (const b of brand ? publishBlockers(p, brand, content) : ['marca ausente'])
          ctx.out(`   bloqueio para publicar: ${b}`);
      }
      return bad ? 1 : 0;
    }
    case 'admin-token': {
      const t = rotateAdminToken(dataDir);
      ctx.out('Token novo do Command Center (aparece só agora; o anterior deixou de valer):');
      return ctx.out(t);
    }
    case 'serve': {
      const prod = flag(a, 'env') === 'producao';
      // Produção só com as variáveis da hospedagem conferidas (ver docs/lancamento/hospedagem.md).
      const p = prod ? productionServeSettings(process.env, flag(a, 'port')) : null;
      const environment: 'teste' | 'producao' = prod ? 'producao' : env(a);
      const port = p?.port ?? Number(flag(a, 'port') ?? 4180);
      if (!Number.isInteger(port) || port < 1024) throw new ValidationError('--port: inteiro >= 1024');
      const host = p?.host ?? '127.0.0.1';
      const db = openSalesDb(dataDir, environment);
      const baseUrl = p?.publicUrl ?? `http://127.0.0.1:${port}`;
      const settings = loadIntegrationSettings(rootDir);
      const log = (l: string) => process.stderr.write(`${new Date().toISOString()} ${l}\n`);
      const { server } = createSalesServer({
        rootDir,
        dataDir,
        db,
        catalog: cat(),
        environment,
        baseUrl,
        clientIpHeader: p?.clientIpHeader,
        hotmartToken: environment === 'teste' ? testHottok(dataDir) : null,
        hotmartRealToken: p?.hottok ?? (process.env.HOTMART_WEBHOOK_HOTTOK?.trim() || null),
        integrationSettings: settings,
        delivery: deliveryOptions(rootDir, dataDir, environment),
        marketing: openMarketing(dataDir),
        ops: () => {
          try {
            return opsSnapshot(ctx);
          } catch {
            return null;
          }
        },
        extraLedger: () => [], // O livro real não pertence ao ambiente de teste.
        log,
      });
      await new Promise<void>((resolve) => server.listen(port, host, resolve));
      // E-mails (licença, acesso, reembolso): em produção o próprio servidor esvazia a fila a cada
      // minuto, só com o e-mail ligado em configs/integrations.json e a chave do Resend presente.
      const mailer = prod ? startOutboxLoop(db, settings, log) : null;
      ctx.out(
        `Vendas (${prod ? 'PRODUÇÃO' : 'TESTE'}) em ${baseUrl}${prod ? ` (escutando em ${host}:${port})` : ''}`,
      );
      ctx.out(
        `  vitrine: ${baseUrl}/  ·  área do cliente: ${baseUrl}/conta  ·  Command Center: ${baseUrl}/admin/`,
      );
      if (prod) {
        ctx.out(
          `  e-mails automáticos: ${mailer ? 'ligados' : 'desligados (email.enabled ou EMAIL_PROVIDER_API_KEY)'}`,
        );
        // O servidor sobe para homologar a hospedagem, mas diz em voz alta o que ainda impede vender.
        const c = cat();
        for (const prd of c.products) {
          const brand = c.brands.find((b) => b.id === prd.brandId);
          const blockers = brand
            ? publishBlockers(prd, brand, loadSalesPage(rootDir, prd.productId))
            : ['marca ausente'];
          const appId = prd.delivery.kind === 'license' ? prd.delivery.appId : undefined;
          if (appId && !licensePrivateKey(dataDir, appId, 'producao'))
            blockers.push(`chave de licença de produção ausente (${licenseKeyEnvName(appId)})`);
          for (const b of blockers) ctx.out(`  AINDA NÃO VENDE ${prd.productId}: ${b}`);
        }
      }
      ctx.out('  Token do Command Center: npm run me -- sales admin-token (gera um novo).');
      ctx.out('  Ctrl+C para parar.');
      await new Promise<void>((resolve) => {
        const stop = () => server.close(() => resolve());
        process.once('SIGINT', stop);
        process.once('SIGTERM', stop); // a hospedagem para o contêiner com SIGTERM
      });
      if (mailer) clearInterval(mailer);
      db.close();
      return 0;
    }
    case 'simulate': {
      const environment = env(a);
      const event = (rest[0] ?? '').toUpperCase() as SimEvent;
      const c = cat();
      const product = findProduct(c, flag(a, 'product') ?? '');
      const email = flag(a, 'email');
      if (!email) throw new ValidationError('--email obrigatório (e-mail de teste)');
      const db = openSalesDb(dataDir, environment);
      try {
        const { processWebhook } = createSalesServer({
          rootDir,
          dataDir,
          db,
          catalog: c,
          environment,
          baseUrl: 'http://127.0.0.1:4180',
          hotmartToken: testHottok(dataDir),
          delivery: deliveryOptions(rootDir, dataDir),
        });
        const body = simulateHotmart({
          event,
          product,
          email,
          transaction: flag(a, 'transaction'),
          offerCode: flag(a, 'offer'),
        });
        const r = await processWebhook({ 'x-hotmart-hottok': testHottok(dataDir) }, body);
        return ctx.out(JSON.stringify(r));
      } finally {
        db.close();
      }
    }
    case 'deliver':
    case 'reprocess': {
      const environment = env(a);
      const db = openSalesDb(dataDir, environment);
      try {
        const { reprocess, ctx: ectx } = createSalesServer({
          rootDir,
          dataDir,
          db,
          catalog: cat(),
          environment,
          baseUrl: 'http://127.0.0.1:4180',
          hotmartToken: testHottok(dataDir),
          delivery: deliveryOptions(rootDir, dataDir),
        });
        if (sub === 'deliver') {
          const r = await runDeliveries(ectx, deliveryOptions(rootDir, dataDir));
          const fb = scheduleFeedback(ectx);
          const cr = cartRecovery(ectx, { rootDir });
          const purged = purgeOldFailures(ectx.db);
          return ctx.out(
            `Entregas: ${r.delivered} feitas, ${r.failed} com falha, ${r.waiting} esperando pessoa. Feedback preparado: ${fb}.\n` +
              `Carrinhos: ${cr.prepared} mensagens preparadas, ${cr.blocked} sem consentimento, ${cr.closed} encerrados, ${cr.waiting} aguardando o prazo. Nada é enviado.` +
              (purged ? `\nFalhas antigas descartadas (corpo apagado): ${purged}.` : ''),
          );
        }
        return ctx.out(JSON.stringify(await reprocess(flag(a, 'by') ?? 'cli')));
      } finally {
        db.close();
      }
    }
    case 'scenarios':
      return ctx.out(JSON.stringify(caldaScenarios(), null, 2));
    case 'statement': {
      const environment = env(a);
      const file = flag(a, 'file');
      if (!file) throw new ValidationError('Informe --file com o extrato simulado');
      const data = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
      const db = openSalesDb(dataDir, environment);
      try {
        return ctx.out(JSON.stringify(importStatement(db, environment, data)));
      } finally {
        db.close();
      }
    }
    case 'report': {
      const environment = env(a);
      const today = new Date().toISOString().slice(0, 10);
      const cadence = flag(a, 'period');
      if (cadence && (a.flags.from || a.flags.to))
        throw new ValidationError('Use período fechado ou datas explícitas');
      const period = cadence ? closedPeriod(cadence) : null;
      const from = period?.from ?? flag(a, 'from') ?? `${today.slice(0, 7)}-01`;
      const to = period?.to ?? flag(a, 'to') ?? today;
      if (!DATE.test(from) || !DATE.test(to)) throw new ValidationError('--from/--to: AAAA-MM-DD');
      const db = openSalesDb(dataDir, environment);
      try {
        const currency = flag(a, 'currency') ?? 'BRL';
        if (currency !== 'BRL' && currency !== 'USD' && currency !== 'EUR')
          throw new ValidationError('Moeda inválida');
        const r = financialReport(db, environment, {
          from,
          to,
          currency,
          brands: new Map(cat().products.map((p) => [p.productId, p.brandId])),
        });
        const position = flag(a, 'position');
        const closing = position
          ? closePosition(r.total, JSON.parse(fs.readFileSync(path.resolve(position), 'utf8')))
          : null;
        if (a.flags.json) return ctx.out(JSON.stringify({ ...r, closing }, null, 2));
        if (closing) ctx.out(JSON.stringify(closing));
        const t = r.total;
        ctx.out(`Vendas (${environment}) de ${from} a ${to}, ${currency}, em centavos:`);
        ctx.out(
          `  bruta ${t.grossRevenue} · taxas ${t.platformFees} · reembolsos ${t.refunds} · chargebacks ${t.chargebacks} · líquida ${t.netRevenue}`,
        );
        ctx.out(
          `  a receber (garantia) ${r.receivables.inWarranty.netCents} em ${r.receivables.inWarranty.orders} pedido(s): não é saldo disponível`,
        );
        ctx.out(`  operacional ${t.operatingProfit} · caixa líquido ${t.netCashFlow}`);
        for (const alert of r.alerts) ctx.out(alert);
        for (const b of r.byProduct)
          ctx.out(`  produto ${b.key}: bruta ${b.summary.grossRevenue}, líquida ${b.summary.netRevenue}`);
        return 0;
      } finally {
        db.close();
      }
    }
    case 'reconcile': {
      const environment = env(a);
      const file = flag(a, 'file');
      if (!file)
        throw new ValidationError('--file vendas.json (lista de {orderId, status, grossCents, currency})');
      const sales = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as ProviderSale[];
      const db = openSalesDb(dataDir, environment);
      try {
        return ctx.out(JSON.stringify(reconcile(db, environment, 'hotmart', sales), null, 2));
      } finally {
        db.close();
      }
    }
    case 'support': {
      const environment = env(a);
      const db = openSalesDb(dataDir, environment);
      try {
        if (rest[0] === 'context' && rest[1])
          return ctx.out(JSON.stringify(ticketContext(db, rest[1]), null, 2));
        const list = db.all<{
          id: string;
          category: string;
          status: string;
          escalate: number;
          subject: string;
        }>(
          "SELECT id, category, status, escalate, subject FROM tickets WHERE environment = ? AND status != 'resolved' ORDER BY escalate DESC, created_at",
          environment,
        );
        if (!list.length) return ctx.out('Nenhum ticket aberto.');
        for (const t of list)
          ctx.out(`${t.id} ${t.escalate ? '[ESCALADO] ' : ''}${t.category} ${t.status}: ${t.subject}`);
        return 0;
      } finally {
        db.close();
      }
    }
    case 'backup': {
      const environment = envMaintenance(a);
      const db = openSalesDb(dataDir, environment);
      try {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const dest = path.join(dataDir, 'backups', `sales-${environment}-${stamp}.sqlite`);
        const problem = backupTargetProblem(dest, { rootDir, brainPath: ctx.config.brainPath });
        if (problem) throw new ValidationError(`Backup recusado: ${problem}. Ajuste MONEYENGINE_DATA_DIR.`);
        db.backup(dest);
        return ctx.out(
          `Backup gravado em ${path.relative(rootDir, dest)}. Contém dados de clientes: não copie para o Git nem para o cofre.`,
        );
      } finally {
        db.close();
      }
    }
    case 'status': {
      const environment = envMaintenance(a);
      const db = openSalesDb(dataDir, environment);
      try {
        const n = (sql: string) => db.get<{ n: number }>(sql, environment)?.n ?? 0;
        const s = {
          environment,
          orders: n('SELECT COUNT(*) n FROM orders WHERE environment = ?'),
          activeAccess: n(
            "SELECT COUNT(*) n FROM entitlements e JOIN orders o ON o.id = e.order_id WHERE e.status = 'active' AND o.environment = ?",
          ),
          openFailures:
            db.get<{ n: number }>("SELECT COUNT(*) n FROM failures WHERE status = 'open'")?.n ?? 0,
          escalatedTickets: n(
            "SELECT COUNT(*) n FROM tickets WHERE escalate = 1 AND status != 'resolved' AND environment = ?",
          ),
          preparedEmails: n(
            "SELECT COUNT(*) n FROM email_outbox WHERE status = 'prepared' AND environment = ?",
          ),
        };
        return ctx.out(
          a.flags.json
            ? JSON.stringify(s)
            : Object.entries(s)
                .map(([k, v]) => `${k}: ${v}`)
                .join('\n'),
        );
      } finally {
        db.close();
      }
    }
    case 'launch': {
      const r = launchChecklist(rootDir, cat(), rest[0] ?? '');
      if (a.flags.json) return ctx.out(JSON.stringify(r, null, 2));
      for (const s of r.steps)
        ctx.out(`${String(s.n).padStart(2)}. [${s.done ? 'x' : ' '}] ${s.step}: ${s.note}`);
      return 0;
    }
    default:
      throw new ValidationError(
        'Use: me sales check | serve [--port 4180] | admin-token | simulate <EVENTO> --product P --email E [--transaction T] | deliver | reprocess | scenarios | statement --file F | report [--from --to | --period daily|weekly|monthly] [--position F --currency BRL --json] [--json] | reconcile --file F | support [context <ticket>] | status [--json] | launch <slug> [--json] | backup',
      );
  }
}
