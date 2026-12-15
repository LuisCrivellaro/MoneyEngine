import { blocking, checkCompliance, type Violation } from './compliance.ts';
import { classifyHook } from './intel.ts';
import type { CreativeKind, CreativeScore, Platform, ProductBrief, ScoreCriterion } from './types.ts';

/**
 * Avaliação heurística de criativos (0 a 100) com justificativa por critério. Mede qualidade e
 * conformidade do material; NÃO prevê venda, CTR nem lucro. O critério de conformidade manda:
 * violação que bloqueia reprova ou manda corrigir, independentemente da nota.
 */

export interface ScoreInput {
  kind: CreativeKind;
  platform: Platform;
  size?: { width: number; height: number } | null;
  hook?: string;
  headline?: string;
  body?: string;
  cta?: string;
  onScreen?: string[];
  colors?: { fg: string; bg: string };
  durationSec?: number;
  firstSceneSec?: number;
  usesRealScreen?: boolean;
  hasVisualDirection?: boolean;
  /** Textos de concorrentes registrados (para medir semelhança, nunca para copiar). */
  competitorTexts?: string[];
}

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9%$]+/)
    .filter(Boolean);

function trigrams(s: string): Set<string> {
  const w = words(s);
  const out = new Set<string>();
  for (let i = 0; i + 2 < w.length; i++) out.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
  return out;
}

/** Semelhança de Jaccard entre trigramas de palavras (0 a 1). */
export function similarity(a: string, b: string): number {
  const x = trigrams(a);
  const y = trigrams(b);
  if (!x.size || !y.size) return 0;
  let inter = 0;
  for (const t of x) if (y.has(t)) inter++;
  return inter / (x.size + y.size - inter);
}

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = Number.parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG entre duas cores hex. */
export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}

const CTA_VERBS =
  /^(conhe[cç]a|veja|calcule|baixe|teste|experimente|saiba|quero|acesse|descubra|comece|garanta|assista|confira|monte|compare)/i;
const VIDEO_KINDS: CreativeKind[] = ['reel', 'tiktok', 'video', 'video_script', 'ugc_script', 'demo_script'];
const RATIOS: Record<Platform, number[]> = {
  meta: [1, 0.8, 0.5625],
  tiktok: [0.5625],
  youtube: [0.5625, 1.7778],
  google: [1.9108, 1, 1.7778],
};
const FIXABLE = new Set(['aviso-obrigatorio', 'marcador-pendente']);

