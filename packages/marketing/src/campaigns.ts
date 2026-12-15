import crypto from 'node:crypto';
import { withUtm } from '../../finance/src/metrics.ts';
import { BlockedAdsWriter, blockFinancial } from '../../integrations/src/settings.ts';
import { ValidationError } from '../../shared/src/index.ts';
import type { Platform, ProductBrief, Targeting } from './types.ts';
import type { AbTest } from './variations.ts';

/**
 * Campanhas sempre em RASCUNHO. Estrutura (campanha, conjuntos, anúncios), objetivo,
 * posicionamentos, segmentação, UTMs, eventos de conversão, remarketing e orçamento PLANEJADO.
 * Publicar, ativar e mudar orçamento são bloqueados no código (Etapa 09) e dependem dos
 * controles da Etapa 11.
 */

export type CampaignStatus = 'rascunho' | 'aguardando_aprovacao';

export interface CampaignDraft {
  id: string;
  name: string;
  product: string;
  platform: Platform;
  objective: { internal: string; platformLabel: string };
  status: CampaignStatus;
  budget: {
    plannedDailyCents: number;
    plannedTotalCents: number;
    days: number;
    status: 'proposta_nao_aprovada';
    basis: string;
  };
  adsets: {
    name: string;
    targeting: Targeting;
    placements: string[];
    optimizationEvent: string;
    ads: { name: string; creativeId: string; copyId: string | null; url: string }[];
  }[];
  tracking: {
    events: { name: string; via: string; status: string }[];
    utm: string;
    notes: string;
  };
  tests: string[];
  remarketing: string[];
  hypotheses: string[];
  blockers: string[];
  createdAt: string;
}

const OBJECTIVES: Record<Platform, Record<'vendas' | 'trafego' | 'reconhecimento', string>> = {
  meta: {
    vendas: 'Vendas (OUTCOME_SALES)',
    trafego: 'Tráfego (OUTCOME_TRAFFIC)',
    reconhecimento: 'Reconhecimento (OUTCOME_AWARENESS)',
  },
  tiktok: { vendas: 'Vendas (Website conversions)', trafego: 'Tráfego', reconhecimento: 'Alcance' },
  google: {
    vendas: 'Vendas (Pesquisa)',
    trafego: 'Tráfego do site (Pesquisa)',
    reconhecimento: 'Reconhecimento (Display)',
  },
  youtube: { vendas: 'Vendas (Vídeo)', trafego: 'Tráfego (Vídeo)', reconhecimento: 'Reconhecimento (Vídeo)' },
};

const EVENT: Record<Platform, string> = {
  meta: 'Purchase (API de Conversões)',
  tiktok: 'CompletePayment (Events API, futura)',
  google: 'purchase (GA4 importado no Google Ads)',
  youtube: 'purchase (GA4 importado no Google Ads)',
};

export interface CampaignInput {
  brief: ProductBrief;
  platform: Platform;
  objective: 'vendas' | 'trafego' | 'reconhecimento';
  baseUrl: string;
  campaignSlug: string;
  adsets: {
    targeting: Targeting;
    ads: { creativeId: string; copyId: string | null; content: string }[];
  }[];
  /** CAC máximo de equilíbrio (finance max-cac). Base do orçamento de teste proposto. */
  maxCacCents: number;
  /** Status das conversões (Etapa 09): integração e se está conectada. */
  conversionStatus: { ga4: string; metaPixel: string };
  tests?: AbTest[];
  remarketing?: string[];
  hypotheses?: string[];
  testDays?: number;
  now?: Date;
}

