/**
 * Biblioteca de funis. Cada funil diz quando usar, quando NÃO usar e quais seções a página tem.
 * Regra geral: o funil mais simples que vende o produto. Página simples resolve a maioria dos
 * produtos de pagamento único abaixo de R$ 100; VSL, quiz e workshop só com conteúdo real pronto.
 */

export type SectionId =
  | 'hero'
  | 'demo'
  | 'video'
  | 'quiz'
  | 'problem'
  | 'benefits'
  | 'features'
  | 'audience'
  | 'screens'
  | 'offer'
  | 'plans'
  | 'bundle'
  | 'faq'
  | 'support'
  | 'conditions'
  | 'supplier';

export interface FunnelTemplate {
  id: string;
  name: string;
  whenToUse: string;
  whenNotToUse: string;
  /** Conteúdo que precisa existir antes de usar (sem isso, o funil é recusado). */
  requires: (
    | 'demo_media'
    | 'video'
    | 'quiz'
    | 'free_product'
    | 'plans'
    | 'bundle_items'
    | 'session_date'
    | 'service_scope'
  )[];
  sections: SectionId[];
  /** Variante visual da página (o tema vem da marca do produto). */
  layout: 'compact' | 'demo-first' | 'video-first' | 'quiz-first' | 'plans' | 'long';
  complexity: 1 | 2 | 3;
}

const TAIL: SectionId[] = ['faq', 'support', 'conditions', 'supplier'];

export const FUNNELS: readonly FunnelTemplate[] = [
  {
    id: 'direct',
    name: 'Venda direta',
    whenToUse: 'Produto simples e barato, fácil de entender pela descrição e uma imagem.',
    whenNotToUse: 'Quando o valor só aparece vendo o produto funcionar (use demonstração).',
    requires: [],
    sections: ['hero', 'benefits', 'features', 'offer', ...TAIL],
    layout: 'compact',
    complexity: 1,
  },
  {
    id: 'demo-landing',
    name: 'Landing page com demonstração',
    whenToUse: 'Software ou template cujo valor aparece em capturas e vídeo curto da tela.',
    whenNotToUse: 'Sem capturas reais do produto pronto.',
    requires: ['demo_media'],
    sections: ['hero', 'demo', 'problem', 'benefits', 'screens', 'audience', 'offer', ...TAIL],
    layout: 'demo-first',
    complexity: 1,
  },
  {
    id: 'vsl-landing',
    name: 'Landing page com VSL',
    whenToUse: 'Oferta que precisa de explicação longa (ticket acima de R$ 197, mudança de hábito).',
    whenNotToUse: 'Produto barato ou autoexplicativo; sem vídeo pronto com voz identificada (IA ou pessoa).',
    requires: ['video'],
    sections: ['video', 'hero', 'problem', 'benefits', 'offer', ...TAIL],
    layout: 'video-first',
    complexity: 2,
  },
  {
    id: 'quiz',
    name: 'Quiz comercial',
    whenToUse: 'Público heterogêneo em que a recomendação muda conforme as respostas.',
    whenNotToUse: 'Um só produto para todos; quiz que não muda a recomendação é enrolação.',
    requires: ['quiz'],
    sections: ['quiz', 'hero', 'benefits', 'offer', ...TAIL],
    layout: 'quiz-first',
    complexity: 3,
  },
  {
    id: 'freemium',
    name: 'Produto gratuito com upgrade pago',
    whenToUse: 'Versão grátis útil de verdade e upgrade com benefício claro (ex.: modo demonstração).',
    whenNotToUse: 'Quando a versão grátis canibaliza a paga ou é só isca sem uso real.',
    requires: ['free_product'],
    sections: ['hero', 'demo', 'benefits', 'plans', 'offer', ...TAIL],
    layout: 'demo-first',
    complexity: 2,
  },
  {
    id: 'one-time',
    name: 'Produto de pagamento único',
    whenToUse: 'Ferramenta sem custo recorrente relevante por cliente.',
    whenNotToUse: 'Quando há custo mensal por cliente (servidor, IA): avalie assinatura.',
    requires: [],
    sections: ['hero', 'problem', 'benefits', 'features', 'offer', ...TAIL],
    layout: 'compact',
    complexity: 1,
  },
  {
    id: 'subscription',
    name: 'Assinatura',
    whenToUse: 'Serviço com custo e entrega contínuos (dados, atualizações frequentes, IA).',
    whenNotToUse:
      'Produto que funciona sozinho depois da compra: mensalidade sem entrega contínua é abusiva.',
    requires: ['plans'],
    sections: ['hero', 'benefits', 'plans', 'offer', ...TAIL],
    layout: 'plans',
    complexity: 2,
  },
  {
    id: 'business-license',
    name: 'Licenciamento empresarial',
    whenToUse: 'Equipes que precisam de várias licenças, nota fiscal e contrato.',
    whenNotToUse: 'Público de pessoa física ou MEI sozinho.',
    requires: ['plans'],
    sections: ['hero', 'benefits', 'features', 'plans', 'offer', ...TAIL],
    layout: 'plans',
    complexity: 2,
  },
  {
    id: 'bundle',
    name: 'Pacote de produtos',
    whenToUse: 'Dois ou mais produtos prontos que se complementam, com desconto real e declarado.',
    whenNotToUse: 'Itens que não existem ou "bônus" sem valor próprio.',
    requires: ['bundle_items'],
    sections: ['hero', 'bundle', 'benefits', 'offer', ...TAIL],
    layout: 'long',
    complexity: 2,
  },
  {
    id: 'recorded-workshop',
    name: 'Workshop gravado',
    whenToUse: 'Conteúdo em vídeo já gravado, identificado como gravação (sem simular ao vivo).',
    whenNotToUse: 'Para fingir evento ao vivo ou escassez de vagas.',
    requires: ['video', 'session_date'],
    sections: ['video', 'hero', 'benefits', 'offer', ...TAIL],
    layout: 'video-first',
    complexity: 2,
  },
  {
    id: 'implementation-service',
    name: 'Oferta de implantação personalizada',
    whenToUse: 'Serviço humano com escopo, prazo e limite de vagas reais.',
    whenNotToUse: 'Quando ninguém pode prestar o serviço no prazo prometido.',
    requires: ['service_scope'],
    sections: ['hero', 'problem', 'features', 'offer', ...TAIL],
    layout: 'long',
    complexity: 3,
  },
];

