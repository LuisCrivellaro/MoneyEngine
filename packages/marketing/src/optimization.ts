import { adMetrics, readAdSet } from '../../finance/src/metrics.ts';
import type { MarketingConfig } from './config.ts';

/**
 * Motor de otimização FUTURA: lê métricas reais (quando houver campanha rodando) e produz
 * RECOMENDAÇÕES. Nunca executa: mudar orçamento, pausar ou escalar é decisão do Luis até a
 * Etapa 11 criar os controles. Sem amostra mínima, a resposta é "aguardar dados".
 */

export interface PerfRow {
  key: string;
  platform: string;
  product: string;
  audience: string;
  creative: string;
  impressions: number;
  reach: number;
  clicks: number;
  conversions: number;
  spendCents: number;
  revenueCents: number;
  /** Receita líquida por venda depois de taxa, imposto e reembolso (finance). */
  netPerSaleCents: number;
  creativeCostCents: number;
  /** CTR da primeira janela do mesmo anúncio (pontos-base), para medir fadiga. */
  baselineCtrBps?: number | null;
  /** Origem dos números (relatório da plataforma, data). Obrigatória. */
  source: string;
}

export interface PerfMetrics {
  cpmCents: number | null;
  cpcCents: number | null;
  ctrBps: number | null;
  cpaCents: number | null;
  cacCents: number | null;
  roas: number | null;
  conversionRateBps: number | null;
  frequency: number | null;
  revenueCents: number;
  marginBps: number | null;
  netProfitCents: number;
  costPerCreativeCents: number;
}

export function perfMetrics(r: PerfRow): PerfMetrics {
  if (!r.source) throw new Error('métrica sem origem não entra');
  const m = adMetrics({
    spendCents: r.spendCents,
    impressions: r.impressions,
    clicks: r.clicks,
    conversions: r.conversions,
    revenueCents: r.revenueCents,
  });
  const net = r.conversions * r.netPerSaleCents - r.spendCents - r.creativeCostCents;
  return {
    cpmCents: m.cpmCents,
    cpcCents: m.cpcCents,
    ctrBps: m.ctrBps,
    cpaCents: m.cpaCents,
    cacCents: m.cpaCents,
    roas: m.roas,
    conversionRateBps: m.conversionRateBps,
    frequency: r.reach > 0 ? Math.round((r.impressions / r.reach) * 100) / 100 : null,
    revenueCents: r.revenueCents,
    marginBps: r.revenueCents > 0 ? Math.round((net / r.revenueCents) * 10_000) : null,
    netProfitCents: net,
    costPerCreativeCents: r.creativeCostCents,
  };
}

export function aggregate(rows: PerfRow[], by: 'platform' | 'product' | 'audience' | 'creative'): PerfRow[] {
  const map = new Map<string, PerfRow>();
  for (const r of rows) {
    const k = r[by];
    const cur = map.get(k);
    if (!cur) {
      map.set(k, { ...r, key: k, baselineCtrBps: null });
      continue;
    }
    for (const f of [
      'impressions',
      'reach',
      'clicks',
      'conversions',
      'spendCents',
      'revenueCents',
      'creativeCostCents',
    ] as const)
      cur[f] += r[f];
    cur.source = cur.source === r.source ? cur.source : `${cur.source}; ${r.source}`;
  }
  return [...map.values()];
}

export type RecKind =
  | 'aguardar_dados'
  | 'desempenho_insuficiente'
  | 'fadiga_criativa'
  | 'gerar_variacao'
  | 'candidato_a_escala'
  | 'redistribuir_orcamento'
  | 'manter'
  | 'cortar';

export interface Recommendation {
  key: string;
  kind: RecKind;
  reason: string;
  /** Sempre falso nesta etapa: nada é executado automaticamente. */
  executes: false;
  needs: string;
}

export function recommend(rows: PerfRow[], cfg: MarketingConfig, maxCacCents: number): Recommendation[] {
  const o = cfg.optimization;
  const out: Recommendation[] = [];
  const rec = (key: string, kind: RecKind, reason: string, needs = 'decisão do Luis') =>
    out.push({ key, kind, reason, executes: false, needs });
  for (const r of rows) {
    const m = perfMetrics(r);
    if (r.impressions < o.minImpressions) {
      rec(r.key, 'aguardar_dados', `${r.impressions} impressões, mínimo ${o.minImpressions}.`, 'mais dados');
      continue;
    }
    if (m.frequency !== null && m.frequency >= o.fatigueFrequency && r.baselineCtrBps && m.ctrBps !== null) {
      const drop = ((r.baselineCtrBps - m.ctrBps) / r.baselineCtrBps) * 100;
      if (drop >= o.fatigueCtrDropPct) {
        rec(
          r.key,
          'fadiga_criativa',
          `Frequência ${m.frequency} e CTR caiu ${drop.toFixed(0)}% desde o início.`,
        );
        rec(
          r.key,
          'gerar_variacao',
          'Fadiga: testar novo gancho ou imagem mantendo a oferta (uma variável por teste).',
          'motor de criativos',
        );
        continue;
      }
    }
    if (m.ctrBps !== null && m.ctrBps < o.underperformCtrBps && r.clicks < o.minClicks) {
      rec(
        r.key,
        'desempenho_insuficiente',
        `CTR ${(m.ctrBps / 100).toFixed(2)}% abaixo de ${(o.underperformCtrBps / 100).toFixed(2)}%.`,
      );
      rec(
        r.key,
        'gerar_variacao',
        'Gancho ou imagem não seguram atenção: testar outro ângulo.',
        'motor de criativos',
      );
      continue;
    }
    const v = readAdSet(
      {
        spendCents: r.spendCents,
        impressions: r.impressions,
        clicks: r.clicks,
        conversions: r.conversions,
        revenueCents: r.revenueCents,
      },
      maxCacCents,
      o.minConversionsForVerdict,
    );
    if (v.verdict === 'cortar') rec(r.key, 'cortar', v.reason);
    else if (v.verdict === 'candidato_a_escala')
      rec(r.key, 'candidato_a_escala', `${v.reason} Escala só com os controles da Etapa 11.`);
    else if (v.verdict === 'manter') rec(r.key, 'manter', v.reason);
    else rec(r.key, 'aguardar_dados', v.reason, 'mais dados');
  }
  const scale = out.filter((x) => x.kind === 'candidato_a_escala').map((x) => x.key);
  const cut = out.filter((x) => x.kind === 'cortar').map((x) => x.key);
  if (scale.length && cut.length)
    rec(
      'portfolio',
      'redistribuir_orcamento',
      `Mover orçamento de ${cut.join(', ')} para ${scale.join(', ')}.`,
    );
  return out;
}
