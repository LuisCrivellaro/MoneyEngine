import { mediaDuration, narrate, renderHtmlToPng, slideshowVideo } from '../../toolkit/src/index.ts';

/**
 * Ferramentas de produção como provedores trocáveis. O padrão é 100% local e gratuito
 * (Playwright + Edge para PNG, FFmpeg para vídeo, voz do Windows para narração). Provedores
 * pagos ficam registrados como pendentes: chamá-los falha com o motivo, sem gastar nada.
 */

export interface MediaTools {
  renderPng(html: string, out: string, size: { width: number; height: number }): Promise<string>;
  narrate(text: string, out: string): Promise<string>;
  slideshow(o: {
    images: string[];
    secondsEach: number;
    width: number;
    height: number;
    out: string;
    audio?: string;
  }): Promise<string>;
  duration(file: string): Promise<number | null>;
}

export const LOCAL_TOOLS: MediaTools = {
  renderPng: renderHtmlToPng,
  // Voz um pouco mais rápida que o normal: anúncio curto (Reels/TikTok) pede ritmo.
  narrate: (t, o) => narrate(t, o, 'Microsoft Maria Desktop', 2),
  slideshow: slideshowVideo,
  duration: mediaDuration,
};

export type Capability =
  | 'imagem'
  | 'video'
  | 'edicao'
  | 'narracao'
  | 'legenda'
  | 'design'
  | 'animacao'
  | 'remocao_fundo'
  | 'redimensionamento'
  | 'templates'
  | 'ugc';

export interface CreativeProvider {
  id: string;
  name: string;
  capabilities: Capability[];
  status: 'local_funcional' | 'gratuito_nao_instalado' | 'depende_conta' | 'depende_pagamento' | 'rejeitado';
  cost: string;
  limits: string;
  quality: string;
  commercialLicense: string;
  setup: string;
  /** Fonte da informação de custo/licença e data em que foi lida (ou "não conferido"). */
  checked: string;
}

/**
 * Biblioteca de ferramentas criativas. "local_funcional" = testado nesta máquina com evidência.
 * Custos e licenças de terceiros: conferir na fonte antes de contratar (campo checked).
 */
