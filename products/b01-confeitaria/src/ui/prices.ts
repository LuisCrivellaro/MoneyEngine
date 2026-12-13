import { download, h } from '../../../../packages/factory/src/browser/dom.ts';
import { channelPrices, daysBetween, recipeCost } from '../domain/calc.ts';
import type { Channel } from '../domain/model.ts';
import { type Ctx, header } from './app.ts';
import {
  dateBr,
  money,
  moneyInput,
  percent,
  percentInput,
  readInt,
  readMoney,
  readPercent,
} from './format.ts';
import {
  banner,
  button,
  checked,
  checkField,
  clearFormErrors,
  confirmDialog,
  emptyState,
  errMsg,
  field,
  formError,
  icon,
  openDialog,
  selectField,
  showFormError,
  val,
} from './kit.ts';

const IFOOD_NOTE =
  'iFood é marca de terceiros, citada só para identificar o canal. O Calda não é do iFood nem tem relação com ele.';

export function pricesScreen(ctx: Ctx): HTMLElement {
  if (ctx.path[0] === 'orcamento' || ctx.path[0] === 'cardapio') return pdfScreen(ctx, ctx.path[0]);
  const { recipes, ingredients, fixedCosts, settings, channels } = ctx.data;
  const priced = recipes.filter((r) => recipeCost(r, ingredients, fixedCosts, settings).ok);
  const help = h(
    'div',
    { class: 'card card--info' },
    h(
      'p',
      {},
      h('strong', {}, 'A taxa se divide, não se soma. '),
      'Somar a taxa ao custo deixa o preço curto.',
    ),
    h(
      'p',
      { class: 'calc-line num' },
      'Exemplo com valores de exemplo: custo R$ 10,00, taxa de 20% e margem de 20%. Somando os 40% ao custo: R$ 10,00 + 40% = R$ 14,00, e sobram só 8,6% (não 20%). Dividindo: R$ 10,00 ÷ (1 − 20% − 20%) = R$ 16,67, e sobram os 20%.',
    ),
  );
  if (!priced.length)
    return h(
      'section',
      {},
      header('Preços'),
      emptyState(
        'precos',
        'Escolha uma receita para ver o preço por canal.',
        recipes.length
          ? 'Termine a ficha técnica de uma receita (rendimento e ingredientes).'
          : 'Cadastre uma receita primeiro.',
        button(
          recipes.length ? 'Ver receitas' : 'Nova receita',
          () => ctx.go(recipes.length ? '#/receitas' : '#/receitas/nova'),
          'primary',
        ),
      ),
      help,
    );
  const chosenId = ctx.params.get('r');
  const recipe = priced.find((r) => r.id === chosenId) ?? (priced[0] as (typeof priced)[number]);
  const cost = recipeCost(recipe, ingredients, fixedCosts, settings);
  const cards = h('div', { class: 'cards', 'aria-live': 'polite' });

  const marginForm = h(
    'form',
    { class: 'form form--inline', novalidate: true },
    formError(),
    selectField({
      label: 'Receita',
      name: 'recipe',
      value: recipe.id,
      options: priced.map((r) => ({ value: r.id, label: r.name })),
    }),
    h(
      'div',
      { class: 'grid-2' },
      field({
        label: 'Margem desejada',
        name: 'margin',
        suffix: '%',
        inputmode: 'decimal',
        value: percentInput(settings.marginBps),
        help: 'O que sobra para você depois de custos e taxas, em % do preço.',
      }),
      field({
        label: 'Imposto sobre a venda',
        name: 'tax',
        suffix: '%',
        inputmode: 'decimal',
        value: percentInput(settings.taxBps),
        help: 'Simples: a alíquota do seu anexo. MEI: deixe 0 e lance o DAS em Custos.',
      }),
    ),
  );
  marginForm.querySelector('[name="recipe"]')?.addEventListener('change', (e) => {
    ctx.go(`#/precos?r=${encodeURIComponent((e.target as HTMLSelectElement).value)}`);
  });
  let saveTimer = 0;
  const readRates = () => ({
    marginBps: readPercent(val(marginForm, 'margin'), 'Margem desejada', 80),
    taxBps: readPercent(val(marginForm, 'tax'), 'Imposto sobre a venda', 50),
  });
  const drawCards = () => {
    let rates = { marginBps: settings.marginBps, taxBps: settings.taxBps };
    clearFormErrors(marginForm);
    try {
      rates = readRates();
    } catch (err) {
      showFormError(marginForm, errMsg(err));
      return;
    }
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      if (rates.marginBps !== settings.marginBps || rates.taxBps !== settings.taxBps) {
        settings.marginBps = rates.marginBps;
        settings.taxBps = rates.taxBps;
        void ctx.svc.saveSettings(rates);
      }
    }, 400);
    const active = channels.filter((c) => c.active);
    const prices = channelPrices(cost.perPortionCents, active, rates, ctx.today);
    cards.replaceChildren(
      ...prices.map((p) => {
        const ch = active.find((c) => c.id === p.channelId) as Channel;
        const pct = [
          ch.percentBps ? `${percent(ch.percentBps)} de taxa` : '',
          rates.taxBps ? `${percent(rates.taxBps)} de imposto` : '',
          `${percent(rates.marginBps)} de margem`,
        ]
          .filter(Boolean)
          .join(' − ');
        const base = money(cost.perPortionCents);
        const age = daysBetween(ch.checkedAt, ctx.today);
        const noFee = ch.percentBps === 0 && ch.fixedCents === 0;
        return h(
          'article',
          { class: 'price-tag' },
          h('h2', { class: 'price-tag__label' }, ch.name),
          p.ok
            ? [
                h('p', { class: 'price-tag__value num' }, money(p.priceCents)),
                h('p', { class: 'num' }, `Sobra por ${recipe.portionLabel}: ${money(p.profitCents)}`),
                h('p', { class: 'calc-line num' }, `${base} ÷ (1 − ${pct}) = ${money(p.priceCents)}`),
                p.orderFeeCents
                  ? h(
                      'p',
                      { class: 'calc-line num' },
                      `Mais ${money(p.orderFeeCents)} por pedido (taxa fixa de ${money(ch.fixedCents)} ÷ o mesmo divisor), uma vez só, não por ${recipe.portionLabel}.`,
                    )
                  : null,
              ]
            : h(
                'p',
                { class: 'field__error', role: 'alert' },
                icon('alerta', 16),
                ' Taxas, imposto e margem somam 100% ou mais. Não existe preço que cubra isso. Reduza a margem ou confira as taxas.',
              ),
          ch.confirmed && noFee
            ? h('p', { class: 'tag' }, 'Sem taxa neste canal.')
            : ch.confirmed
              ? h(
                  'p',
                  { class: 'tag' },
                  `Taxa conferida em ${dateBr(ch.checkedAt)}${ch.source ? ` · ${shortSource(ch.source)}` : ''}`,
                )
              : h(
                  'p',
                  { class: 'tag tag--warn' },
                  icon('alerta', 16),
                  noFee
                    ? ' Taxa não preenchida: este preço ainda não inclui a taxa deste canal. Edite e marque "Conferi esta taxa".'
                    : ` Taxa de exemplo${ch.source ? ` (${shortSource(ch.source)}, ${dateBr(ch.checkedAt)})` : ''}: troque pela do seu plano e marque "Conferi esta taxa".`,
                ),
          /iFood/i.test(`${ch.name} ${ch.note}`)
            ? h('p', { class: 'muted' }, 'Não afiliado ao iFood.')
            : null,
          ch.confirmed && !noFee && age > 90
            ? h(
                'p',
                { class: 'tag tag--warn' },
                icon('relogio', 16),
                ` Esta taxa foi conferida há ${Math.floor(age / 30)} meses. Confirme se continua valendo.`,
              )
            : null,
          button('Editar taxa', () => editChannel(ctx, ch), 'secondary', {
            'aria-label': `Editar taxa do canal ${ch.name}`,
          }),
        );
      }),
    );
  };
  marginForm.addEventListener('input', drawCards);
  marginForm.addEventListener('submit', (e) => e.preventDefault());
  drawCards();

  const inactive = channels.filter((c) => !c.active);
  return h(
    'section',
    {},
    header('Preços', null, 'Preço mínimo para cobrir custo, taxas e margem.'),
    marginForm,
    h(
      'p',
      { class: 'calc-line num' },
      `Custo de ${recipe.name}: ${money(cost.perPortionCents)} por ${recipe.portionLabel}.`,
    ),
    cards,
    h(
      'div',
      { class: 'actions' },
      button(
        'Gerar PDF de orçamento',
        () => ctx.go(`#/precos/orcamento?r=${encodeURIComponent(recipe.id)}`),
        'primary',
      ),
      button('Gerar PDF de cardápio', () => ctx.go('#/precos/cardapio'), 'secondary'),
    ),
    help,
    h('h2', { class: 'section-title' }, 'Canais desligados'),
    inactive.length
      ? h(
          'ul',
          { class: 'list' },
          inactive.map((c) =>
            h(
              'li',
              {},
              h(
                'button',
                {
                  type: 'button',
                  class: 'row',
                  onclick: () => editChannel(ctx, c),
                },
                h(
                  'span',
                  { class: 'row__main' },
                  h('span', { class: 'row__title' }, c.name),
                  h('span', { class: 'sr-only' }, ', '),
                  h('span', { class: 'row__sub' }, c.note || 'Desligado'),
                ),
                h('span', { class: 'sr-only' }, ', '),
                h(
                  'span',
                  { class: 'row__value num' },
                  `${percent(c.percentBps)}${c.fixedCents ? ` + ${money(c.fixedCents)}` : ''}`,
                ),
                h('span', { class: 'sr-only' }, ', desligado, editar'),
              ),
            ),
          ),
        )
      : h('p', { class: 'muted' }, 'Todos os canais estão ligados.'),
    h(
      'div',
      { class: 'actions actions--minor' },
      button('Adicionar canal', () => editChannel(ctx), 'secondary'),
    ),
    h('p', { class: 'fineprint' }, IFOOD_NOTE),
    h(
      'p',
      { class: 'fineprint' },
      'O Calda calcula o preço mínimo que cobre custo, taxas e a sua hora. Não garante venda nem lucro.',
    ),
  );
}

