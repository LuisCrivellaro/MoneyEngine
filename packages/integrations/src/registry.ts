import { NotConnectedError } from '../../shared/src/index.ts';
import type { CheckoutProvider, CommerceEvent, DeliveryProvider } from './contracts.ts';

/** Situação registrada à mão, com evidência no CHECKPOINT (Etapas 02 a 08). */
export type IntegrationStatus = 'pending' | 'partial' | 'connected' | 'disabled';

export type IntegrationCategory =
  'vendas' | 'anuncios' | 'rastreamento' | 'comunicacao' | 'ia_automacao' | 'infraestrutura';

/** Para o modelo de negócio atual (Calda, fase 0 sem anúncio pago). */
export type IntegrationNeed = 'obrigatoria' | 'opcional' | 'futura';

/**
 * Como a conexão é testada:
 * - local: arquivo ou programa na máquina (sem credencial);
 * - api: chamada real ao provedor com as credenciais do .env;
 * - webhook: evidência vem de um webhook autenticado recebido de verdade;
 * - none: sem adaptador nesta etapa (só documentação e contrato).
 */
export type ProbeKind = 'local' | 'api' | 'webhook' | 'none';

export interface IntegrationInfo {
  id: string;
  name: string;
  purpose: string;
  category: IntegrationCategory;
  need: IntegrationNeed;
  /** Situação registrada com evidência (histórica). A situação ao vivo vem de `deriveConnection`. */
  status: IntegrationStatus;
  /** Nomes (nunca valores) das variáveis que a conexão exige para ser testada. */
  envVars: string[];
  /** Variáveis opcionais (nomes). */
  optionalEnv?: string[];
  probe: ProbeKind;
  contract: string;
  /** Permissões mínimas a conceder no provedor. */
  permissions: string[];
  /** Integrações ou decisões das quais esta depende. */
  dependencies: string[];
  /** Documentação oficial (conferida na data indicada em SETUP_INTEGRATIONS.md). */
  docs: string[];
  /** Como testar (comando ou passo). */
  test: string;
  /** Como reconectar quando a credencial expira ou é revogada. */
  reconnect: string;
  notes: string;
}

/**
 * Catálogo das integrações. `status` só muda com evidência anotada no CHECKPOINT.md; a central
 * (Command Center → Integrações, `me integrations status`) calcula a situação ao vivo a partir das
 * variáveis presentes e do último teste registrado. Espelha "14 - Operations/Integracoes" no cofre.
 */
