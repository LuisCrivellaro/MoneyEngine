import type { CreativeKind, FrameworkId, Platform, ProductBrief, Stage } from './types.ts';

/**
 * Biblioteca de frameworks de copy. A seleção é por encaixe (estágio do público, formato,
 * canal e o que o produto consegue provar), nunca "todos de uma vez". Cada framework diz
 * o que exige de prova: sem a prova, ele perde pontos ou fica fora.
 */
export interface Framework {
  id: FrameworkId;
  name: string;
  steps: string[];
  stages: Stage[];
  kinds: CreativeKind[];
  /** Exigências de prova: 'screens' (telas reais), 'objections', 'competitors', 'story', 'results'. */
  needs: ('screens' | 'objections' | 'competitors' | 'story' | 'results')[];
  risk: string;
}

export const FRAMEWORKS: readonly Framework[] = [
  {
    id: 'aida',
    name: 'AIDA (Atenção, Interesse, Desejo, Ação)',
    steps: [
      'Atenção: gancho',
      'Interesse: o problema ou a curiosidade',
      'Desejo: o benefício verificável',
      'Ação: CTA claro',
    ],
    stages: ['frio', 'morno'],
    kinds: ['static', 'copy', 'reel', 'tiktok', 'video'],
    needs: [],
    risk: 'Desejo vira exagero fácil: só benefício que o produto entrega.',
  },
  {
    id: 'pas',
    name: 'PAS (Problema, Agitação, Solução)',
    steps: [
      'Problema real do público',
      'Consequência concreta (sem drama inventado)',
      'Solução: o produto e como ele resolve',
    ],
    stages: ['frio', 'morno'],
    kinds: ['static', 'copy', 'carousel', 'reel', 'tiktok', 'video'],
    needs: [],
    risk: 'Agitação não pode afirmar atributo pessoal ("você está endividada?").',
  },
  {
    id: 'bab',
    name: 'BAB (Antes, Depois, Ponte)',
    steps: ['Antes: como é hoje', 'Depois: como fica com a tarefa resolvida', 'Ponte: o produto'],
    stages: ['frio', 'morno'],
    kinds: ['static', 'copy', 'carousel', 'reel'],
    needs: [],
    risk: '"Depois" descreve a tarefa resolvida, nunca resultado financeiro prometido.',
  },
  {
    id: 'fab',
    name: 'FAB (Recurso, Vantagem, Benefício)',
    steps: ['Recurso que existe', 'Vantagem sobre o jeito atual', 'Benefício para a pessoa'],
    stages: ['morno', 'quente'],
    kinds: ['static', 'copy', 'carousel'],
    needs: [],
    risk: 'Recurso listado precisa existir no produto hoje.',
  },
  {
    id: 'storytelling',
    name: 'Storytelling',
    steps: ['Personagem e situação', 'Conflito', 'Virada', 'Resolução com o produto'],
    stages: ['frio'],
    kinds: ['video', 'reel', 'tiktok', 'ugc_script'],
    needs: ['story'],
    risk: 'Sem cliente real, a história é encenação e precisa ser identificada como tal; nunca vira depoimento.',
  },
  {
    id: 'problem-solution',
    name: 'Problema e solução',
    steps: ['Problema em uma frase', 'Solução em uma frase', 'Prova (demonstração)'],
    stages: ['frio', 'morno'],
    kinds: ['static', 'copy', 'reel', 'tiktok', 'story'],
    needs: [],
    risk: 'Baixo, se a prova for demonstração real.',
  },
  {
    id: 'before-after',
    name: 'Antes e depois',
    steps: ['Antes (processo atual)', 'Depois (processo com o produto)'],
    stages: ['frio', 'morno'],
    kinds: ['static', 'carousel', 'reel', 'tiktok'],
    needs: ['screens'],
    risk: 'Antes e depois de processo, não de resultado; as políticas de anúncio barram antes/depois de corpo e de dinheiro.',
  },
  {
    id: 'direct-response',
    name: 'Resposta direta',
    steps: ['Oferta clara', 'Para quem é', 'Preço e condição', 'CTA único'],
    stages: ['quente'],
    kinds: ['static', 'copy', 'story'],
    needs: [],
    risk: 'Sem urgência falsa nem preço riscado inexistente.',
  },
  {
    id: 'demo',
    name: 'Demonstração do produto',
    steps: ['Tarefa', 'Tela real fazendo a tarefa', 'Resultado na tela (dados de exemplo rotulados)', 'CTA'],
    stages: ['frio', 'morno', 'quente'],
    kinds: ['reel', 'tiktok', 'video', 'static', 'story', 'carousel'],
    needs: ['screens'],
    risk: 'Números de tela rotulados como exemplo.',
  },
  {
    id: 'objection',
    name: 'Quebra de objeção',
    steps: ['Objeção real em pergunta', 'Resposta honesta (inclusive "se X resolve, use X")', 'CTA'],
    stages: ['morno', 'quente'],
    kinds: ['static', 'copy', 'carousel', 'story', 'reel'],
    needs: ['objections'],
    risk: 'A objeção precisa ter sido observada ou registrada como hipótese.',
  },
  {
    id: 'comparison',
    name: 'Comparação de alternativas',
    steps: ['Alternativas que o público usa', 'Critérios objetivos', 'Onde o produto encaixa e onde não'],
    stages: ['morno', 'quente'],
    kinds: ['static', 'carousel', 'copy', 'video'],
    needs: ['competitors'],
    risk: 'Sem nome de concorrente nem logo; dado de concorrente só com fonte e data; nunca "melhor que".',
  },
];

