import fs from 'node:fs';
import path from 'node:path';
import { ConfigError } from '../../shared/src/index.ts';
import type { AdsWriter } from './contracts.ts';
import { IntegrationError } from './http.ts';

/**
 * Ativação das integrações (configs/integrations.json). Arquivo versionado e protegido: só o Luis
 * muda. Padrão: tudo desligado. Desligada, uma integração pode ser testada, mas não é usada.
 */
export interface IntegrationSettings {
  email: { enabled: boolean; dailyLimit: number; allowMarketing: boolean };
  ga4: { enabled: boolean };
  'meta-pixel': { enabled: boolean };
  'meta-ads': { enabled: boolean };
  'hotmart-api': { enabled: boolean };
  'ops-alerts': { enabled: boolean };
}

export const DEFAULT_SETTINGS: IntegrationSettings = {
  email: { enabled: false, dailyLimit: 90, allowMarketing: false },
  ga4: { enabled: false },
  'meta-pixel': { enabled: false },
  'meta-ads': { enabled: false },
  'hotmart-api': { enabled: false },
  'ops-alerts': { enabled: false },
};

/** Limite do plano grátis do Resend: 100 e-mails/dia (FATO 2026-12-13). Margem de segurança. */
export const EMAIL_DAILY_HARD_CAP = 95;

const bool = (v: unknown, k: string) => {
  if (v === undefined) return false;
  if (typeof v !== 'boolean') throw new ConfigError(`configs/integrations.json: ${k} deve ser true ou false`);
  return v;
};

export function parseIntegrationSettings(raw: unknown): IntegrationSettings {
  if (!raw || typeof raw !== 'object') throw new ConfigError('configs/integrations.json inválido');
  const r = raw as Record<string, Record<string, unknown> | undefined>;
  const s = structuredClone(DEFAULT_SETTINGS);
  for (const k of Object.keys(s) as (keyof IntegrationSettings)[]) {
    const v = r[k];
    if (v === undefined) continue;
    if (typeof v !== 'object' || v === null)
      throw new ConfigError(`configs/integrations.json: ${k} deve ser objeto`);
    s[k].enabled = bool(v.enabled, `${k}.enabled`);
  }
  const e = r.email ?? {};
  s.email.allowMarketing = bool(e.allowMarketing, 'email.allowMarketing');
  if (e.dailyLimit !== undefined) {
    if (
      !Number.isInteger(e.dailyLimit) ||
      (e.dailyLimit as number) < 1 ||
      (e.dailyLimit as number) > EMAIL_DAILY_HARD_CAP
    )
      throw new ConfigError(`configs/integrations.json: email.dailyLimit entre 1 e ${EMAIL_DAILY_HARD_CAP}`);
    s.email.dailyLimit = e.dailyLimit as number;
  }
  for (const k of Object.keys(r))
    if (!k.startsWith('_') && !(k in s))
      throw new ConfigError(`configs/integrations.json: chave desconhecida "${k}"`);
  return s;
}

export function loadIntegrationSettings(rootDir: string): IntegrationSettings {
  const f = path.join(rootDir, 'configs', 'integrations.json');
  if (!fs.existsSync(f)) return structuredClone(DEFAULT_SETTINGS);
  return parseIntegrationSettings(JSON.parse(fs.readFileSync(f, 'utf8')));
}

// ---------------- bloqueio de operações financeiras ----------------

/** Operações que movem dinheiro e nunca são feitas por código do MoneyEngine nesta etapa. */
export const FINANCIAL_OPERATIONS = [
  'ads.create_campaign',
  'ads.activate_campaign',
  'ads.change_budget',
  'ads.add_funds',
  'hotmart.refund',
  'hotmart.create_coupon',
  'hotmart.charge_subscription',
] as const;

export function blockFinancial(op: (typeof FINANCIAL_OPERATIONS)[number], integration: string): never {
  throw new IntegrationError(
    integration,
    'blocked',
    `operação financeira bloqueada (${op}): gasto, cobrança e reembolso só pelo Luis, fora do sistema`,
  );
}

/** Escrita em anúncios: sempre recusada. Implementa o contrato para que nada a contorne por engano. */
export class BlockedAdsWriter implements AdsWriter {
  readonly name: string;
  constructor(name: string) {
    this.name = name;
  }
  async applyApprovedBudget(): Promise<void> {
    blockFinancial('ads.change_budget', this.name);
  }
}