export function scoreCreative(
  input: ScoreInput,
  brief: ProductBrief,
  opts: { minScore: number },
): CreativeScore {
  const all = [input.hook, input.headline, input.body, input.cta, ...(input.onScreen ?? [])]
    .filter(Boolean)
    .join('\n');
  const violations: Violation[] = checkCompliance(all, brief);
  const blockers = blocking(violations);
  const c: ScoreCriterion[] = [];
  const add = (id: string, label: string, weight: number, score: number, reason: string) =>
    c.push({ id, label, weight, score: Math.max(0, Math.min(100, Math.round(score))), reason });
  const isVideo = VIDEO_KINDS.includes(input.kind);

  // 1. Qualidade visual
  {
    let s = 40;
    const why: string[] = [];
    if (input.usesRealScreen) {
      s += 40;
      why.push('usa tela real do produto');
    }
    if (input.hasVisualDirection || input.size) {
      s += 20;
      why.push(input.size ? 'renderizado no tamanho da plataforma' : 'direção visual definida');
    }
    add('visual', 'Qualidade visual', 8, s, why.join('; ') || 'sem imagem real nem direção visual');
  }
  // 2. Legibilidade
  {
    let s = 100;
    const why: string[] = [];
    if (input.colors) {
      const r = contrast(input.colors.fg, input.colors.bg);
      if (r < 4.5) {
        s -= 50;
        why.push(`contraste ${r}:1 abaixo de 4,5:1`);
      } else why.push(`contraste ${r}:1`);
    }
    const head = input.headline ?? '';
    const limit = input.size && input.size.height > input.size.width ? 55 : 70;
    if (head.length > limit) {
      s -= 30;
      why.push(`título com ${head.length} caracteres (limite ${limit})`);
    }
    const longLine = (input.onScreen ?? []).find((l) => words(l).length > 12);
    if (longLine) {
      s -= 20;
      why.push('texto na tela com mais de 12 palavras numa linha');
    }
    add('legibilidade', 'Legibilidade', 10, s, why.join('; ') || 'texto curto');
  }
  // 3. Clareza da oferta
  {
    let s = 0;
    const why: string[] = [];
    const t = all.toLowerCase();
    if (t.includes(brief.name.toLowerCase()) || input.usesRealScreen) {
      s += 40;
      why.push('produto identificado');
    }
    const benefitHit = brief.benefits.find((b) => words(b.title).some((w) => w.length > 4 && t.includes(w)));
    if (benefitHit) {
      s += 35;
      why.push(`benefício verificável: ${benefitHit.title}`);
    }
    if (input.cta) {
      s += 25;
      why.push('tem chamada para ação');
    }
    add('oferta', 'Clareza da oferta', 10, s, why.join('; ') || 'não diz o que é nem o que fazer');
  }
  // 4. Gancho
  {
    const h = input.hook ?? input.headline ?? '';
    let s = 0;
    const why: string[] = [];
    if (h) {
      s = 50;
      const n = words(h).length;
      if (n <= 12) {
        s += 20;
        why.push(`${n} palavras`);
      } else why.push(`${n} palavras (longo)`);
      const type = classifyHook(h);
      if (type !== 'afirmacao') {
        s += 15;
        why.push(`tipo ${type}`);
      }
      const concrete = [...brief.pains.map((p) => p.value), ...brief.benefits.map((b) => b.title)].some((x) =>
        words(x).some((w) => w.length > 5 && words(h).includes(w)),
      );
      if (concrete || /\d/.test(h)) {
        s += 15;
        why.push('concreto (número ou dor/benefício do produto)');
      }
    }
    add('gancho', 'Qualidade do gancho', 10, s, why.join('; ') || 'sem gancho');
  }
  // 5. Público
  {
    const aud = [...brief.audience.for, brief.icp?.value ?? ''].join(' ');
    const key = new Set(words(aud).filter((w) => w.length > 5));
    const hits = words(all).filter((w) => key.has(w));
    const s = Math.min(100, 40 + new Set(hits).size * 20);
    add(
      'publico',
      'Adequação ao público',
      8,
      s,
      hits.length
        ? `termos do público: ${[...new Set(hits)].slice(0, 4).join(', ')}`
        : 'não fala a língua do público registrado',
    );
  }
  // 6. Coerência com o produto
  {
    let s = 100;
    const why: string[] = [];
    const t = all.toLowerCase();
    for (const nf of ['estoque', 'nota fiscal', 'sincroniza', 'traz cliente', 'vende por você']) {
      const i = t.indexOf(nf);
      if (i >= 0 && !/\bn[ãa]o\b[^.]{0,45}$/.test(t.slice(Math.max(0, i - 60), i))) {
        s -= 50;
        why.push(`promete "${nf}", que o produto não faz`);
      }
    }
    add(
      'coerencia',
      'Coerência anúncio e produto',
      10,
      s,
      why.join('; ') || 'nada além do que o produto faz',
    );
  }
  // 7. Retenção
  {
    let s = 60;
    const why: string[] = [];
    if (isVideo) {
      if (input.firstSceneSec !== undefined && input.firstSceneSec <= 3) {
        s += 20;
        why.push('gancho nos 3 primeiros segundos');
      } else why.push('primeira cena longa ou sem gancho marcado');
      const d = input.durationSec ?? 0;
      if (d >= 6 && d <= 45) {
        s += 20;
        why.push(`${d}s, dentro da faixa de vídeo curto`);
      } else why.push(`${d}s fora da faixa de 6 a 45 s`);
    } else if (input.hook || input.headline) {
      s += 30;
      why.push('gancho no topo do criativo');
    }
    add('retencao', 'Potencial de retenção (heurístico)', 8, s, why.join('; ') || 'sem sinal');
  }
  // 8. Originalidade
  {
    let max = 0;
    // Compara o todo e cada parte: um gancho copiado não se dilui no resto do texto.
    const parts = [all, input.hook, input.headline, input.body, ...(input.onScreen ?? [])].filter(
      (p): p is string => Boolean(p && p.trim().split(/\s+/).length >= 4),
    );
    for (const ct of input.competitorTexts ?? [])
      for (const p of parts) max = Math.max(max, similarity(p, ct));
    const s = max >= 0.6 ? 0 : max >= 0.3 ? 50 : 100;
    if (max >= 0.6)
      violations.push({
        rule: 'copia-de-concorrente',
        severity: 'bloqueia',
        excerpt: `semelhança ${max.toFixed(2)}`,
        hint: 'Texto quase igual ao de um concorrente registrado.',
      });
    add(
      'originalidade',
      'Originalidade',
      8,
      s,
      (input.competitorTexts?.length ?? 0)
        ? `semelhança máxima com concorrentes registrados: ${max.toFixed(2)}`
        : 'sem texto de concorrente registrado para comparar',
    );
  }
  // 9. CTA
  {
    const cta = input.cta ?? '';
    let s = 0;
    const why: string[] = [];
    if (cta) {
      s = 40;
      if (CTA_VERBS.test(cta.trim())) {
        s += 40;
        why.push('verbo de ação');
      }
      if (cta.length <= 28) {
        s += 20;
        why.push('curto');
      }
    }
    add('cta', 'Qualidade do CTA', 8, s, why.join('; ') || 'sem CTA');
  }
  // 10. Conformidade
  add(
    'conformidade',
    'Conformidade com políticas',
    10,
    blockers.length ? 0 : violations.length ? 70 : 100,
    blockers.length
      ? blockers.map((v) => `${v.rule}: ${v.excerpt}`).join('; ')
      : violations.length
        ? 'só avisos de atenção'
        : 'nenhuma regra violada',
  );
  // 11. Formato
  {
    let s = 70;
    let why = 'sem arquivo renderizado';
    if (input.size) {
      const r = input.size.width / input.size.height;
      const ok = RATIOS[input.platform].some((x) => Math.abs(x - r) < 0.02);
      s = ok ? 100 : 30;
      why = `${input.size.width}x${input.size.height} ${ok ? 'aceito' : 'fora das proporções'} em ${input.platform}`;
    } else if (isVideo && input.durationSec) {
      s = 90;
      why = 'roteiro com duração e cenas';
    }
    add('formato', 'Adequação ao formato', 5, s, why);
  }
  // 12. Marca
  {
    const palette = new Set(Object.values(brief.brand.colors));
    let s = 60;
    const why: string[] = [];
    if (
      input.colors &&
      palette.has(input.colors.bg.toLowerCase()) &&
      palette.has(input.colors.fg.toLowerCase())
    ) {
      s += 30;
      why.push('cores da paleta da marca');
    }
    if (all.toLowerCase().includes(brief.brand.name.toLowerCase())) {
      s += 10;
      why.push('nome da marca');
    }
    add('marca', 'Consistência com a identidade', 5, s, why.join('; ') || 'sem sinal da identidade');
  }

  const total = Math.round(c.reduce((a, x) => a + (x.weight * x.score) / 100, 0));
  const blockAll = blocking(violations);
  const verdict: CreativeScore['verdict'] = blockAll.length
    ? blockAll.every((v) => FIXABLE.has(v.rule))
      ? 'corrigir'
      : 'reprovado'
    : total < opts.minScore
      ? 'corrigir'
      : 'aprovado';
  return {
    total,
    criteria: c,
    violations: violations.map((v) => `${v.severity}: ${v.rule} (${v.excerpt}) ${v.hint}`),
    verdict,
    note: 'Avaliação heurística de qualidade e conformidade. Não prevê vendas, CTR nem lucro.',
  };
}
