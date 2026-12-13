import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import { maskMailSecrets } from '../src/admin.ts';
import { RateLimiter } from '../src/auth.ts';
import { offerEconomics } from '../src/catalog.ts';
import { queueEmail, renderEmail, setConsent, TEMPLATES } from '../src/emails.ts';
import { FUNNELS, missingForFunnel, recommendFunnel } from '../src/funnels.ts';
import { esc, html } from '../src/html.ts';
import { miniMarkdown } from '../src/member.ts';
import { parseSalesPage, publishBlockers, renderSalesPage } from '../src/pages.ts';
import { classify, scrub, suggestFromKb } from '../src/support.ts';
import { checkoutRedirect, metaPurchaseEvent } from '../src/tracking.ts';
import { testCatalog, testContext } from './helpers.ts';

const content = {
  title: 'Título',
  description: 'Descrição.',
  headline: 'Headline <b>forte</b>',
  subheadline: 'Sub',
  cta: 'Comprar',
  screens: [{ src: 'demo/a.png', alt: 'Tela', caption: 'Exemplo' }],
  faq: [{ q: 'P?', a: 'R.' }],
  theme: { tokens: 'design/tokens.css', logo: null, css: null },
};

describe('páginas de vendas', () => {
  const cat = testCatalog();
  const [appA, kitB] = cat.products as [(typeof cat.products)[number], (typeof cat.products)[number]];
  const [brandA, brandB] = cat.brands as [(typeof cat.brands)[number], (typeof cat.brands)[number]];
  it('escapa conteúdo, aplica layout do funil e marca o ambiente de teste', () => {
    const out = renderSalesPage({
      product: appA,
      brand: brandA,
      content: parseSalesPage(content),
      environment: 'teste',
      baseUrl: null,
    });
    assert.match(out, /Headline &lt;b&gt;forte&lt;\/b&gt;/);
    assert.match(out, /layout-demo-first/);
    assert.match(out, /Ambiente de teste/);
    assert.match(out, /noindex/);
    assert.match(out, /PENDENTE: razão social/);
    assert.doesNotMatch(out, /application\/ld\+json/);
  });
  it('produtos diferentes têm identidade e layout diferentes', () => {
    const a = renderSalesPage({
      product: appA,
      brand: brandA,
      content: parseSalesPage(content),
      environment: 'teste',
      baseUrl: null,
    });
    const b = renderSalesPage({
      product: kitB,
      brand: brandB,
      content: parseSalesPage({ ...content, screens: [], theme: { tokens: 'design/outro.css' } }),
      environment: 'teste',
      baseUrl: null,
    });
    assert.match(b, /layout-compact/);
    assert.match(b, /Marca B/);
    assert.notEqual(a.match(/tokens\.css|outro\.css/)?.[0], b.match(/tokens\.css|outro\.css/)?.[0]);
  });
  it('recusa depoimento, número de clientes, escassez falsa e caminho fora das pastas', () => {
    assert.throws(
      () => parseSalesPage({ ...content, faq: [{ q: 'Depoimentos', a: 'Maria adorou' }] }),
      /proibido/,
    );
    assert.throws(() => parseSalesPage({ ...content, subheadline: 'Mais de 3000 clientes' }), /proibido/);
    assert.throws(() => parseSalesPage({ ...content, subheadline: 'Últimas vagas!' }), /proibido/);
    assert.throws(
      () => parseSalesPage({ ...content, screens: [{ src: '../segredo.png', alt: 'x', caption: 'y' }] }),
      /pastas permitidas/,
    );
  });
  it('funil com conteúdo exigido ausente não renderiza', () => {
    assert.throws(
      () =>
        renderSalesPage({
          product: appA,
          brand: brandA,
          content: parseSalesPage({ ...content, screens: [] }),
          environment: 'teste',
          baseUrl: null,
        }),
      /demo_media/,
    );
  });
  it('bloqueios de publicação apontam o que falta', () => {
    const b = publishBlockers(appA, brandA, parseSalesPage(content));
    assert.ok(b.includes('produto em ambiente de teste'));
    assert.ok(b.includes('fornecedor sem razão social ou documento'));
  });
});