export function funnel(id: string): FunnelTemplate {
  const f = FUNNELS.find((x) => x.id === id);
  if (!f) throw new Error(`funil desconhecido: ${id} (${FUNNELS.map((x) => x.id).join(', ')})`);
  return f;
}

export interface FunnelFacts {
  priceCents: number;
  monetization: 'one_time' | 'subscription' | 'business';
  hasDemoMedia: boolean;
  hasVideo: boolean;
  hasFreeVersion: boolean;
  bundleItems: number;
}

/** Recomenda o funil mais simples compatível com os fatos do produto (e diz por quê). */
export function recommendFunnel(f: FunnelFacts): { id: string; reason: string } {
  if (f.monetization === 'subscription')
    return { id: 'subscription', reason: 'cobrança recorrente declarada' };
  if (f.monetization === 'business') return { id: 'business-license', reason: 'venda para equipes' };
  if (f.bundleItems >= 2) return { id: 'bundle', reason: 'dois ou mais produtos prontos' };
  if (f.priceCents >= 19_700 && f.hasVideo)
    return { id: 'vsl-landing', reason: 'ticket alto com vídeo pronto' };
  if (f.hasDemoMedia)
    return { id: 'demo-landing', reason: 'o valor aparece vendo a tela; capturas reais existem' };
  return { id: 'direct', reason: 'produto simples: uma página curta basta' };
}

/** Confere se o conteúdo exigido pelo funil existe. */
export function missingForFunnel(
  id: string,
  have: Partial<Record<FunnelTemplate['requires'][number], boolean>>,
): string[] {
  return funnel(id).requires.filter((r) => !have[r]);
}
