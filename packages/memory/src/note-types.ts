/**
 * Tipos de nota do MoneyEngine Brain: template, pasta padrão e status permitidos.
 * Espelha o "Protocolo de Memoria" do cofre (14 - Operations/SOPs/Protocolo de Memoria.md).
 * O script autônomo do cofre (.brain/me-brain.mjs) mantém uma cópia própria desta tabela,
 * porque precisa funcionar sem o repositório; o teste de integração compara as duas.
 */
export interface NoteTypeDef {
  template: string;
  folder: string;
  statuses: readonly string[];
  /** Notas de evento recebem o prefixo AAAA-MM-DD no nome. */
  event: boolean;
}

export const NOTE_TYPES = {
  oferta: {
    template: 'TPL - Mineracao de Oferta',
    folder: '03 - Offer Hunter/Ofertas Mineradas',
    statuses: ['minerada', 'em-analise', 'validada', 'rejeitada', 'vencedora'],
    event: false,
  },
  validacao: {
    template: 'TPL - Validacao de Produto',
    folder: '03 - Offer Hunter/Ofertas em Analise',
    statuses: ['em-andamento', 'concluida'],
    event: true,
  },
  pesquisa: {
    template: 'TPL - Pesquisa de Mercado',
    folder: '02 - Market Intelligence/Pesquisas',
    statuses: ['em-andamento', 'concluida', 'desatualizada'],
    event: true,
  },
  concorrente: {
    template: 'TPL - Analise de Concorrente',
    folder: '02 - Market Intelligence/Concorrentes',
    statuses: ['monitorando', 'arquivado'],
    event: false,
  },
  produto: {
    template: 'TPL - Desenvolvimento de Produto',
    folder: '04 - Product Factory/Produtos Planejados',
    statuses: ['planejado', 'em-desenvolvimento', 'ativo', 'descontinuado'],
    event: false,
  },
  funil: {
    template: 'TPL - Criacao de Funil',
    folder: '05 - Sales Funnels',
    statuses: ['rascunho', 'em-teste', 'ativo', 'pausado'],
    event: false,
  },
  anuncio: {
    template: 'TPL - Criacao de Anuncio',
    folder: '06 - Creative Factory/Criativos em Teste',
    statuses: ['rascunho', 'em-teste', 'vencedor', 'perdedor', 'pausado'],
    event: false,
  },
  campanha: {
    template: 'TPL - Analise de Campanha',
    folder: '07 - Paid Traffic',
    statuses: ['planejada', 'ativa', 'pausada', 'encerrada'],
    event: false,
  },
  'teste-ab': {
    template: 'TPL - Teste AB',
    folder: '07 - Paid Traffic/Testes',
    statuses: ['planejado', 'rodando', 'concluido'],
    event: true,
  },
  'relatorio-financeiro': {
    template: 'TPL - Relatorio Financeiro',
    folder: '10 - Financial Intelligence/Relatorios Financeiros',
    statuses: ['rascunho', 'fechado'],
    event: true,
  },
  lucratividade: {
    template: 'TPL - Analise de Lucratividade',
    folder: '10 - Financial Intelligence/Lucros',
    statuses: ['rascunho', 'fechado'],
    event: true,
  },
  aprendizado: {
    template: 'TPL - Registro de Aprendizado',
    folder: '13 - Collective Memory/Aprendizados',
    statuses: ['ativo', 'desatualizado', 'substituido'],
    event: true,
  },
  erro: {
    template: 'TPL - Registro de Erro',
    folder: '13 - Collective Memory/Erros e Solucoes',
    statuses: ['aberto', 'resolvido'],
    event: true,
  },
  decisao: {
    template: 'TPL - Decisao Estrategica',
    folder: '13 - Collective Memory/Decisoes',
    statuses: ['proposta', 'aprovada', 'rejeitada', 'revogada'],
    event: true,
  },
  experimento: {
    template: 'TPL - Registro de Experimento',
    folder: '13 - Collective Memory/Experimentos',
    statuses: ['planejado', 'rodando', 'concluido', 'cancelado'],
    event: true,
  },
  handoff: {
    template: 'TPL - Transferencia de Tarefa',
    folder: '14 - Operations/Handoffs',
    statuses: ['pendente', 'aceita', 'concluida', 'cancelada'],
    event: true,
  },
  checkpoint: {
    template: 'TPL - Checkpoint de Sessao',
    folder: '15 - Reports/Checkpoints',
    statuses: ['concluido', 'interrompido'],
    event: true,
  },
  'relatorio-diario': {
    template: 'TPL - Relatorio Diario',
    folder: '15 - Reports/Diarios',
    statuses: ['rascunho', 'fechado'],
    event: true,
  },
  auditoria: {
    template: 'TPL - Auditoria',
    folder: '14 - Operations/Auditorias',
    statuses: ['aberta', 'concluida'],
    event: true,
  },
} as const satisfies Record<string, NoteTypeDef>;

export type NoteType = keyof typeof NOTE_TYPES;
export const NOTE_TYPE_NAMES = Object.keys(NOTE_TYPES) as NoteType[];

export const EVIDENCE = ['hipotese', 'indicio', 'comprovado'] as const;
export const CONFIDENCE = ['baixa', 'media', 'alta'] as const;

/** Pastas em que qualquer agente pode escrever (memória coletiva e coordenação). */
export const COMMON_WRITE_SCOPES = [
  '13 - Collective Memory',
  '14 - Operations/Handoffs',
  '15 - Reports/Checkpoints',
  '17 - Inbox',
] as const;

/** Nunca graváveis pela camada de integração. */
export const FORBIDDEN_WRITE = ['.obsidian', '.brain', '.trash', '.git', '16 - Templates'] as const;
/** Graváveis só por humano (escopo "all" + ator "luis"). */
export const HUMAN_ONLY = ['00 - Command Center/MASTER_RULES.md'] as const;

export const TEMPLATES_DIR = '16 - Templates';
export const CHECKPOINT_FILE = '00 - Command Center/CHECKPOINT.md';
export const MASTER_CONTEXT_FILE = '00 - Command Center/MASTER_CONTEXT.md';
export const MEMORY_INDEX_FILE = '00 - Command Center/MEMORY_INDEX.md';
export const WINNING_DIR = '13 - Collective Memory/Estrategias Vencedoras';
export const FAILED_DIR = '13 - Collective Memory/Estrategias Fracassadas';