describe('funis e ofertas', () => {
  it('biblioteca cobre os 11 modelos pedidos, com critérios', () => {
    assert.equal(FUNNELS.length, 11);
    for (const f of FUNNELS) assert.ok(f.whenToUse.length > 10 && f.whenNotToUse.length > 10, f.id);
  });
  it('recomenda o funil mais simples que serve', () => {
    assert.equal(
      recommendFunnel({
        priceCents: 4900,
        monetization: 'one_time',
        hasDemoMedia: false,
        hasVideo: false,
        hasFreeVersion: false,
        bundleItems: 0,
      }).id,
      'direct',
    );
    assert.equal(
      recommendFunnel({
        priceCents: 4900,
        monetization: 'one_time',
        hasDemoMedia: true,
        hasVideo: true,
        hasFreeVersion: false,
        bundleItems: 0,
      }).id,
      'demo-landing',
    );
    assert.equal(
      recommendFunnel({
        priceCents: 29_700,
        monetization: 'one_time',
        hasDemoMedia: true,
        hasVideo: true,
        hasFreeVersion: false,
        bundleItems: 0,
      }).id,
      'vsl-landing',
    );
    assert.deepEqual(missingForFunnel('vsl-landing', {}), ['video']);
  });
  it('economia da oferta usa a taxa da plataforma', () => {
    const o = testCatalog().products[0]?.offers[0];
    assert.ok(o);
    assert.deepEqual(offerEconomics(o), {
      priceCents: 4900,
      feeCents: 734,
      contributionCents: 4166,
      marginBps: 8502,
    });
  });
});

describe('e-mails', () => {
  it('todos os modelos renderizam com rodapé do fornecedor', () => {
    const brand = testCatalog().brands[0] as (typeof testCatalog extends () => infer C
      ? C
      : never)['brands'][number];
    for (const t of TEMPLATES) {
      const m = renderEmail(t, { productName: 'App A', brand });
      assert.ok(m.subject.length > 3, t);
      assert.match(m.body, /Fornecedor: \[PENDENTE: razão social\]/, t);
    }
    assert.match(renderEmail('cart_recovery', { productName: 'X', brand }).body, /descadastro/);
  });
  it('marketing sem consentimento fica bloqueado; com consentimento, preparado; nunca duplica', () => {
    const ctx = testContext();
    const [product] = ctx.catalog.products;
    const [brand] = ctx.catalog.brands;
    assert.ok(product && brand);
    const ref = ctx.db.customerRef('m@teste.local');
    const q = (key: string) =>
      queueEmail(ctx.db, {
        template: 'complementary_offer',
        customerId: null,
        customerRef: ref,
        product,
        brand,
        vars: {},
        dedupeKey: key,
        environment: 'teste',
        siteUrl,
      });
    let siteUrl: string | undefined = 'http://127.0.0.1:4180';
    assert.deepEqual({ ...q('k1'), id: undefined }, { id: undefined, status: 'blocked_no_consent' });
    setConsent(ctx.db, ref, 'marketing', true, 'formulário de teste');
    assert.equal((q('k2') as { status: string }).status, 'prepared');
    assert.deepEqual(q('k2'), { duplicate: true });
    const body =
      ctx.db.get<{ body: string }>("SELECT body FROM email_outbox WHERE dedupe_key = 'k2'")?.body ?? '';
    assert.match(body, /http:\/\/127\.0\.0\.1:4180\/descadastro\?r=[a-f0-9]{64}&t=[a-f0-9]{40}/);
    siteUrl = undefined;
    assert.equal(
      (q('k3') as { status: string }).status,
      'blocked_no_unsubscribe',
      'marketing sem link de descadastro não sai',
    );
  });
});