export const INTEGRATIONS: readonly IntegrationInfo[] = [
  {
    id: 'hotmart',
    name: 'Hotmart (webhook de vendas)',
    purpose: 'Confirmação de pagamento, reembolso, cancelamento, chargeback e abandono de carrinho',
    category: 'vendas',
    need: 'obrigatoria',
    status: 'pending',
    envVars: ['HOTMART_WEBHOOK_HOTTOK'],
    probe: 'webhook',
    contract: 'POST /webhooks/hotmart (packages/sales/src/server.ts) + parseHotmartSale + engine',
    permissions: ['Webhook 2.0.0 só com eventos de pedido e de abandono de carrinho'],
    dependencies: ['conta de produtor na Hotmart', 'servidor público com HTTPS (cloudflare)'],
    docs: [
      'https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/purchase-webhook/',
      'https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/cart-abandonment-webhook/',
    ],
    test: 'Enviar o evento de teste pelo painel da Hotmart; a central registra o primeiro webhook aceito com o hottok real.',
    reconnect:
      'Gerar novo hottok no painel da Hotmart, atualizar HOTMART_WEBHOOK_HOTTOK e reiniciar o servidor.',
    notes:
      'Motor testado com eventos simulados no formato 2.0.0 (Etapa 08). Hottok errado = 401; sem hottok = 503.',
  },
  {
    id: 'hotmart-api',
    name: 'Hotmart (API de vendas)',
    purpose: 'Sincronizar o histórico de vendas para conciliação automática',
    category: 'vendas',
    need: 'opcional',
    status: 'pending',
    envVars: ['HOTMART_CLIENT_ID', 'HOTMART_CLIENT_SECRET', 'HOTMART_BASIC_TOKEN'],
    optionalEnv: ['HOTMART_API_ENV'],
    probe: 'api',
    contract:
      'HotmartApi (packages/integrations/src/adapters/hotmart-api.ts): token OAuth com renovação + /payments/api/v1/sales/history',
    permissions: ['Credencial de leitura; reembolso e cupom pela API NÃO são usados (bloqueados no código)'],
    dependencies: ['conta de produtor na Hotmart'],
    docs: [
      'https://developers.hotmart.com/docs/pt-BR/start/app-auth/',
      'https://developers.hotmart.com/docs/pt-BR/v1/sales/sales-history/',
      'https://developers.hotmart.com/docs/pt-BR/start/sandbox/',
    ],
    test: 'me integrations check hotmart-api (com HOTMART_API_ENV=sandbox primeiro).',
    reconnect:
      'Token de acesso renova sozinho; se a credencial for apagada, criar outra em Ferramentas > Credenciais Developers.',
    notes: 'Sem a API, a conciliação continua pelo relatório exportado (me sales reconcile --file).',
  },
  {
    id: 'cloudflare',
    name: 'Hospedagem e domínio (servidor de vendas público)',
    purpose: 'Página de vendas, área do cliente e webhook com HTTPS público',
    category: 'infraestrutura',
    need: 'obrigatoria',
    status: 'pending',
    envVars: ['SALES_PUBLIC_URL'],
    optionalEnv: [
      'SALES_PRODUCTION_APPROVED',
      'SALES_HOST',
      'PORT',
      'SALES_CLIENT_IP_HEADER',
      'LICENSE_PRIVATE_KEY_B01_CONFEITARIA',
    ],
    probe: 'api',
    contract: 'GET <SALES_PUBLIC_URL>/saude (monitor de disponibilidade)',
    permissions: [
      'Segredos só no painel da hospedagem (nunca no repositório nem na imagem); conta da hospedagem com 2FA',
    ],
    dependencies: ['decisão do Luis sobre hospedagem e domínio (docs/lancamento/hospedagem.md)'],
    docs: [
      'https://docs.railway.com/pricing/plans',
      'https://docs.railway.com/volumes/backups',
      'https://fly.io/docs/about/pricing/',
      'https://fly.io/docs/volumes/snapshots/',
    ],
    test: 'me integrations check cloudflare (consulta /saude no endereço público).',
    reconnect: 'Conferir DNS e o serviço publicado; o monitor volta a passar sozinho.',
    notes:
      'Proposta de 2026-12-18 (D-048): contêiner Node 24 com disco persistente (Railway ou Fly.io), Dockerfile na raiz. O id continua cloudflare por compatibilidade do estado gravado. Falta a decisão e a conta do Luis.',
  },
  {
    id: 'email',
    name: 'E-mail transacional (Resend)',
    purpose: 'Link de acesso, confirmação de compra, entrega, reembolso, recuperação de carrinho e alertas',
    category: 'comunicacao',
    need: 'obrigatoria',
    status: 'pending',
    envVars: ['EMAIL_PROVIDER_API_KEY', 'EMAIL_FROM'],
    optionalEnv: ['EMAIL_TEST_RECIPIENTS', 'OPS_ALERT_EMAIL'],
    probe: 'api',
    contract: 'ResendSender (adapters/resend.ts) + deliverOutbox (packages/sales/src/integrations.ts)',
    permissions: ['Chave "sending_access" restrita ao domínio (só envia, não lê nem apaga)'],
    dependencies: [
      'domínio verificado no Resend (SPF/DKIM)',
      'ativação em configs/integrations.json pelo Luis',
    ],
    docs: ['https://resend.com/docs/api-reference/emails/send-email', 'https://resend.com/pricing'],
    test: 'me integrations check email (envia para delivered@resend.dev, endereço de teste do Resend).',
    reconnect: 'Criar chave nova no Resend, trocar EMAIL_PROVIDER_API_KEY, apagar a antiga.',
    notes:
      '14 modelos no outbox. Envio só com a integração ativada; no ambiente de teste, só para EMAIL_TEST_RECIPIENTS.',
  },
  {
    id: 'ga4',
    name: 'Google Analytics 4 (Measurement Protocol)',
    purpose: 'Compras e reembolsos medidos pelo servidor (sem cookie no navegador)',
    category: 'rastreamento',
    need: 'opcional',
    status: 'pending',
    envVars: ['GA4_MEASUREMENT_ID', 'GA4_API_SECRET'],
    probe: 'api',
    contract: 'Ga4Client (adapters/ga4.ts) + fila conversion_jobs',
    permissions: ['Segredo de API do fluxo de dados web (só envio de eventos)'],
    dependencies: ['propriedade GA4 criada', 'ativação em configs/integrations.json'],
    docs: [
      'https://developers.google.com/analytics/devguides/collection/protocol/ga4/sending-events',
      'https://developers.google.com/analytics/devguides/collection/protocol/ga4/validating-events',
    ],
    test: 'me integrations check ga4 (usa o servidor de validação /debug/mp/collect: nada é gravado).',
    reconnect: 'Criar novo segredo em Administrador > Fluxos de dados > Measurement Protocol.',
    notes: 'O tracking próprio do servidor (sem cookie) continua sendo a fonte primária do funil.',
  },
  {
    id: 'meta-pixel',
    name: 'Meta Pixel / API de Conversões',
    purpose: 'Informar compras ao Meta para medir e otimizar anúncios',
    category: 'rastreamento',
    need: 'opcional',
    status: 'pending',
    envVars: ['META_PIXEL_ID', 'META_CAPI_ACCESS_TOKEN'],
    optionalEnv: ['META_TEST_EVENT_CODE', 'META_GRAPH_VERSION'],
    probe: 'api',
    contract: 'MetaClient.sendEvents (adapters/meta.ts) + metaPurchaseEvent + fila conversion_jobs',
    permissions: ['Token de usuário do sistema só para o pixel (sem gestão de anúncios)'],
    dependencies: [
      'tráfego pago aprovado pelo Luis',
      'banner de consentimento',
      'ativação em configs/integrations.json',
    ],
    docs: ['https://developers.facebook.com/docs/marketing-api/conversions-api/'],
    test: 'me integrations check meta-pixel (lê o pixel; não envia evento).',
    reconnect: 'Gerar novo token do usuário do sistema no Gerenciador de Negócios.',
    notes: 'Com consentimento: e-mail só em hash. Sem consentimento: o evento não é enviado.',
  },
  {
    id: 'meta-ads',
    name: 'Meta Ads (leitura)',
    purpose: 'Ler gasto, impressões, cliques e conversões por campanha',
    category: 'anuncios',
    need: 'futura',
    status: 'pending',
    envVars: ['META_ADS_ACCESS_TOKEN', 'META_AD_ACCOUNT_ID'],
    optionalEnv: ['META_GRAPH_VERSION'],
    probe: 'api',
    contract: 'MetaAdsReader implements AdsReader (adapters/meta.ts); escrita bloqueada (BlockedAdsWriter)',
    permissions: ['ads_read (somente leitura). Nunca ads_management nesta etapa.'],
    dependencies: ['conta de anúncios', 'tráfego pago aprovado pelo Luis'],
    docs: ['https://developers.facebook.com/docs/marketing-api/insights/'],
    test: 'me integrations check meta-ads (lê dados da conta de anúncios).',
    reconnect: 'Gerar novo token de leitura; tokens de usuário comum expiram, prefira usuário do sistema.',
    notes: 'Agentes só leem. Criar campanha, mudar orçamento ou adicionar saldo é bloqueado no código.',
  },
  {
    id: 'google-ads',
    name: 'Google Ads / YouTube',
    purpose: 'Anúncios Google e YouTube (leitura de métricas)',
    category: 'anuncios',
    need: 'futura',
    status: 'pending',
    envVars: [
      'GOOGLE_ADS_DEVELOPER_TOKEN',
      'GOOGLE_ADS_CLIENT_ID',
      'GOOGLE_ADS_CLIENT_SECRET',
      'GOOGLE_ADS_REFRESH_TOKEN',
      'GOOGLE_ADS_CUSTOMER_ID',
    ],
    probe: 'none',
    contract: 'AdsReader (contrato pronto; adaptador na etapa de tráfego pago)',
    permissions: ['Escopo OAuth adwords, conta com acesso só de leitura'],
    dependencies: ['tráfego pago aprovado', 'token de desenvolvedor aprovado pelo Google'],
    docs: ['https://developers.google.com/google-ads/api/docs/start'],
    test: 'Sem adaptador nesta etapa.',
    reconnect: 'Refazer o consentimento OAuth e trocar o refresh token.',
    notes: 'Fora do primeiro lançamento (fase 0 sem anúncio pago).',
  },
  {
    id: 'tiktok-ads',
    name: 'TikTok Ads',
    purpose: 'Anúncios TikTok (leitura de métricas)',
    category: 'anuncios',
    need: 'futura',
    status: 'pending',
    envVars: ['TIKTOK_ADS_ACCESS_TOKEN', 'TIKTOK_ADVERTISER_ID'],
    probe: 'none',
    contract: 'AdsReader (contrato pronto; adaptador na etapa de tráfego pago)',
    permissions: ['Leitura de relatórios apenas'],
    dependencies: ['tráfego pago aprovado'],
    docs: ['https://business-api.tiktok.com/portal/docs'],
    test: 'Sem adaptador nesta etapa.',
    reconnect: 'Reautorizar o app no TikTok for Business.',
    notes: 'Fora do primeiro lançamento.',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp (Cloud API)',
    purpose: 'Atendimento e avisos por WhatsApp',
    category: 'comunicacao',
    need: 'futura',
    status: 'pending',
    envVars: ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    probe: 'none',
    contract: 'a definir (mensagens só com opt-in e modelos aprovados)',
    permissions: ['whatsapp_business_messaging'],
    dependencies: ['número dedicado', 'verificação do negócio na Meta', 'decisão do Luis'],
    docs: ['https://developers.facebook.com/docs/whatsapp/cloud-api'],
    test: 'Sem adaptador nesta etapa.',
    reconnect: '-',
    notes:
      'Não aplicável à Calda agora: suporte por e-mail e área do cliente. Conversas iniciadas pela empresa são cobradas.',
  },
  {
    id: 'obsidian',
    name: 'Obsidian (MoneyEngine Brain)',
    purpose: 'Memória operacional e conhecimento',
    category: 'ia_automacao',
    need: 'obrigatoria',
    status: 'connected',
    envVars: ['MONEYENGINE_BRAIN_PATH'],
    probe: 'local',
    contract: 'packages/memory (Vault)',
    permissions: ['Leitura e escrita só na pasta do cofre'],
    dependencies: [],
    docs: [],
    test: 'me integrations check obsidian',
    reconnect: 'Conferir MONEYENGINE_BRAIN_PATH no .env.',
    notes: 'Acesso direto aos arquivos Markdown; não depende do app aberto. Nunca guarda dado de cliente.',
  },
  {
    id: 'github',
    name: 'GitHub',
    purpose: 'Código, configuração e documentação técnica',
    category: 'infraestrutura',
    need: 'obrigatoria',
    status: 'partial',
    envVars: [],
    probe: 'local',
    contract: 'git + gh CLI',
    permissions: ['Repositório privado'],
    dependencies: [],
    docs: [],
    test: 'me integrations check github (git ls-remote origin).',
    reconnect: 'gh auth login (feito pelo Luis).',
    notes: 'Repositório privado; CI em .github/workflows roda após push.',
  },
  {
    id: 'openbot',
    name: 'OpenBot',
    purpose: 'Executor principal dos agentes, painel, rotinas e aprovações no app',
    category: 'ia_automacao',
    need: 'opcional',
    status: 'partial',
    envVars: ['OPENBOT_CLI_PATH'],
    optionalEnv: ['OPENBOT_AGENTS_DIR'],
    probe: 'local',
    contract: 'AgentExecutor + me openbot setup/install/status (packages/integrations/src/openbot*.ts)',
    permissions: ['Sem modo irrestrito; tokens do app nunca são lidos'],
    dependencies: ['app OpenBot aberto'],
    docs: [],
    test: 'me integrations check openbot',
    reconnect: 'Abrir o app OpenBot.',
    notes: 'Agentes ainda não criados no app (criação só pela interface). Rotinas só rodam com o app aberto.',
  },
  {
    id: 'claude-code',
    name: 'Claude Code (headless)',
    purpose: 'Executor alternativo dos agentes (claude -p --agent) e desenvolvimento',
    category: 'ia_automacao',
    need: 'obrigatoria',
    status: 'partial',
    envVars: ['CLAUDE_CLI_PATH'],
    probe: 'local',
    contract: 'AgentExecutor (packages/integrations/src/claude-code.ts)',
    permissions: ['Ferramentas pré-aprovadas por agente; teto de custo por tarefa e por dia'],
    dependencies: ['assinatura do Claude com limite disponível'],
    docs: [],
    test: 'me integrations check claude-code',
    reconnect: 'claude login (feito pelo Luis).',
    notes: 'Chamada real feita em 2026-12-13 (conta no limite de 5 horas na ocasião).',
  },
  {
    id: 'supabase',
    name: 'Supabase (Postgres)',
    purpose: 'Banco gerenciado, se o volume exigir',
    category: 'infraestrutura',
    need: 'futura',
    status: 'pending',
    envVars: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
    probe: 'none',
    contract: 'docs/data-model.md',
    permissions: ['Chave de serviço só no servidor'],
    dependencies: ['volume medido que justifique'],
    docs: ['https://supabase.com/pricing'],
    test: 'Sem adaptador nesta etapa.',
    reconnect: '-',
    notes: 'SQLite local (ou D1) atende o volume inicial.',
  },
  {
    id: 'n8n',
    name: 'n8n',
    purpose: 'Automações de baixo código (opcional)',
    category: 'ia_automacao',
    need: 'futura',
    status: 'pending',
    envVars: ['N8N_BASE_URL'],
    probe: 'none',
    contract: 'CLI/HTTP do MoneyEngine',
    permissions: [],
    dependencies: [],
    docs: [],
    test: 'Sem adaptador nesta etapa.',
    reconnect: '-',
    notes: 'Usar só se for mais simples que código. A fila de integrações já cobre retry e agendamento.',
  },
  {
    id: 'social',
    name: 'Redes sociais',
    purpose: 'Publicação orgânica',
    category: 'comunicacao',
    need: 'futura',
    status: 'pending',
    envVars: [],
    probe: 'none',
    contract: 'a definir',
    permissions: [],
    dependencies: ['aprovação do Luis para cada publicação'],
    docs: [],
    test: 'Sem adaptador nesta etapa.',
    reconnect: '-',
    notes: 'Publicação só com aprovação.',
  },
];

