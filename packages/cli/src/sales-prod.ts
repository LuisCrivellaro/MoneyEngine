import fs from 'node:fs';
import path from 'node:path';
import { ResendSender } from '../../integrations/src/adapters/resend.ts';
import type { EmailSender } from '../../integrations/src/contracts.ts';
import type { IntegrationSettings } from '../../integrations/src/settings.ts';
import { deliverOutbox } from '../../sales/src/integrations.ts';
import type { SalesDb } from '../../sales/src/store.ts';
import { ValidationError } from '../../shared/src/index.ts';

/**
 * Regras do modo de produção do servidor de vendas (lançamento da Calda). Nada aqui liga produção
 * sozinho: o titular precisa marcar `SALES_PRODUCTION_APPROVED=sim` no ambiente da hospedagem e
 * fornecer endereço público HTTPS, token do webhook da Hotmart e chave privada de licença.
 */

export interface ProductionServe {
  publicUrl: string;
  host: string;
  port: number;
  /** Cabeçalho com o IP do visitante gravado pela hospedagem (fly-client-ip, x-real-ip) ou vazio. */
  clientIpHeader?: string;
  hottok: string;
}

const v = (env: NodeJS.ProcessEnv, k: string) => (env[k] ?? '').trim();

/** Confere as variáveis da hospedagem. Junta todos os problemas numa mensagem só. */
export function productionServeSettings(env: NodeJS.ProcessEnv, portFlag?: string): ProductionServe {
  const problems: string[] = [];
  if (v(env, 'SALES_PRODUCTION_APPROVED') !== 'sim')
    problems.push(
      'SALES_PRODUCTION_APPROVED=sim ausente (só o titular liga produção, depois da homologação)',
    );
  const publicUrl = v(env, 'SALES_PUBLIC_URL');
  let origin = '';
  try {
    const u = new URL(publicUrl);
    if (u.protocol !== 'https:') problems.push('SALES_PUBLIC_URL precisa ser https://');
    else if (u.pathname !== '/' || u.search || u.hash)
      problems.push('SALES_PUBLIC_URL é só o endereço, sem caminho (ex.: https://loja.seudominio.com.br)');
    origin = u.origin;
  } catch {
    problems.push('SALES_PUBLIC_URL ausente ou inválido');
  }
  const hottok = v(env, 'HOTMART_WEBHOOK_HOTTOK');
  if (hottok.length < 8) problems.push('HOTMART_WEBHOOK_HOTTOK ausente (o "hottok" do webhook da Hotmart)');
  const host = v(env, 'SALES_HOST') || '127.0.0.1';
  if (!/^[0-9a-fA-F:.]{2,45}$/.test(host)) problems.push('SALES_HOST inválido (ex.: 0.0.0.0 no contêiner)');
  const clientIpHeader = v(env, 'SALES_CLIENT_IP_HEADER').toLowerCase() || undefined;
  if (clientIpHeader && !['fly-client-ip', 'x-real-ip', 'cf-connecting-ip'].includes(clientIpHeader))
    problems.push(
      'SALES_CLIENT_IP_HEADER: use fly-client-ip (Fly.io), x-real-ip (Railway) ou cf-connecting-ip (Cloudflare)',
    );
  const port = Number(portFlag ?? (v(env, 'PORT') || 4180));
  if (!Number.isInteger(port) || port < 1024 || port > 65535) problems.push('PORT inválida (1024 a 65535)');
  if (problems.length) throw new ValidationError(`Produção não liberada: ${problems.join('; ')}.`);
  return { publicUrl: origin, host, port, clientIpHeader, hottok };
}

/** Nome da variável com a chave privada de licença de produção de um app (ex.: LICENSE_PRIVATE_KEY_B01_CONFEITARIA). */
export const licenseKeyEnvName = (appId: string) =>
  `LICENSE_PRIVATE_KEY_${appId.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;

/**
 * Chave privada de licença por ambiente. Teste: arquivo em data/keys. Produção: variável de ambiente
 * da hospedagem ou, na falta dela, arquivo data/keys/<app>-producao.json (computador do titular).
 */
export function licensePrivateKey(
  dataDir: string,
  appId: string,
  environment: 'teste' | 'producao',
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (environment === 'producao') {
    const fromEnv = v(env, licenseKeyEnvName(appId));
    if (fromEnv) return fromEnv;
  }
  const f = path.join(dataDir, 'keys', `${appId}-${environment}.json`);
  return fs.existsSync(f)
    ? (JSON.parse(fs.readFileSync(f, 'utf8')) as { privateKey: string }).privateKey
    : null;
}

/**
 * Problemas do config de produção do app (vazio = pode buildar). Lê as constantes do arquivo sem
 * executá-lo: recusa PENDENTE, ambiente errado, chave igual à de teste ou fora do formato e e-mail vazio.
 */
export function productionAppConfigProblems(text: string, testPublicKey: string): string[] {
  const get = (name: string) => text.match(new RegExp(`export const ${name}[^=]*=\\s*'([^']*)'`))?.[1];
  const problems: string[] = [];
  if (/PENDENTE/.test(text)) problems.push('ainda há PENDENTE');
  if (get('ENVIRONMENT') !== 'producao') problems.push("ENVIRONMENT precisa ser 'producao'");
  const key = get('LICENSE_PUBLIC_KEY') ?? '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(key)) problems.push('LICENSE_PUBLIC_KEY fora do formato (43 caracteres)');
  if (key === testPublicKey) problems.push('LICENSE_PUBLIC_KEY é a chave de TESTE');
  if (!/^[^@\s']+@[^@\s']+\.[^@\s']+$/.test(get('SUPPORT_EMAIL') ?? ''))
    problems.push('SUPPORT_EMAIL vazio ou inválido');
  return problems;
}

/**
 * Esvazia a fila de e-mails de produção periodicamente (licença, acesso, reembolso). Só liga com
 * `email.enabled` em configs/integrations.json e EMAIL_PROVIDER_API_KEY e EMAIL_FROM presentes;
 * o limite diário, a Idempotency-Key e as novas tentativas ficam com deliverOutbox. Uma rodada por vez.
 */
export function startOutboxLoop(
  db: SalesDb,
  settings: IntegrationSettings,
  log: (line: string) => void,
  opts: { env?: NodeJS.ProcessEnv; everyMs?: number; sender?: EmailSender } = {},
): ReturnType<typeof setInterval> | null {
  const env = opts.env ?? process.env;
  if (!settings.email.enabled) return null;
  const apiKey = v(env, 'EMAIL_PROVIDER_API_KEY');
  const from = v(env, 'EMAIL_FROM');
  if (!opts.sender && (!apiKey || !from)) return null;
  const sender = opts.sender ?? new ResendSender({ apiKey, from });
  let busy = false;
  return setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const r = await deliverOutbox(db, {
        sender,
        settings,
        environment: 'producao',
        testRecipients: [],
        limit: 20,
      });
      if (r.sent || r.failed || r.stoppedBy)
        log(
          `e-mails: enviados ${r.sent}, falharam ${r.failed}${r.stoppedBy ? `, rodada interrompida: ${r.stoppedBy}` : ''}`,
        );
    } catch (e) {
      log(`e-mails: erro ${(e as Error).message}`);
    } finally {
      busy = false;
    }
  }, opts.everyMs ?? 60_000);
}
