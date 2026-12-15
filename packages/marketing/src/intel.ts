import fs from 'node:fs';
import path from 'node:path';
import { ValidationError } from '../../shared/src/index.ts';
import type { Platform, ProductBrief, Source } from './types.ts';

/**
 * Inteligência publicitária. Fontes automáticas só onde há API pública ou permissão
 * (me research appstore/hn). Bibliotecas de anúncios (Meta Ad Library, TikTok Creative Center,
 * Google Ads Transparency) e Google Trends são consultadas de forma ASSISTIDA: o sistema gera
 * as buscas, a pessoa ou o agente lê a página pública e registra a observação com data.
 * Não há raspagem automática dessas páginas (termos de uso) nem contorno de login ou captcha.
 * Métrica de concorrente nunca é inventada: longevidade de anúncio é sinal de interesse,
 * não prova de lucro.
 */

export interface Competitor {
  name: string;
  url: string;
  kind: 'direto' | 'indireto' | 'substituto_gratis';
  priceCents: number | null;
  currency: string;
  period: string;
  positioning: string;
  weaknesses: string;
  capturedAt: string;
}

export interface AdObservation {
  id: string;
  platform: Platform;
  advertiser: string;
  advertiserKind: 'ferramenta' | 'curso' | 'planilha' | 'outro';
  format: 'imagem' | 'video' | 'carrossel' | 'desconhecido';
  /** Paráfrase do gancho (não cópia do criativo). */
  hookSummary: string;
  angle: string;
  cta: string;
  pains: string[];
  /** Data em que o anúncio começou a rodar, como a biblioteca mostra. */
  activeSince: string | null;
  source: Source;
  notes: string;
}

export interface Trend {
  term: string;
  signal: string;
  source: Source;
}

export interface IntelFile {
  product: string;
  updatedAt: string;
  method: string;
  competitors: Competitor[];
  observations: AdObservation[];
  trends: Trend[];
  demandSignals: { signal: string; kind: string; source: Source }[];
  searches: { platform: string; url: string; query: string; country: string }[];
}

export function loadIntel(rootDir: string, slug: string): IntelFile | null {
  const f = path.join(rootDir, 'products', slug, 'marketing', 'intel.json');
  if (!fs.existsSync(f)) return null;
  const j = JSON.parse(fs.readFileSync(f, 'utf8')) as IntelFile;
  for (const o of j.observations)
    if (!o.source?.ref || !o.source.capturedAt)
      throw new ValidationError(`intel ${slug}: observação ${o.id} sem fonte e data`);
  for (const c of j.competitors)
    if (!c.url || !c.capturedAt)
      throw new ValidationError(`intel ${slug}: concorrente ${c.name} sem fonte e data`);
  return j;
}

/** Buscas públicas para pesquisa assistida (a pessoa ou o agente abre e registra). */
export function researchLinks(keywords: string[], country = 'BR') {
  const out: IntelFile['searches'] = [];
  for (const q of keywords) {
    const e = encodeURIComponent(q);
    out.push({
      platform: 'Meta Ad Library',
      query: q,
      country,
      url: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${country}&q=${e}&search_type=keyword_unordered`,
    });
    out.push({
      platform: 'Google Ads Transparency Center',
      query: q,
      country,
      url: `https://adstransparency.google.com/?region=${country}&query=${e}`,
    });
    out.push({
      platform: 'Google Trends',
      query: q,
      country,
      url: `https://trends.google.com/trends/explore?geo=${country}&q=${e}`,
    });
  }
  out.push({
    platform: 'TikTok Creative Center (Top Ads)',
    query: '(filtros na página)',
    country,
    url: `https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/pt?region=${country}`,
  });
  return out;
}

export type HookType =
  'pergunta' | 'numero' | 'dor' | 'demonstracao' | 'curiosidade' | 'oferta' | 'afirmacao';

/** Classificação heurística do gancho (para contar padrões, não para julgar qualidade). */
export function classifyHook(text: string): HookType {
  const t = text.toLowerCase();
  if (/\?\s*$|^(voce|você|sabia|quanto|por que|porque|qual|como)\b/.test(t)) return 'pergunta';
  if (/(veja|olha|assista|na tela|demonstra|passo a passo|em \d+ (segundos|passos))/.test(t))
    return 'demonstracao';
  if (/(desconto|grátis|gratis|r\$|oferta|bônus|bonus)/.test(t)) return 'oferta';
  if (/\d/.test(t)) return 'numero';
  if (/(erro|perde|prejuízo|prejuizo|cansad|difícil|dificil|problema|medo)/.test(t)) return 'dor';
  if (/(segredo|ninguém|ninguem|descobri|o que ninguém)/.test(t)) return 'curiosidade';
  return 'afirmacao';
}

export interface IntelAnalysis {
  competitors: number;
  observations: number;
  formats: Record<string, number>;
  hookTypes: Record<string, number>;
  advertiserKinds: Record<string, number>;
  angles: Record<string, number>;
  pains: { pain: string; count: number }[];
  longevity: { advertiser: string; activeSince: string; days: number }[];
  pricing: { model: string; minCents: number | null; maxCents: number | null; count: number }[];
  caveats: string[];
}