export function buildCampaignDraft(i: CampaignInput): CampaignDraft {
  if (!i.adsets.length) throw new ValidationError('campanha: pelo menos 1 conjunto');
  if (i.maxCacCents <= 0)
    throw new ValidationError('campanha: CAC máximo precisa ser > 0 (sem margem, sem mídia paga)');
  const days = i.testDays ?? 7;
  const totalAds = i.adsets.reduce((a, s) => a + s.ads.length, 0);
  // Teste mínimo: cada anúncio pode gastar até 3 CACs máximos antes da regra de corte.
  const total = totalAds * 3 * i.maxCacCents;
  if (
    !Number.isSafeInteger(days) ||
    days < 1 ||
    !Number.isSafeInteger(i.maxCacCents) ||
    !Number.isSafeInteger(total) ||
    !totalAds
  )
    throw new ValidationError('Orçamento ou prazo inválido');
  const daily = Math.floor(total / days);
  const name = `${i.brief.slug}_${i.platform}_${i.objective}_${i.campaignSlug}`.toLowerCase();
  const landing = new URL(i.brief.landingPath, i.baseUrl).toString();
  const adsets = i.adsets.map((s, si) => ({
    name: `${name}_cj${si + 1}_${s.targeting.id}`,
    targeting: s.targeting,
    placements: s.targeting.placements,
    optimizationEvent: i.objective === 'vendas' ? EVENT[i.platform] : 'Clique no link',
    ads: s.ads.map((a, ai) => ({
      name: `${name}_cj${si + 1}_ad${ai + 1}`,
      creativeId: a.creativeId,
      copyId: a.copyId,
      url: withUtm(landing, {
        source: i.platform,
        medium: 'paid',
        campaign: name,
        content: a.content,
        term: s.targeting.id,
      }),
    })),
  }));
  const blockers = [...i.brief.publishBlockers];
  if (i.conversionStatus.metaPixel !== 'Conectado' && i.platform === 'meta')
    blockers.push(`Meta Pixel/API de Conversões: ${i.conversionStatus.metaPixel}.`);
  if (i.conversionStatus.ga4 !== 'Conectado' && (i.platform === 'google' || i.platform === 'youtube'))
    blockers.push(`GA4: ${i.conversionStatus.ga4}.`);
  blockers.push('Política financeira (configs/finance-policy.json) não aprovada: orçamento é só proposta.');
  blockers.push('Publicação bloqueada no código até a Etapa 11 (BlockedAdsWriter).');
  return {
    id: `cmp_${crypto.createHash('sha256').update(name).digest('hex').slice(0, 10)}`,
    name,
    product: i.brief.slug,
    platform: i.platform,
    objective: { internal: i.objective, platformLabel: OBJECTIVES[i.platform][i.objective] },
    status: 'rascunho',
    budget: {
      plannedDailyCents: daily,
      plannedTotalCents: total,
      days,
      status: 'proposta_nao_aprovada',
      basis: `${totalAds} anúncio(s) × 3 CACs máximos (${i.maxCacCents} centavos) em ${days} dias: o suficiente para a regra de corte decidir, não para escalar.`,
    },
    adsets,
    tracking: {
      events: [
        {
          name: 'PageView/visita',
          via: 'tracking próprio sem cookie (Etapa 08)',
          status: 'ativo no ambiente de teste',
        },
        {
          name: 'InitiateCheckout',
          via: 'clique no checkout (Etapa 08)',
          status: 'ativo no ambiente de teste',
        },
        {
          name: EVENT[i.platform],
          via: 'fila de conversões do servidor (Etapa 09)',
          status: i.platform === 'meta' ? i.conversionStatus.metaPixel : i.conversionStatus.ga4,
        },
      ],
      utm: 'utm_source=<plataforma>&utm_medium=paid&utm_campaign=<campanha>&utm_content=<criativo>&utm_term=<publico>',
      notes: 'As UTMs chegam ao pedido pelo tracking da Etapa 08 (origem da venda).',
    },
    tests: (i.tests ?? []).map((t) => t.id),
    remarketing: i.remarketing ?? [],
    hypotheses: i.hypotheses ?? [],
    blockers,
    createdAt: (i.now ?? new Date()).toISOString(),
  };
}

/** Tentativa de publicar: sempre recusada nesta etapa (prova de que nada sai do rascunho). */
export async function publishCampaign(c: CampaignDraft): Promise<never> {
  await new BlockedAdsWriter(c.platform).applyApprovedBudget();
  return blockFinancial('ads.activate_campaign', c.platform);
}

export function submitForApproval(c: CampaignDraft): CampaignDraft {
  return { ...c, status: 'aguardando_aprovacao' };
}
