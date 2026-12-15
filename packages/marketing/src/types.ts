/**
 * Tipos do sistema de anúncios e criativos (Etapa 10). Tudo aqui é planejamento e produção:
 * nada publica anúncio nem gasta dinheiro (BlockedAdsWriter, Etapa 09). Cada dado tem origem.
 */

export type Platform = 'meta' | 'tiktok' | 'google' | 'youtube';
export const PLATFORMS: readonly Platform[] = ['meta', 'tiktok', 'google', 'youtube'];

/** Origem de um dado: de onde veio e quando. Sem origem, o dado não entra. */
export interface Source {
  /** URL pública, caminho no repositório ou "sessão:<quem>". */
  ref: string;
  capturedAt: string;
  /** FATO lido na fonte, HIPÓTESE ou PREFERÊNCIA (regra do projeto). */
  kind: 'fato' | 'hipotese' | 'preferencia';
}

export interface Sourced<T = string> {
  value: T;
  source: Source;
}

/** Ficha do produto montada automaticamente a partir dos arquivos do produto. */
export interface ProductBrief {
  slug: string;
  name: string;
  description: string;
  priceCents: number | null;
  /** "hipotese" enquanto o Luis não decidir o preço: bloqueia a publicação. */
  priceStatus: 'hipotese' | 'decidido';
  currency: string;
  monetization: string;
  landingPath: string;
  checkoutUrl: string | null;
  headline: string;
  subheadline: string;
  cta: string;
  benefits: { title: string; text: string }[];
  features: string[];
  audience: { for: string[]; notFor: string[] };
  icp: Sourced | null;
  pains: Sourced[];
  desires: Sourced[];
  objections: { q: string; a: string }[];
  differentiators: Sourced[];
  /** Frases que nunca podem aparecer (promessas que o produto não cumpre). */
  forbiddenClaims: string[];
  /** Avisos obrigatórios: quando `when` aparece no texto, `text` precisa estar no criativo. */
  requiredDisclaimers: { when: string; text: string }[];
  notices: string[];
  brand: {
    name: string;
    colors: Record<string, string>;
    logoPath: string | null;
    faceless: boolean;
  };
  screens: { path: string; alt: string; caption: string }[];
  guarantee: string;
  publishBlockers: string[];
  sources: string[];
}

export type FrameworkId =
  | 'aida'
  | 'pas'
  | 'bab'
  | 'fab'
  | 'storytelling'
  | 'problem-solution'
  | 'before-after'
  | 'direct-response'
  | 'demo'
  | 'objection'
  | 'comparison';

export type Stage = 'frio' | 'morno' | 'quente';

export type CreativeKind =
  | 'static'
  | 'carousel'
  | 'story'
  | 'reel'
  | 'tiktok'
  | 'video'
  | 'video_script'
  | 'ugc_script'
  | 'demo_script'
  | 'copy';

export type CreativeStatus =
  'rascunho' | 'em_avaliacao' | 'aprovado' | 'corrigir' | 'reprovado' | 'arquivado';

export interface Concept {
  id: string;
  name: string;
  angle: string;
  framework: FrameworkId;
  stage: Stage;
  audience: string;
  insight: string;
  visual: string;
  storyboard: string[];
  formats: string[];
  proof: string;
}

export interface AdCopy {
  id: string;
  concept: string;
  framework: FrameworkId;
  platform: Platform;
  primaryText: string;
  headline: string;
  description: string;
  cta: string;
  stage: Stage;
}

export interface VideoScript {
  id: string;
  kind: 'video' | 'ugc' | 'demo';
  title: string;
  concept: string;
  framework: FrameworkId;
  durationSec: number;
  platform: Platform;
  /** Cada cena: o que aparece, o que se ouve, texto na tela. */
  scenes: { visual: string; voice: string; onScreen: string; seconds: number }[];
  disclosure: string;
  /** Telas reais do produto usadas no vídeo renderizado (caminhos relativos ao produto). */
  screens?: string[];
}

export interface Targeting {
  id: string;
  name: string;
  platform: Platform;
  stage: Stage;
  hypothesis: string;
  audience: string;
  signals: string[];
  exclusions: string[];
  placements: string[];
  source: Source;
}

/** Pacote de conteúdo escrito por um agente (copywriter, diretor criativo, gestor de tráfego). */
export interface ContentPack {
  product: string;
  author: string;
  createdAt: string;
  note: string;
  concepts: Concept[];
  headlines: { text: string; concept: string; framework: FrameworkId }[];
  hooks: { text: string; concept: string; type: string }[];
  copies: AdCopy[];
  statics: {
    id: string;
    concept: string;
    template: string;
    formats: string[];
    vars: Record<string, string>;
    screen?: string;
  }[];
  carousel?: { id: string; concept: string; slides: { title: string; body: string; screen?: string }[] };
  videos: VideoScript[];
  targeting: Targeting[];
  abTests: {
    platform: Platform;
    variable: TestVariable;
    control: string;
    challengers: string[];
    hypothesis: string;
    objective: string;
    audience: string;
  }[];
  campaign: {
    platform: Platform;
    objective: 'vendas' | 'trafego' | 'reconhecimento';
    slug: string;
    hypotheses: string[];
    adsets: { targeting: string; ads: { creative: string; copy: string | null }[] }[];
  };
  remarketing: {
    audiences: { id: string; name: string; rule: string; windowDays: number; message: string }[];
    exclusions: string[];
    frequencyCap: string;
    notes: string;
  };
}

export interface ScoreCriterion {
  id: string;
  label: string;
  weight: number;
  score: number;
  reason: string;
}

export interface CreativeScore {
  total: number;
  criteria: ScoreCriterion[];
  violations: string[];
  verdict: 'aprovado' | 'corrigir' | 'reprovado';
  note: string;
}

export interface Variation {
  id: string;
  product: string;
  platform: Platform;
  testId: string;
  arm: string;
  variable: TestVariable;
  value: string;
  hypothesis: string;
  objective: string;
  audience: string;
  createdAt: string;
  version: number;
  status: 'planejada' | 'em_teste' | 'concluida' | 'descartada';
  baseCreative: string;
  costCents: number;
  /** Métricas futuras: nulas até existir dado real de plataforma. */
  metrics: null | {
    impressions: number;
    clicks: number;
    conversions: number;
    spendCents: number;
    revenueCents: number;
    source: string;
  };
}

export type TestVariable =
  | 'headline'
  | 'hook'
  | 'cta'
  | 'imagem'
  | 'video'
  | 'argumento'
  | 'oferta'
  | 'estilo'
  | 'formato'
  | 'publico'
  | 'angulo';