const inc = (m: Record<string, number>, k: string) => {
  m[k] = (m[k] ?? 0) + 1;
};

export function analyzeIntel(intel: IntelFile, now = new Date()): IntelAnalysis {
  const formats: Record<string, number> = {};
  const hookTypes: Record<string, number> = {};
  const kinds: Record<string, number> = {};
  const angles: Record<string, number> = {};
  const painCount = new Map<string, number>();
  const longevity: IntelAnalysis['longevity'] = [];
  for (const o of intel.observations) {
    inc(formats, o.format);
    if (o.hookSummary.trim()) inc(hookTypes, classifyHook(o.hookSummary));
    inc(kinds, o.advertiserKind);
    if (o.angle) inc(angles, o.angle);
    for (const p of o.pains) painCount.set(p, (painCount.get(p) ?? 0) + 1);
    if (o.activeSince) {
      const days = Math.floor((now.getTime() - Date.parse(o.activeSince)) / 86_400_000);
      if (Number.isFinite(days) && days >= 0)
        longevity.push({ advertiser: o.advertiser, activeSince: o.activeSince, days });
    }
  }
  longevity.sort((a, b) => b.days - a.days);
  const byModel = new Map<string, number[]>();
  for (const c of intel.competitors) {
    const model = /mens|mês|mes|assin/i.test(c.period)
      ? 'assinatura'
      : /gr[aá]tis/i.test(c.period) || c.priceCents === 0
        ? 'gratuito'
        : 'pagamento unico';
    const list = byModel.get(model) ?? [];
    if (c.priceCents !== null) list.push(c.priceCents);
    byModel.set(model, list);
  }
  return {
    competitors: intel.competitors.length,
    observations: intel.observations.length,
    formats,
    hookTypes,
    advertiserKinds: kinds,
    angles,
    pains: [...painCount].map(([pain, count]) => ({ pain, count })).sort((a, b) => b.count - a.count),
    longevity,
    pricing: [...byModel].map(([model, list]) => ({
      model,
      minCents: list.length ? Math.min(...list) : null,
      maxCents: list.length ? Math.max(...list) : null,
      count: intel.competitors.filter((c) => {
        const m = /mens|mês|mes|assin/i.test(c.period)
          ? 'assinatura'
          : /gr[aá]tis/i.test(c.period) || c.priceCents === 0
            ? 'gratuito'
            : 'pagamento unico';
        return m === model;
      }).length,
    })),
    caveats: [
      'Longevidade de anúncio é sinal de interesse do anunciante, não prova de venda nem de lucro.',
      'Contagens refletem só as observações registradas (amostra), não o mercado inteiro.',
      'Nenhuma métrica de concorrente (faturamento, conversão, gasto) é estimada aqui.',
    ],
  };
}

export interface Opportunity {
  title: string;
  why: string;
  evidence: string[];
  kind: 'fato' | 'hipotese';
}

/** Oportunidades de posicionamento derivadas dos dados registrados, cada uma com evidência. */
export function opportunities(brief: ProductBrief, intel: IntelFile, a = analyzeIntel(intel)): Opportunity[] {
  const out: Opportunity[] = [];
  const subs = a.pricing.find((p) => p.model === 'assinatura');
  if (brief.monetization === 'one_time' && subs && subs.count > 0)
    out.push({
      title: 'Pagamento único contra assinatura',
      why: `${subs.count} concorrente(s) registrados cobram mensalidade; o produto cobra uma vez.`,
      evidence: intel.competitors
        .filter((c) => /mens|mês|assin/i.test(c.period))
        .map((c) => `${c.name} (${c.url}, ${c.capturedAt})`),
      kind: 'fato',
    });
  const free = intel.competitors.filter((c) => c.kind === 'substituto_gratis');
  if (free.length)
    out.push({
      title: 'Responder ao substituto grátis de frente',
      why: 'Há alternativa grátis conhecida do público: a copy precisa dizer para quem ela basta e para quem não.',
      evidence: free.map((c) => `${c.name} (${c.url}, ${c.capturedAt})`),
      kind: 'fato',
    });
  const courses = a.advertiserKinds.curso ?? 0;
  if (courses > 0 && courses >= (a.advertiserKinds.ferramenta ?? 0))
    out.push({
      title: 'Demonstração de ferramenta num leilão cheio de cursos',
      why: 'Nas observações, cursos aparecem tanto ou mais que ferramentas; mostrar a tela do app diferencia o criativo.',
      evidence: intel.observations
        .filter((o) => o.advertiserKind === 'curso')
        .map((o) => `${o.source.ref} (${o.source.capturedAt})`),
      kind: 'hipotese',
    });
  if (brief.screens.length && !(a.formats.video ?? 0))
    out.push({
      title: 'Vídeo de tela real',
      why: 'Nenhuma observação registrada usa vídeo de demonstração; o produto tem telas reais gravadas.',
      evidence: brief.screens.map((s) => s.path),
      kind: 'hipotese',
    });
  return out;
}