export const CREATIVE_PROVIDERS: readonly CreativeProvider[] = [
  {
    id: 'html-playwright',
    name: 'Templates HTML/CSS → PNG (Playwright + Edge)',
    capabilities: ['imagem', 'design', 'templates', 'redimensionamento'],
    status: 'local_funcional',
    cost: 'R$ 0',
    limits: 'Composição de texto, cores e telas reais; não gera foto nem ilustração',
    quality: 'Nítido e fiel à marca; visual de design gráfico, não fotográfico',
    commercialLicense: 'Código próprio; fontes do sistema; Playwright Apache-2.0',
    setup: 'Já instalado (me creative render)',
    checked: 'configs/tools.json (me-creative, teste 2026-12-13)',
  },
  {
    id: 'ffmpeg',
    name: 'FFmpeg (vídeo de cenas, cortes, legenda queimada, redimensionamento)',
    capabilities: ['video', 'edicao', 'legenda', 'redimensionamento', 'animacao'],
    status: 'local_funcional',
    cost: 'R$ 0',
    limits: 'Animação simples (transições); sem geração de cena',
    quality: 'Vídeo de demonstração com telas reais e transição',
    commercialLicense: 'GPL (build gyan.dev full); uso como ferramenta, sem redistribuir',
    setup: 'Já instalado (MONEYENGINE_FFMPEG_PATH opcional)',
    checked: 'configs/tools.json (ffmpeg, teste 2026-12-13)',
  },
  {
    id: 'windows-sapi',
    name: 'Voz do Windows (System.Speech, Microsoft Maria pt-BR)',
    capabilities: ['narracao'],
    status: 'local_funcional',
    cost: 'R$ 0',
    limits: 'Voz robótica; serve para rascunho e demonstração',
    quality: 'Baixa; identificar como voz sintética',
    commercialLicense: 'Recurso do Windows; voz sintética identificada no criativo',
    setup: 'Já disponível (Windows)',
    checked: 'configs/tools.json (me-creative, teste 2026-12-13)',
  },
  {
    id: 'srt-local',
    name: 'Legenda SRT gerada do roteiro',
    capabilities: ['legenda'],
    status: 'local_funcional',
    cost: 'R$ 0',
    limits: 'Tempo dividido por cena (não por fala detectada)',
    quality: 'Suficiente para vídeo de cenas',
    commercialLicense: 'Código próprio',
    setup: 'buildSrt (toolkit)',
    checked: 'teste automatizado',
  },
  {
    id: 'remotion',
    name: 'Remotion (vídeo programático em React)',
    capabilities: ['video', 'animacao', 'templates'],
    status: 'gratuito_nao_instalado',
    cost: 'Gratuito para pessoa física e empresa de até 3 pessoas (licença Remotion)',
    limits: 'Exige instalar dependências e Chrome headless',
    quality: 'Animação rica',
    commercialLicense: 'Remotion License: conferir faixa da empresa antes de usar',
    setup: 'Não instalado; FFmpeg cobre a necessidade atual',
    checked: 'configs/tools.json (remotion, 2026-12-13)',
  },
  {
    id: 'ia-imagem-video',
    name: 'Geração de imagem e vídeo por IA (fal, Runway e similares)',
    capabilities: ['imagem', 'video', 'remocao_fundo', 'ugc'],
    status: 'depende_pagamento',
    cost: 'Créditos pagos por geração (A CONFERIR na página de preços de cada provedor)',
    limits: 'Licença comercial e uso de rosto variam por provedor',
    quality: 'Alta, com risco de alucinação de texto e de mãos',
    commercialLicense: 'Termos de cada provedor; avatar humano exige identificação de IA',
    setup: 'Conta + chave + aprovação do Luis + teto em configs/marketing.json',
    checked: 'configs/tools.json (ia-imagem-video, 2026-12-13)',
  },
  {
    id: 'figma-canva',
    name: 'Figma / Canva',
    capabilities: ['design', 'templates', 'remocao_fundo', 'redimensionamento'],
    status: 'depende_conta',
    cost: 'Plano gratuito existe; recursos de marca e remoção de fundo podem ser pagos (A CONFERIR)',
    limits: 'Exige conta; automação por API limitada',
    quality: 'Alta, manual',
    commercialLicense: 'Termos da plataforma; elementos do acervo têm licença própria',
    setup: 'Conta do Luis',
    checked: 'configs/tools.json (figma-canva, 2026-12-13)',
  },
  {
    id: 'criadora-ugc',
    name: 'Criadora de conteúdo real (UGC) com contrato',
    capabilities: ['ugc', 'video', 'narracao'],
    status: 'depende_pagamento',
    cost: 'Cachê por vídeo (A CONFERIR); exige aprovação',
    limits: 'Pessoa real usando o app de verdade, com divulgação de parceria',
    quality: 'Alta credibilidade quando a experiência é real',
    commercialLicense: 'Contrato com cessão de uso de imagem e prazo',
    setup: 'Decisão do Luis; roteiros UGC prontos',
    checked: 'não conferido',
  },
  {
    id: 'imagemagick-pillow',
    name: 'ImageMagick / Pillow',
    capabilities: ['redimensionamento', 'remocao_fundo'],
    status: 'rejeitado',
    cost: 'R$ 0',
    limits: 'Redundante com Playwright + FFmpeg',
    quality: '-',
    commercialLicense: 'Apache-2.0 / HPND',
    setup: 'Não usar',
    checked: 'configs/tools.json (2026-12-13)',
  },
];

/** Provedor pago ainda não configurado: chamar falha com o motivo, sem gastar. */
export class PendingProvider {
  readonly id: string;
  constructor(id: string) {
    this.id = id;
  }
  async generate(): Promise<never> {
    const p = CREATIVE_PROVIDERS.find((x) => x.id === this.id);
    throw new Error(
      `provedor ${this.id} não configurado (${p?.status ?? 'desconhecido'}): ${p?.setup ?? ''}`,
    );
  }
}