export function framework(id: FrameworkId): Framework {
  const f = FRAMEWORKS.find((x) => x.id === id);
  if (!f) throw new Error(`framework desconhecido: ${id}`);
  return f;
}

export interface FrameworkPick {
  id: FrameworkId;
  score: number;
  reason: string;
}

/**
 * Escolhe os frameworks que cabem no produto, no estágio e no formato. Retorna no máximo `limit`
 * (padrão 2). Frameworks cuja prova o produto não tem ficam fora, com o motivo.
 */
export function selectFrameworks(
  brief: ProductBrief,
  ctx: { stage: Stage; kind: CreativeKind; platform: Platform; competitorsKnown: number; limit?: number },
): { picks: FrameworkPick[]; excluded: { id: FrameworkId; reason: string }[] } {
  const has = {
    screens: brief.screens.length > 0,
    objections: brief.objections.length > 0,
    competitors: ctx.competitorsKnown > 0,
    story: false,
    results: false,
  };
  const excluded: { id: FrameworkId; reason: string }[] = [];
  const picks: FrameworkPick[] = [];
  for (const f of FRAMEWORKS) {
    const missing = f.needs.filter((n) => !has[n]);
    if (missing.length) {
      excluded.push({
        id: f.id,
        reason: `falta prova: ${missing.map((m) => ({ screens: 'telas reais', objections: 'objeções registradas', competitors: 'concorrentes com fonte', story: 'história real de cliente', results: 'resultado medido' })[m]).join(', ')}`,
      });
      continue;
    }
    let score = 0;
    const why: string[] = [];
    if (f.stages.includes(ctx.stage)) {
      score += 3;
      why.push(`serve ao público ${ctx.stage}`);
    }
    if (f.kinds.includes(ctx.kind)) {
      score += 3;
      why.push(`encaixa no formato ${ctx.kind}`);
    }
    if ((ctx.platform === 'tiktok' || ctx.kind === 'reel' || ctx.kind === 'tiktok') && f.id === 'demo') {
      score += 2;
      why.push('vídeo curto favorece demonstração nos primeiros segundos');
    }
    if (f.id === 'demo' && has.screens) {
      score += 2;
      why.push('há telas reais do produto');
    }
    if (f.id === 'objection' && brief.objections.length >= 3) {
      score += 1;
      why.push(`${brief.objections.length} objeções registradas`);
    }
    if (f.id === 'comparison' && ctx.stage !== 'frio') {
      score += 1;
      why.push('público que já compara alternativas');
    }
    if (f.id === 'direct-response' && brief.priceStatus === 'hipotese') {
      score -= 2;
      why.push('preço ainda em hipótese reduz o peso da oferta direta');
    }
    if (f.id === 'pas' && brief.pains.length > 0) {
      score += 1;
      why.push('dores com fonte');
    }
    if (score > 0) picks.push({ id: f.id, score, reason: why.join('; ') });
  }
  picks.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return { picks: picks.slice(0, ctx.limit ?? 2), excluded };
}
