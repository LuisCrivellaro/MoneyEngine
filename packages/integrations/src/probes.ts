import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Ga4Client, ga4CommerceEvent } from './adapters/ga4.ts';
import { HotmartApi } from './adapters/hotmart-api.ts';
import { MetaAdsReader, MetaPixelClient } from './adapters/meta.ts';
import { RESEND_TEST_ADDRESS, ResendSender } from './adapters/resend.ts';
import { ClaudeCodeExecutor } from './claude-code.ts';
import { HttpClient, IntegrationError, redact } from './http.ts';
import { OpenBotExecutor } from './openbot.ts';
import { type CheckRecord, envPresence, integration } from './registry.ts';

/**
 * Teste de conexão de uma integração. Faz uma chamada REAL ao provedor (ou ao recurso local) com as
 * credenciais do ambiente e devolve o resultado para a central registrar. Nunca devolve sucesso
 * sem resposta positiva. Sem credencial, não chama nada.
 *
 * Testes sem efeito colateral: Hotmart (lê 1 venda), Meta (lê pixel/conta), GA4 (servidor de
 * validação, nada é gravado), site (/saude). E-mail: envia para o endereço de teste do Resend
 * (delivered@resend.dev), nunca para cliente.
 */
export interface ProbeDeps {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  rootDir?: string;
  now?: () => Date;
  /** Para testes: troca a URL base de cada provedor por um servidor local. */
  baseUrls?: Partial<Record<'resend' | 'hotmartAuth' | 'hotmartApi' | 'meta' | 'ga4', string>>;
}

export class ProbeUnavailable extends Error {}

const errorRecord = (id: string, e: unknown, at: string): CheckRecord => {
  const ie = e instanceof IntegrationError ? e : null;
  return {
    integration: id,
    ok: false,
    outcome: ie?.kind === 'auth' ? 'auth' : 'error',
    detail: redact(ie ? `${ie.kind}: ${ie.message}` : `erro: ${(e as Error).message}`).slice(0, 400),
    at,
  };
};