describe('atendimento e tracking', () => {
  it('classifica e escala reembolso e cobrança', () => {
    assert.deepEqual(classify('Quero reembolso da compra', true), { category: 'refund', escalate: true });
    assert.deepEqual(classify('O app travou ao abrir', true), { category: 'bug', escalate: false });
    assert.deepEqual(classify('Vou no Procon se não resolver', true).escalate, true);
  });
  it('remove número de cartão e CPF da mensagem', () => {
    assert.equal(
      scrub('cartão 4111 1111 1111 1111 cpf 123.456.789-09'),
      'cartão [número removido] cpf [documento removido]',
    );
  });
  it('remove e-mail e telefone antes de o ticket chegar aos agentes (S12)', () => {
    assert.equal(
      scrub('me chama em ana.souza+x@gmail.com ou (11) 98765-4321'),
      'me chama em [e-mail removido] ou [telefone removido]',
    );
  });
  it('fora do teste, o painel esconde link de entrada e código de ativação (S02)', () => {
    const body =
      'Entre: http://x/conta/link?t=abcDEF123_-xyz\nSeu código de ativação (guarde e não compartilhe):\nLIC.abc.def\nfim';
    const m = maskMailSecrets(body);
    assert.doesNotMatch(m, /abcDEF123|LIC\.abc/);
    assert.match(m, /t=\[oculto\]/);
    assert.match(m, /fim$/);
  });
  it('limitador nunca zera tudo ao encher (S06)', () => {
    const old = RateLimiter.MAX_KEYS;
    RateLimiter.MAX_KEYS = 3;
    try {
      const rl = new RateLimiter(1, 60_000);
      assert.equal(rl.allow('atacado', 1000), true);
      assert.equal(rl.allow('atacado', 1001), false);
      for (let i = 0; i < 5; i++) rl.allow(`k${i}`, 1002 + i);
      // Ao encher, saem as chaves mais antigas, uma a uma; as recentes continuam limitadas.
      // (Com o clear() antigo, k2 seria apagada junto com todas e passaria de novo.)
      for (const k of ['k2', 'k3', 'k4']) assert.equal(rl.allow(k, 1010), false, `${k} continua limitada`);
    } finally {
      RateLimiter.MAX_KEYS = old;
    }
  });
  it('sugere resposta da base pelo assunto', () => {
    const kb = [
      { q: 'Esqueci a senha do backup.', a: 'Não há como abrir o arquivo sem a senha.' },
      { q: 'Preciso de internet?', a: 'Só no primeiro acesso.' },
    ];
    assert.equal(suggestFromKb(kb, 'esqueci a senha do meu backup')?.q, 'Esqueci a senha do backup.');
  });
  it('checkout real leva oferta e origem; evento da Meta só com hash e sem e-mail sem consentimento', () => {
    const p = {
      ...(testCatalog().products[0] as (typeof testCatalog extends () => infer C
        ? C
        : never)['products'][number]),
    };
    p.checkout = { ...p.checkout, liveUrl: 'https://pay.hotmart.com/X00000000X' };
    const offer = { ...(p.offers[0] as (typeof p.offers)[number]), providerOfferCode: 'abc123' };
    const url = checkoutRedirect(p, offer, new URLSearchParams({ utm_source: 'IG', utm_campaign: 'dez' }));
    assert.equal(url, 'https://pay.hotmart.com/X00000000X?off=abc123&src=ig&sck=dez');
    const ev = metaPurchaseEvent({
      orderKey: 'hotmart:T1',
      occurredAt: '2026-12-10T00:00:00Z',
      valueCents: 4900,
      currency: 'BRL',
      productId: 'app-a',
      pageUrl: 'https://x/p/app-a/',
      emailIfConsented: null,
    });
    assert.deepEqual(ev.user_data, {});
    const withEmail = metaPurchaseEvent({
      orderKey: 'hotmart:T1',
      occurredAt: '2026-12-10T00:00:00Z',
      valueCents: 4900,
      currency: 'BRL',
      productId: 'app-a',
      pageUrl: 'https://x',
      emailIfConsented: 'A@B.com ',
    });
    assert.deepEqual(withEmail.user_data, {
      em: [crypto.createHash('sha256').update('a@b.com').digest('hex')],
    });
    assert.equal(ev.event_id, withEmail.event_id);
  });
  it('html escapa e o markdown mínimo não deixa passar HTML', () => {
    assert.equal(html`<p>${'<x>'}</p>`.html, '<p>&lt;x&gt;</p>');
    assert.equal(esc(`"'`), '&quot;&#39;');
    assert.equal(
      miniMarkdown('# T\n**a** <script>\n- item'),
      '<h2>T</h2>\n<p><strong>a</strong> &lt;script&gt;</p>\n<ul>\n<li>item</li>\n</ul>',
    );
  });
});