export const integration = (id: string): IntegrationInfo | undefined => INTEGRATIONS.find((i) => i.id === id);

// ---------------- situação ao vivo ----------------

export const CONNECTION_STATUSES = {
  connected: 'Conectado',
  not_connected: 'Não conectado',
  config_pending: 'Configuração pendente',
  auth_expired: 'Autenticação expirada',
  connection_error: 'Erro de conexão',
  available_for_test: 'Disponível para teste',
  validated_test: 'Validado em ambiente de testes',
  validated_production: 'Validado em produção',
} as const;
export type ConnectionStatus = keyof typeof CONNECTION_STATUSES;

/** Resultado de um teste real. `outcome` só é positivo com resposta do provedor (ou do recurso local). */
export interface CheckRecord {
  integration: string;
  ok: boolean;
  /** connected: autenticou na conta real; validated_*: fluxo completo validado no ambiente indicado. */
  outcome: 'connected' | 'validated_test' | 'validated_production' | 'auth' | 'error';
  detail: string;
  at: string;
}

export interface ConnectionView {
  status: ConnectionStatus;
  label: string;
  auth: string;
  missing: string[];
  lastCheck: CheckRecord | null;
  stale: boolean;
}

const STALE_MS = 7 * 24 * 3600_000;

/** Nomes das variáveis definidas (não vazias). Nunca devolve valores. */
export function envPresence(names: readonly string[], env: NodeJS.ProcessEnv = process.env): Set<string> {
  return new Set(names.filter((n) => (env[n] ?? '').trim() !== ''));
}

