import { h } from '../../../../packages/factory/src/browser/dom.ts';
import { fixedPerMinute } from '../domain/calc.ts';
import type { FixedCost } from '../domain/model.ts';
import { type Ctx, header } from './app.ts';
import { money, moneyInput, readInt, readMoney } from './format.ts';
import {
  button,
  clearFormErrors,
  confirmDialog,
  errMsg,
  field,
  formError,
  openDialog,
  showFormError,
  val,
} from './kit.ts';

export function costsScreen(ctx: Ctx): HTMLElement {
  const { fixedCosts, settings } = ctx.data;
  const total = fixedCosts.reduce((a, c) => a + c.monthlyCents, 0);
  const summary = h('div', { class: 'price-tag', 'aria-live': 'polite' });
  const form = h(
    'form',
    { class: 'form', novalidate: true },
    formError(),
    field({
      label: 'Quanto você quer ganhar por hora de trabalho',
      name: 'hour',
      prefix: 'R$',
      inputmode: 'decimal',
      value: moneyInput(settings.hourRateCents),
    }),
    field({
      label: 'Horas produtivas por mês',
      name: 'hours',
      suffix: 'h',
      inputmode: 'numeric',
      value: String(settings.workHoursPerMonth),
      help: 'Quantas horas por mês você realmente produz. Ex.: 20 dias × 5 h = 100 h.',
    }),
  );
  const read = () => ({
    hourRateCents: readMoney(val(form, 'hour'), 'Quanto você quer ganhar por hora de trabalho', true),
    workHoursPerMonth: readInt(val(form, 'hours'), 'Horas produtivas por mês', 1, 744),
  });
  const draw = () => {
    let s = { hourRateCents: settings.hourRateCents, workHoursPerMonth: settings.workHoursPerMonth };
    try {
      s = read();
    } catch {
      // mostra com o último valor salvo
    }
    const perHour = Math.round(fixedPerMinute(fixedCosts, s) * 60);
    summary.replaceChildren(
      h('p', { class: 'price-tag__label' }, 'Cada hora de produção carrega'),
      h('p', { class: 'price-tag__value num' }, money(perHour + s.hourRateCents)),
      h(
        'p',
        { class: 'calc-line num' },
        `Sua hora ${money(s.hourRateCents)} + custos fixos ${money(perHour)} por hora (${money(total)} ÷ ${s.workHoursPerMonth} h).`,
      ),
    );
  };
  form.addEventListener('input', draw);
  draw();
  const save = async (e?: Event) => {
    e?.preventDefault();
    clearFormErrors(form);
    try {
      await ctx.svc.saveSettings(read());
      ctx.toast('Mão de obra salva.');
      await ctx.refresh();
    } catch (err) {
      showFormError(form, errMsg(err));
    }
  };
  form.addEventListener('submit', save);

  return h(
    'section',
    {},
    header('Custos'),
    h('h2', { class: 'section-title' }, 'Custos fixos do mês'),
    fixedCosts.length
      ? h(
          'ul',
          { class: 'list' },
          fixedCosts.map((c) =>
            h(
              'li',
              {},
              h(
                'button',
                {
                  type: 'button',
                  class: 'row',
                  'aria-label': `${c.name}, ${money(c.monthlyCents)} por mês, editar`,
                  onclick: () => editCost(ctx, c),
                },
                h('span', { class: 'row__main' }, h('span', { class: 'row__title' }, c.name)),
                h('span', { class: 'row__value num' }, money(c.monthlyCents)),
              ),
            ),
          ),
          h(
            'li',
            { class: 'row row--total' },
            h('span', { class: 'row__title' }, 'Total por mês'),
            h('span', { class: 'row__value num' }, money(total)),
          ),
        )
      : h(
          'p',
          { class: 'muted' },
          'Cadastre os custos fixos do mês (aluguel, gás, luz, internet, DAS do MEI) para ratear nas receitas.',
        ),
    h(
      'div',
      { class: 'actions actions--minor' },
      button('Adicionar custo', () => editCost(ctx), 'secondary'),
    ),
    h('h2', { class: 'section-title' }, 'Mão de obra'),
    form,
    h(
      'div',
      { class: 'actions' },
      button('Salvar mão de obra', () => void save(), 'primary'),
    ),
    summary,
    h(
      'p',
      { class: 'fineprint' },
      'Como calculamos: os custos fixos do mês são divididos pelas horas produtivas e entram em cada receita pelo tempo de preparo, junto com o valor da sua hora.',
    ),
  );
}

function editCost(ctx: Ctx, c?: FixedCost): void {
  openDialog(c ? 'Editar custo' : 'Novo custo fixo', (close) => {
    const form = h(
      'form',
      { class: 'form', novalidate: true },
      formError(),
      field({
        label: 'Nome',
        name: 'name',
        value: c?.name,
        maxlength: 80,
        help: 'Ex.: aluguel, gás, luz, internet, DAS do MEI.',
      }),
      field({
        label: 'Valor por mês',
        name: 'value',
        prefix: 'R$',
        inputmode: 'decimal',
        value: c ? moneyInput(c.monthlyCents) : '',
      }),
    );
    const save = async (e?: Event) => {
      e?.preventDefault();
      clearFormErrors(form);
      try {
        const name = val(form, 'name').trim();
        if (!name) throw new Error('Nome: obrigatório');
        await ctx.svc.saveFixedCost({
          ...c,
          name,
          monthlyCents: readMoney(val(form, 'value'), 'Valor por mês'),
        });
        close();
        ctx.toast('Custo salvo.');
        await ctx.refresh();
      } catch (err) {
        showFormError(form, errMsg(err));
      }
    };
    form.addEventListener('submit', save);
    return [
      form,
      h(
        'div',
        { class: 'actions' },
        button('Salvar custo', () => void save(), 'primary'),
        button('Cancelar', () => close(), 'secondary'),
      ),
      c
        ? h(
            'div',
            { class: 'actions actions--minor' },
            button(
              'Excluir custo',
              async () => {
                if (
                  !(await confirmDialog(
                    'Excluir custo?',
                    `Excluir "${c.name}"?`,
                    'Excluir custo',
                    'Manter',
                    true,
                  ))
                )
                  return;
                await ctx.svc.deleteFixedCost(c.id);
                close();
                ctx.toast('Custo excluído.');
                await ctx.refresh();
              },
              'text',
            ),
          )
        : null,
    ];
  });
}
