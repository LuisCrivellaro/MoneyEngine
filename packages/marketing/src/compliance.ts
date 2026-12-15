import type { ProductBrief } from './types.ts';

/**
 * Conformidade de texto publicitário. Regras do projeto (skill moneyengine-compliance) e das
 * políticas das plataformas: sem depoimento falso, resultado inventado, promessa enganosa,
 * escassez artificial, informação comercial falsa, uso indevido de marca ou imagem de terceiros
 * e alegação sem prova. É um filtro: passar não prova conformidade jurídica, e o Auditor revisa.
 */

export interface Violation {
  rule: string;
  severity: 'bloqueia' | 'atencao';
  excerpt: string;
  hint: string;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

interface Rule {
  id: string;
  severity: Violation['severity'];
  re: RegExp;
  hint: string;
}

/** Padrões em texto normalizado (minúsculo, sem acento). */
const RULES: Rule[] = [
  {
    id: 'escassez-artificial',
    severity: 'bloqueia',
    re: /\b(ultimas vagas|ultimas unidades|so hoje|somente hoje|acaba hoje|termina hoje|por tempo limitado|restam (apenas )?\d+|apenas \d+ (vagas|unidades)|oferta expira|corre que|antes que acabe|contagem regressiva)\b/,
    hint: 'Sem escassez: só limite real, escrito e cumprido (hoje não existe).',
  },
  {
    id: 'resultado-inventado',
    severity: 'bloqueia',
    re: /\b(aumente|aumentou|dobre|dobrou|triplique|multiplique|fature|faturou|lucre|lucrou|ganhe|ganhou)\b[^.!?]{0,40}(\d|%|r\$|mil|lucro|vendas)/,
    hint: 'Sem resultado financeiro prometido ou inventado: diga o que o produto faz.',
  },
  {
    id: 'promessa-enganosa',
    severity: 'bloqueia',
    re: /\b(garantido|garantimos (lucro|resultado|vendas)|lucro certo|nunca mais (perca|perde)|sem esforco|fique rico|renda extra garantida|100% (garantido|eficaz|seguro)|mais lucro)\b/,
    hint: 'Promessa que o produto não cumpre. Garantia só a de reembolso, com prazo.',
  },
  {
    id: 'alegacao-sem-prova',
    severity: 'bloqueia',
    re: /\b(o melhor|a melhor|o unico|a unica|numero 1|n[ºo°] ?1|lider de mercado|mais seguro|mais vendido|recomendado por (especialistas|nutricionistas|contadores))\b/,
    hint: 'Superlativo ou alegação sem prova com fonte.',
  },
  {
    id: 'depoimento-falso',
    severity: 'bloqueia',
    re: /(depoimento|testemunho|minhas clientes (dizem|falam)|veja o que (dizem|falam)|clientes satisfeitas|\d+ (clientes|confeiteiras|alunas) (ja )?(usam|aprovam|compraram))/,
    hint: 'Sem depoimento nem número de clientes enquanto não houver cliente real, com autorização.',
  },
  {
    id: 'atributo-pessoal',
    severity: 'bloqueia',
    re: /\bvoce (e|esta|anda) (endividad|falid|gord|pobre|doente|deprimid|quebrad)/,
    hint: 'Políticas da Meta: não afirmar característica pessoal do público.',
  },
  {
    id: 'preco-riscado',
    severity: 'atencao',
    re: /\bde r\$ ?\d+[,.]?\d* por r\$ ?\d+/,
    hint: 'Preço "de/por" só se o preço anterior existiu de verdade (CDC).',
  },
  {
    id: 'marcador-pendente',
    severity: 'bloqueia',
    re: /(\{\{|\}\}|\[data|\[preco|pendente|lorem ipsum|xxx)/,
    hint: 'Texto com marcador ou pendência não resolvida.',
  },
];

/** Aspas atribuídas a uma pessoa ("..." — Ana) parecem depoimento. */
const ATTRIBUTED_QUOTE = /["“][^"”]{8,}["”]\s*[-–—]\s*[A-ZÁÉÍÓÚ][a-zà-ú]+/;

/**
 * Trecho negado logo antes ("não sincroniza", "sem depoimento", "nem promete") é aviso honesto,
 * não promessa. Só vale com até duas palavras entre a negação e o trecho e sem pontuação no
 * meio: "não perca: últimas vagas" continua sendo escassez.
 */
const NEGATED = /\b(nao|nem|sem|nunca|jamais)\b(\s+[a-z]+){0,2}\s*$/;
const NEGATION_EXEMPT = new Set(['marcador-pendente', 'preco-riscado']);

/** Primeiro trecho que casa e não está negado. */
function firstAffirmed(n: string, re: RegExp, allowNegation: boolean): string | null {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  for (const m of n.matchAll(g)) {
    if (allowNegation && NEGATED.test(n.slice(Math.max(0, (m.index ?? 0) - 40), m.index))) continue;
    return m[0];
  }
  return null;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function checkCompliance(
  text: string,
  brief?: Pick<ProductBrief, 'forbiddenClaims' | 'requiredDisclaimers'>,
): Violation[] {
  const n = norm(text);
  const out: Violation[] = [];
  for (const r of RULES) {
    const m = firstAffirmed(n, r.re, !NEGATION_EXEMPT.has(r.id));
    if (m !== null) out.push({ rule: r.id, severity: r.severity, excerpt: m.slice(0, 80), hint: r.hint });
  }
  const q = ATTRIBUTED_QUOTE.exec(text);
  if (q)
    out.push({
      rule: 'depoimento-falso',
      severity: 'bloqueia',
      excerpt: q[0].slice(0, 80),
      hint: 'Citação atribuída a pessoa parece depoimento.',
    });
  if (brief) {
    for (const f of brief.forbiddenClaims) {
      if (f.trim() && firstAffirmed(n, new RegExp(escapeRe(norm(f))), true) !== null)
        out.push({
          rule: 'promessa-proibida-do-produto',
          severity: 'bloqueia',
          excerpt: f,
          hint: 'Listada pelo produto como promessa que ele não cumpre.',
        });
    }
    for (const d of brief.requiredDisclaimers) {
      if (n.includes(norm(d.when)) && !n.includes(norm(d.text)))
        out.push({
          rule: 'aviso-obrigatorio',
          severity: 'bloqueia',
          excerpt: d.when,
          hint: `Ao citar "${d.when}", incluir: "${d.text}".`,
        });
    }
  }
  return out;
}

export const blocking = (v: Violation[]) => v.filter((x) => x.severity === 'bloqueia');