export async function runProbe(id: string, deps: ProbeDeps = {}): Promise<CheckRecord> {
  const info = integration(id);
  if (!info) throw new ProbeUnavailable(`integração desconhecida: ${id}`);
  const env = deps.env ?? process.env;
  const at = (deps.now?.() ?? new Date()).toISOString();
  const missing = info.envVars.filter((v) => !envPresence([v], env).has(v));
  if (info.probe === 'none')
    throw new ProbeUnavailable(`${info.name}: sem adaptador nesta etapa (${info.test})`);
  if (info.probe === 'webhook')
    throw new ProbeUnavailable(`${info.name}: a evidência vem de um webhook real. ${info.test}`);
  if (missing.length && id !== 'github')
    throw new ProbeUnavailable(
      `${info.name}: faltam variáveis ${missing.join(', ')} (veja SETUP_INTEGRATIONS.md)`,
    );
  const ok = (outcome: CheckRecord['outcome'], detail: string): CheckRecord => ({
    integration: id,
    ok: true,
    outcome,
    detail: redact(detail).slice(0, 400),
    at,
  });
  const f = deps.fetchImpl;
  const b = deps.baseUrls ?? {};
  const v = (k: string) => (env[k] ?? '').trim();
  try {
    switch (id) {
      case 'email': {
        const s = new ResendSender({
          apiKey: v('EMAIL_PROVIDER_API_KEY'),
          from: v('EMAIL_FROM'),
          fetchImpl: f,
          baseUrl: b.resend,
        });
        const r = await s.send(
          {
            to: RESEND_TEST_ADDRESS,
            subject: 'MoneyEngine: teste de conexão',
            text: 'Teste automático de conexão do MoneyEngine (endereço de teste do Resend).',
            kind: 'transactional',
          },
          { idempotencyKey: `probe-${at.slice(0, 13)}` },
        );
        return ok('validated_test', `envio aceito para o endereço de teste do Resend (id ${r.messageId})`);
      }
      case 'hotmart-api': {
        const apiEnv = v('HOTMART_API_ENV') === 'producao' ? 'producao' : 'sandbox';
        const api = new HotmartApi({
          clientId: v('HOTMART_CLIENT_ID'),
          clientSecret: v('HOTMART_CLIENT_SECRET'),
          basic: v('HOTMART_BASIC_TOKEN'),
          env: apiEnv,
          fetchImpl: f,
          authBaseUrl: b.hotmartAuth,
          apiBaseUrl: b.hotmartApi,
        });
        const to = new Date(Date.parse(at));
        const sales = await api.salesHistory({
          from: new Date(to.getTime() - 30 * 86400_000),
          to,
          maxResults: 1,
          statuses: ['APPROVED'],
        });
        return apiEnv === 'sandbox'
          ? ok(
              'validated_test',
              `token obtido e histórico lido no sandbox (${sales.length} venda(s) fictícia(s) na amostra)`,
            )
          : ok(
              'connected',
              `token obtido e histórico lido na conta real (${sales.length} venda(s) na amostra)`,
            );
      }
      case 'meta-pixel': {
        const c = new MetaPixelClient({
          accessToken: v('META_CAPI_ACCESS_TOKEN'),
          pixelId: v('META_PIXEL_ID'),
          version: v('META_GRAPH_VERSION') || undefined,
          fetchImpl: f,
          baseUrl: b.meta,
        });
        const p = await c.pixelInfo();
        return ok('connected', `pixel ${p.id} lido com o token (nenhum evento enviado)`);
      }
      case 'meta-ads': {
        const c = new MetaAdsReader({
          accessToken: v('META_ADS_ACCESS_TOKEN'),
          adAccountId: v('META_AD_ACCOUNT_ID'),
          version: v('META_GRAPH_VERSION') || undefined,
          fetchImpl: f,
          baseUrl: b.meta,
        });
        const a = await c.accountInfo();
        return ok('connected', `conta de anúncios ${a.id} lida (moeda ${a.currency ?? '?'}); só leitura`);
      }
      case 'ga4': {
        const c = new Ga4Client({
          measurementId: v('GA4_MEASUREMENT_ID'),
          apiSecret: v('GA4_API_SECRET'),
          fetchImpl: f,
          baseUrl: b.ga4,
        });
        const msgs = await c.validate(
          ga4CommerceEvent({
            kind: 'purchase',
            clientId: 'moneyengine.probe',
            transactionId: 'probe-0001',
            valueCents: 100,
            currency: 'BRL',
            productId: 'probe',
            productName: 'Teste de conexão',
          }),
        );
        if (msgs.length)
          throw new IntegrationError('ga4', 'client', `validação recusou o evento: ${msgs.join('; ')}`);
        return ok(
          'validated_test',
          'formato do evento de compra aceito pelo servidor de validação (nada gravado); o segredo se confirma no relatório em tempo real',
        );
      }
      case 'cloudflare': {
        const base = v('SALES_PUBLIC_URL');
        if (!/^https:\/\//.test(base))
          throw new IntegrationError(id, 'config', 'SALES_PUBLIC_URL precisa começar com https://');
        const http = new HttpClient({ name: id, baseUrl: base, fetchImpl: f, timeoutMs: 10_000 });
        const r = await http.request({ path: '/saude' });
        const j = r.json as { ok?: unknown; environment?: unknown } | null;
        if (j?.ok !== true) throw new IntegrationError(id, 'server', '/saude não respondeu ok');
        return ok('connected', `servidor público respondeu /saude (ambiente ${String(j.environment)})`);
      }
      case 'obsidian': {
        const p = v('MONEYENGINE_BRAIN_PATH');
        const abs = deps.rootDir ? path.resolve(deps.rootDir, p) : p;
        // Mesma regra do Vault: pasta real, sem junção ou atalho para outro cofre.
        const dir = (p: string) => fs.lstatSync(p, { throwIfNoEntry: false })?.isDirectory() === true;
        if (!dir(abs) || !dir(path.join(abs, '00 - Command Center')))
          throw new IntegrationError(id, 'config', 'cofre não encontrado no caminho configurado');
        const managed = fs
          .lstatSync(path.join(abs, '.brain', 'portable.json'), { throwIfNoEntry: false })
          ?.isFile();
        return ok(
          'connected',
          managed ? 'cofre acessível (cópia local gerenciada pela instalação)' : 'cofre acessível (externo)',
        );
      }
      case 'github': {
        const out = await new Promise<string>((resolve, reject) =>
          execFile(
            'git',
            ['ls-remote', '--heads', 'origin'],
            { cwd: deps.rootDir, timeout: 20_000, windowsHide: true },
            (e, so) =>
              e
                ? reject(
                    new IntegrationError(id, 'network', 'git ls-remote falhou (rede ou autenticação do git)'),
                  )
                : resolve(so),
          ),
        );
        return ok(
          'connected',
          `remoto acessível (${out.trim().split('\n').filter(Boolean).length} branch(es))`,
        );
      }
      case 'openbot': {
        const r = await new OpenBotExecutor({
          cliPath: path.resolve(deps.rootDir ?? '.', v('OPENBOT_CLI_PATH')),
        }).isAvailable();
        if (!r.available) throw new IntegrationError(id, 'network', r.detail);
        return ok('connected', r.detail);
      }
      case 'claude-code': {
        const r = await new ClaudeCodeExecutor({
          claudePath: path.resolve(deps.rootDir ?? '.', v('CLAUDE_CLI_PATH')),
          cwd: deps.rootDir ?? '.',
        }).isAvailable();
        // Instalado sem login é falha de identidade, não de rede.
        if (!r.available) throw new IntegrationError(id, r.installed ? 'auth' : 'config', r.detail);
        return ok('connected', `Claude Code ${r.detail}`);
      }
      default:
        throw new ProbeUnavailable(`${info.name}: sem teste automático`);
    }
  } catch (e) {
    if (e instanceof ProbeUnavailable) throw e;
    return errorRecord(id, e, at);
  }
}