/**
 * Situação ao vivo. Regra: nada aparece como conectado ou validado sem um teste real registrado;
 * credencial ausente ou removida derruba a situação mesmo com teste antigo positivo.
 */
export function deriveConnection(
  info: IntegrationInfo,
  present: Set<string>,
  last: CheckRecord | null,
  now = new Date(),
): ConnectionView {
  const missing = info.envVars.filter((v) => !present.has(v));
  const make = (status: ConnectionStatus, auth: string): ConnectionView => ({
    status,
    label: CONNECTION_STATUSES[status],
    auth,
    missing,
    lastCheck: last,
    stale: !!last && now.getTime() - Date.parse(last.at) > STALE_MS,
  });
  const needsCred = info.envVars.length > 0 && info.probe !== 'local';
  if (missing.length === info.envVars.length && info.envVars.length > 0)
    return make('not_connected', needsCred ? 'sem credencial' : 'não configurado');
  if (missing.length) return make('config_pending', `faltam ${missing.length} variável(is)`);
  if (info.probe === 'none')
    return make('config_pending', 'variáveis definidas; adaptador numa etapa futura');
  const credLabel = needsCred ? 'credencial definida, ainda não testada' : 'não se aplica';
  if (!last) return make('available_for_test', credLabel);
  if (last.ok) {
    const st =
      last.outcome === 'validated_production' || last.outcome === 'validated_test'
        ? last.outcome
        : 'connected';
    return make(st, needsCred ? 'aceita pelo provedor' : 'não se aplica');
  }
  if (last.outcome === 'auth') return make('auth_expired', 'recusada (expirada, revogada ou inválida)');
  return make('connection_error', needsCred ? 'não confirmada (falha antes de autenticar)' : 'não se aplica');
}

// ---------------- adaptadores desligados ----------------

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