function shortSource(s: string): string {
  if (!/^https?:\/\//.test(s)) return s;
  try {
    return new URL(s).hostname.replace(/^www\./, '');
  } catch {
    return s;
  }
}

function editChannel(ctx: Ctx, ch?: Channel): void {
  openDialog(ch ? `Taxa: ${ch.name}` : 'Novo canal', (close) => {
    const form = h(
      'form',
      { class: 'form', novalidate: true },
      formError(),
      field({ label: 'Nome do canal', name: 'name', value: ch?.name, maxlength: 80 }),
      field({
        label: 'Taxa',
        name: 'percent',
        suffix: '%',
        inputmode: 'decimal',
        value: ch ? percentInput(ch.percentBps) : '0',
        help: 'Some comissão e taxa de pagamento do canal (ex.: 12% + 3,2%).',
      }),
      field({
        label: 'Taxa fixa por pedido (opcional)',
        name: 'fixed',
        prefix: 'R$',
        inputmode: 'decimal',
        value: ch ? moneyInput(ch.fixedCents) : '0,00',
      }),
      field({
        label: 'Data da conferência',
        name: 'checkedAt',
        type: 'date',
        value: ch?.checkedAt ?? ctx.today,
      }),
      field({
        label: 'Fonte',
        name: 'source',
        value: ch?.source ?? 'Meu contrato',
        maxlength: 300,
        help: 'Ex.: Meu contrato, Maquininha, site do canal.',
      }),
      field({ label: 'Observação (opcional)', name: 'note', value: ch?.note, maxlength: 300 }),
      checkField({
        label: 'Canal ativo (aparece na tela Preços)',
        name: 'active',
        checked: ch?.active ?? true,
      }),
      checkField({
        label: 'Conferi esta taxa',
        name: 'confirmed',
        checked: ch?.confirmed ?? false,
        help: 'Marque depois de conferir no seu contrato ou extrato.',
      }),
    );
    const save = async (e?: Event) => {
      e?.preventDefault();
      clearFormErrors(form);
      try {
        const name = val(form, 'name').trim();
        if (!name) throw new Error('Nome do canal: obrigatório');
        await ctx.svc.saveChannel({
          ...ch,
          name,
          percentBps: readPercent(val(form, 'percent'), 'Taxa', 99),
          fixedCents: readMoney(val(form, 'fixed'), 'Taxa fixa por pedido (opcional)', true),
          checkedAt: val(form, 'checkedAt'),
          source: val(form, 'source'),
          note: val(form, 'note'),
          active: checked(form, 'active'),
          confirmed: checked(form, 'confirmed'),
        });
        close();
        ctx.toast('Taxa salva.');
        await ctx.refresh();
      } catch (err) {
        showFormError(form, errMsg(err));
      }
    };
    form.addEventListener('submit', save);
    return [
      /ifood/i.test(ch?.name ?? '') ? h('p', { class: 'fineprint' }, IFOOD_NOTE) : null,
      form,
      h(
        'div',
        { class: 'actions' },
        button('Salvar taxa', () => void save(), 'primary'),
        button('Cancelar', () => close(), 'secondary'),
      ),
      ch
        ? h(
            'div',
            { class: 'actions actions--minor' },
            button(
              'Excluir canal',
              async () => {
                const ok = await confirmDialog(
                  'Excluir canal?',
                  `Excluir "${ch.name}"? Isto não pode ser desfeito.`,
                  'Excluir canal',
                  'Manter',
                  true,
                );
                if (!ok) return;
                await ctx.svc.deleteChannel(ch.id);
                close();
                ctx.toast('Canal excluído.');
                await ctx.refresh();
              },
              'text',
            ),
          )
        : null,
    ];
  });
}

/** Orçamento (itens, quantidades, cliente, validade) ou cardápio (itens e canal). */
function pdfScreen(ctx: Ctx, kind: 'orcamento' | 'cardapio'): HTMLElement {
  const { recipes, ingredients, fixedCosts, settings, channels } = ctx.data;
  const priced = recipes.filter((r) => recipeCost(r, ingredients, fixedCosts, settings).ok);
  const active = channels.filter((c) => c.active);
  const pre = ctx.params.get('r');
  const title = kind === 'orcamento' ? 'Orçamento em PDF' : 'Cardápio em PDF';
  if (!priced.length || !active.length)
    return h(
      'section',
      {},
      header(title),
      emptyState(
        'precos',
        'Nada para colocar no PDF ainda.',
        'É preciso ao menos uma receita completa e um canal ligado.',
        button('Voltar a Preços', () => ctx.go('#/precos'), 'primary'),
      ),
    );
  const status = h('div', { role: 'status', 'aria-live': 'polite' });
  const form = h(
    'form',
    { class: 'form', novalidate: true },
    formError(),
    selectField({
      label: 'Preço do canal',
      name: 'channel',
      value: active[0]?.id,
      options: active.map((c) => ({ value: c.id, label: c.name })),
    }),
    h(
      'fieldset',
      { class: 'pick' },
      h('legend', { class: 'field__label' }, 'Itens'),
      priced.map((r, i) =>
        h(
          'div',
          { class: 'pick__row' },
          h('input', {
            type: 'checkbox',
            id: `pick-${i}`,
            name: `pick-${i}`,
            value: r.id,
            checked: kind === 'cardapio' || r.id === pre || (!pre && i === 0),
            class: 'check__box',
          }),
          h('label', { for: `pick-${i}` }, r.name),
          kind === 'orcamento'
            ? [
                h('label', { for: `qty-${i}`, class: 'sr-only' }, `Quantidade de ${r.name}`),
                h('input', {
                  id: `qty-${i}`,
                  name: `qty-${i}`,
                  class: 'input input--qty num',
                  inputmode: 'numeric',
                  value: '1',
                  'data-label': `Quantidade de ${r.name}`,
                }),
              ]
            : null,
        ),
      ),
    ),
    kind === 'orcamento'
      ? [
          field({ label: 'Nome do cliente (opcional, não fica salvo)', name: 'customer', maxlength: 80 }),
          field({ label: 'Validade', name: 'valid', suffix: 'dias', inputmode: 'numeric', value: '7' }),
          field({ label: 'Observação (opcional)', name: 'note', maxlength: 300, multiline: true }),
        ]
      : null,
  );
  const generate = async () => {
    clearFormErrors(form);
    status.textContent = 'Gerando o PDF...';
    try {
      const picked = priced.map((r, i) => ({ r, i })).filter(({ i }) => checked(form, `pick-${i}`));
      if (!picked.length) throw new Error('Escolha pelo menos uma receita.');
      const channelId = val(form, 'channel');
      const bytes =
        kind === 'orcamento'
          ? await ctx.svc.quotePdf({
              items: picked.map(({ r, i }) => ({
                recipeId: r.id,
                quantity: readInt(val(form, `qty-${i}`), `Quantidade de ${r.name}`, 1, 100_000),
              })),
              channelId,
              customer: val(form, 'customer'),
              validDays: readInt(val(form, 'valid'), 'Validade', 1, 365),
              note: val(form, 'note'),
            })
          : await ctx.svc.menuPdf({ recipeIds: picked.map(({ r }) => r.id), channelId });
      download(`${kind}-${ctx.today}.pdf`, bytes, 'application/pdf');
      status.replaceChildren(
        banner(
          'ok',
          'PDF pronto.',
          'Ele foi salvo na pasta de downloads do aparelho. Abra para conferir, salvar ou compartilhar.',
        ),
      );
    } catch (err) {
      status.replaceChildren();
      showFormError(
        form,
        errMsg(err) || 'Não foi possível gerar o PDF. Tente de novo; seus dados não foram alterados.',
      );
    }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void generate();
  });
  return h(
    'section',
    {},
    header(title),
    h('p', {}, h('a', { href: '#/precos' }, '← Preços')),
    h('p', { class: 'muted' }, 'O PDF é gerado neste aparelho. Nada é enviado para a internet.'),
    !ctx.license.licensed
      ? banner(
          'info',
          'No modo demonstração o PDF sai com a marca "DEMONSTRAÇÃO".',
          'Ative a licença para tirar a marca.',
        )
      : null,
    form,
    h(
      'div',
      { class: 'actions' },
      button('Gerar PDF', () => void generate(), 'primary'),
    ),
    status,
  );
}
