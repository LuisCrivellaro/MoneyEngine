import { NotConnectedError } from '../../shared/src/index.ts';
import type { CheckoutProvider, CommerceEvent, DeliveryProvider } from './contracts.ts';

export type IntegrationStatus = 'pending' | 'partial' | 'connected' | 'disabled';

export interface IntegrationInfo {
  id: string;
  name: string;
  purpose: string;
  status: IntegrationStatus;
  /** Nomes (nunca valores) das variáveis que a conexão vai exigir. */
  envVars: string[];
  contract: string;
  notes: string;
}

/**
 * Situação real de cada integração. Atualizar SOMENTE quando a conexão for feita e testada.
 * Espelha "14 - Operations/Integracoes" no MoneyEngine Brain.
 */
export const INTEGRATIONS: readonly IntegrationInfo[] = [
  {
    id: 'obsidian',
    name: 'Obsidian (MoneyEngine Brain)',
    purpose: 'Memória operacional e conhecimento',
    status: 'connected',
    envVars: ['MONEYENGINE_BRAIN_PATH'],
    contract: 'packages/memory (Vault)',
    notes: 'Acesso direto aos arquivos Markdown; não depende do app aberto.',
  },
  {
    id: 'github',
    name: 'GitHub',
    purpose: 'Código, configuração e documentação técnica',
    status: 'partial',
    envVars: [],
    contract: 'git + gh CLI',
    notes: 'Repositório privado existe; CI definido em .github/workflows, roda após push.',
  },
  {
    id: 'openbot',
    name: 'OpenBot',
    purpose: 'Executor principal dos agentes, painel, rotinas e aprovações no app',
    status: 'partial',
    envVars: ['OPENBOT_CLI_PATH', 'OPENBOT_AGENTS_DIR'],
    contract: 'AgentExecutor + me openbot setup/install/status (packages/integrations/src/openbot*.ts)',
    notes:
      'Instruções e skills dos 12 agentes geradas; agentes ainda não criados no app (criação só pela interface). Testado com CLI simulado; app fechado na verificação de 2026-12-13.',
  },
  {
    id: 'claude-code',
    name: 'Claude Code (headless)',
    purpose: 'Executor alternativo dos agentes (claude -p --agent) e construção/manutenção da equipe',
    status: 'partial',
    envVars: ['CLAUDE_CLI_PATH'],
    contract: 'AgentExecutor (packages/integrations/src/claude-code.ts)',
    notes:
      'Chamada real feita em 2026-12-13: resposta recebida e interpretada, mas a conta estava no limite de uso de 5 horas; execução completa de um agente ainda não comprovada.',
  },
  {
    id: 'hotmart',
    name: 'Hotmart',
    purpose: 'Checkout, pagamentos (Pix/cartão), área de membros, assinaturas',
    status: 'pending',
    envVars: ['HOTMART_CLIENT_ID', 'HOTMART_CLIENT_SECRET', 'HOTMART_WEBHOOK_HOTTOK'],
    contract:
      'packages/sales (parseHotmartSale, webhook /webhooks/hotmart, checkoutRedirect) + packages/commerce',
    notes:
      'Sem conta/credenciais. Webhook 2.0.0 (pedido e abandono) testado só com eventos simulados (Etapa 08). Passo a passo em INTEGRATION_SETUP.md.',
  },
  {
    id: 'supabase',
    name: 'Supabase (Postgres)',
    purpose: 'Fonte oficial futura de dados transacionais e financeiros',
    status: 'pending',
    envVars: ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
    contract: 'docs/data-model.md',
    notes:
      'Não necessário para o primeiro produto: SQLite local (data/sales-<env>.sqlite) atende o volume inicial.',
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    purpose: 'Hospedagem do servidor de vendas (Workers + D1), domínio e DNS',
    status: 'pending',
    envVars: ['CLOUDFLARE_API_TOKEN'],
    contract: 'INTEGRATION_SETUP.md (seção 2)',
    notes:
      'Opção recomendada para hospedar o servidor de vendas; exige adaptar o banco para D1. Decisão do Luis na Etapa 09.',
  },
  {
    id: 'n8n',
    name: 'n8n',
    purpose: 'Automações de baixo código (opcional)',
    status: 'pending',
    envVars: ['N8N_BASE_URL'],
    contract: 'CLI/HTTP do MoneyEngine',
    notes: 'Usar só se for mais simples que código.',
  },
  {
    id: 'meta-ads',
    name: 'Meta Ads',
    purpose: 'Anúncios Facebook/Instagram',
    status: 'pending',
    envVars: ['META_ADS_ACCESS_TOKEN', 'META_PIXEL_ID', 'META_CAPI_ACCESS_TOKEN'],
    contract: 'AdsReader + AdsWriter; metaPurchaseEvent (packages/sales/src/tracking.ts)',
    notes:
      'Agentes só leem; gasto exige aprovação. Pixel/API de conversões só com consentimento e tráfego pago aprovado.',
  },
  {
    id: 'google-ads',
    name: 'Google Ads / YouTube',
    purpose: 'Anúncios Google e YouTube',
    status: 'pending',
    envVars: ['GOOGLE_ADS_DEVELOPER_TOKEN'],
    contract: 'AdsReader + AdsWriter',
    notes: 'Idem Meta Ads.',
  },
  {
    id: 'tiktok-ads',
    name: 'TikTok Ads',
    purpose: 'Anúncios TikTok',
    status: 'pending',
    envVars: ['TIKTOK_ADS_ACCESS_TOKEN'],
    contract: 'AdsReader + AdsWriter',
    notes: 'Idem Meta Ads.',
  },
  {
    id: 'analytics',
    name: 'Analytics',
    purpose: 'GA4/pixels/UTMs e rastreamento de conversões',
    status: 'pending',
    envVars: [],
    contract: 'tracking primário em packages/sales/src/tracking.ts (sem cookie); PostHog opcional',
    notes: 'Tracking próprio já funciona localmente; externo não necessário para o primeiro produto.',
  },
  {
    id: 'email',
    name: 'E-mail',
    purpose: 'E-mails transacionais e de marketing',
    status: 'pending',
    envVars: ['EMAIL_PROVIDER_API_KEY'],
    contract: 'outbox em packages/sales/src/emails.ts (sendPrepared desligado)',
    notes:
      'Recomendado: Resend (plano grátis). 14 modelos prontos, só preparados; marketing exige consentimento.',
  },
  {
    id: 'social',
    name: 'Redes sociais',
    purpose: 'Publicação orgânica',
    status: 'pending',
    envVars: [],
    contract: 'a definir',
    notes: 'Publicação só com aprovação.',
  },
];

/** Adaptador de checkout ainda não conectado: falha de forma explícita, nunca finge sucesso. */
export class NotConnectedCheckout implements CheckoutProvider {
  readonly name: string;
  constructor(name: string) {
    this.name = name;
  }
  verifyWebhook(): boolean {
    throw new NotConnectedError(this.name);
  }
  parseWebhook(): CommerceEvent {
    throw new NotConnectedError(this.name);
  }
}

export class NotConnectedDelivery implements DeliveryProvider {
  readonly name: string;
  constructor(name: string) {
    this.name = name;
  }
  async grantAccess(): Promise<{ accessId: string }> {
    throw new NotConnectedError(this.name);
  }
  async revokeAccess(): Promise<void> {
    throw new NotConnectedError(this.name);
  }
}
