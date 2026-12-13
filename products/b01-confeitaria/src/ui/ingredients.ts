import { h } from '../../../../packages/factory/src/browser/dom.ts';
import { daysBetween, INGREDIENT_PRICE_STALE_DAYS } from '../domain/calc.ts';
import type { Ingredient } from '../domain/model.ts';
import { compatibleUnits, parseQty, toBase, UNIT_LABEL, UNITS, type Unit } from '../domain/units.ts';
import { type Ctx, header } from './app.ts';
import { dateBr, money, moneyInput, qtyText, readMoney } from './format.ts';
import {
  button,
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

/** Unidade-base para mostrar o custo unitário: kg, L ou unidade. */
const BASE_LABEL: Record<string, { unit: Unit; label: string }> = {
  massa: { unit: 'kg', label: 'kg' },
  volume: { unit: 'l', label: 'L' },
  unidade: { unit: 'un', label: 'unidade' },
};

export function unitCost(ing: Pick<Ingredient, 'unit' | 'packageQty' | 'packagePriceCents'>): string {
  const dim =
    ing.unit === 'kg' || ing.unit === 'g'
      ? 'massa'
      : ing.unit === 'l' || ing.unit === 'ml'
        ? 'volume'
        : 'unidade';
  const base = BASE_LABEL[dim] as { unit: Unit; label: string };
  const perBase = (ing.packagePriceCents / toBase(ing.packageQty, ing.unit)) * toBase(1, base.unit);
  return `${money(perBase)} por ${base.label}`;
}

const packText = (i: Ingredient) =>
  `${money(i.packagePriceCents)} por ${qtyText(i.packageQty)} ${UNIT_LABEL[i.unit]}`;

export function ingredientsScreen(ctx: Ctx): HTMLElement {
  const list = ctx.data.ingredients;
  const add = button('Cadastrar insumo', () => editIngredient(ctx), 'primary');
  if (!list.length)
    return h(
      'section',
      {},
      header('Insumos'),
      emptyState(
        'insumos',
        'Nenhum insumo ainda.',
        'Cadastre o primeiro: o preço da embalagem e a quantidade bastam.',
        button('Cadastrar insumo', () => editIngredient(ctx), 'primary'),
      ),
    );
  const ul = h('ul', { class: 'list' });
  const draw = (q: string) => {
    const norm = q.trim().toLocaleLowerCase('pt-BR');
    const rows = list.filter((i) => !norm || i.name.toLocaleLowerCase('pt-BR').includes(norm));
    ul.replaceChildren(
      ...(rows.length
        ? rows.map((i) => {
            const age = daysBetween(i.priceDate, ctx.today);
            return h(
              'li',
              {},
              h(
                'button',
                {
                  type: 'button',
                  class: 'row',
                  onclick: () => editIngredient(ctx, i),
                },
                h(
                  'span',
                  { class: 'row__main' },
                  h('span', { class: 'row__title' }, i.name),
                  h('span', { class: 'sr-only' }, ', '),
                  h('span', { class: 'row__sub' }, packText(i)),
                  age > INGREDIENT_PRICE_STALE_DAYS
                    ? h(
                        'span',
                        { class: 'tag tag--warn' },
                        icon('relogio', 16),
                        ` preço de ${dateBr(i.priceDate)}`,
                      )
                    : null,
                ),
                h('span', { class: 'sr-only' }, ', '),
                h('span', { class: 'row__value num' }, unitCost(i)),
                h('span', { class: 'sr-only' }, ', editar'),
              ),
            );
          })
        : [h('li', { class: 'list__none' }, 'Nenhum insumo com esse nome.')]),
    );
  };
  draw('');
  const searchId = 'busca-insumo';
  return h(
    'section',
    {},
    header('Insumos', add),
    h(
      'div',
      { class: 'field' },
      h('label', { for: searchId, class: 'field__label' }, 'Buscar insumo'),
      h('input', {
        id: searchId,
        type: 'search',
        class: 'input',
        autocomplete: 'off',
        oninput: (e: Event) => draw((e.target as HTMLInputElement).value),
      }),
    ),
    ul,
  );
}

/** Folha de cadastro/edição de insumo, com custo unitário calculado ao vivo. */
export function editIngredient(ctx: Ctx, ing?: Ingredient, onSaved?: (saved: Ingredient) => void): void {
  openDialog(ing ? 'Editar insumo' : 'Novo insumo', (close) => {
    const preview = h('p', { class: 'calc-line num', 'aria-live': 'polite' });
    const form = h(
      'form',
      { class: 'form', novalidate: true },
      formError(),
      field({ label: 'Nome', name: 'name', value: ing?.name, maxlength: 80, required: true }),
      selectField({
        label: 'Unidade da embalagem',
        name: 'unit',
        value: ing?.unit ?? 'kg',
        options: UNITS.map((u) => ({ value: u, label: UNIT_LABEL[u] })),
      }),
      field({
        label: 'Quantidade da embalagem',
        name: 'packageQty',
        value: ing ? qtyText(ing.packageQty) : '',
        inputmode: 'decimal',
        help: 'Ex.: 5 para um pacote de 5 kg.',
      }),
      field({
        label: 'Preço da embalagem',
        name: 'price',
        prefix: 'R$',
        value: ing ? moneyInput(ing.packagePriceCents) : '',
        inputmode: 'decimal',
      }),
      field({ label: 'Data do preço', name: 'priceDate', type: 'date', value: ing?.priceDate ?? ctx.today }),
      field({ label: 'Observação (opcional)', name: 'note', value: ing?.note, maxlength: 300 }),
      h('div', { class: 'card card--soft' }, preview),
    );
    const read = (): Partial<Ingredient> => {
      const unit = val(form, 'unit') as Unit;
      return {
        id: ing?.id,
        name: val(form, 'name').trim(),
        unit,
        packageQty: parseQty(val(form, 'packageQty'), 'Quantidade da embalagem'),
        packagePriceCents: readMoney(val(form, 'price'), 'Preço da embalagem'),
        priceDate: val(form, 'priceDate'),
        note: val(form, 'note'),
      };
    };
    const update = () => {
      try {
        const d = read();
        preview.textContent = `Custo por unidade: ${unitCost(d as Ingredient)}`;
      } catch {
        preview.textContent = 'Preencha quantidade e preço para ver o custo por unidade.';
      }
    };
    form.addEventListener('input', update);
    update();
    const save = async (e?: Event) => {
      e?.preventDefault();
      clearFormErrors(form);
      try {
        const d = read();
        if (!d.name) throw new Error('Nome: obrigatório');
        if (ing && d.unit !== ing.unit) {
          const used = await ctx.svc.recipesUsing(ing.id);
          const bad = used.filter((r) =>
            r.items.some(
              (it) => it.ingredientId === ing.id && !compatibleUnits(d.unit as Unit).includes(it.unit),
            ),
          );
          if (bad.length)
            throw new Error(
              `Unidade da embalagem: ${bad.map((r) => r.name).join(', ')} usa este insumo em ${UNIT_LABEL[ing.unit]}. Escolha uma unidade do mesmo tipo.`,
            );
        }
        const saved = await ctx.svc.saveIngredient(d);
        close();
        ctx.toast('Insumo salvo.');
        if (onSaved) onSaved(saved);
        else await ctx.refresh();
      } catch (err) {
        showFormError(form, errMsg(err));
      }
    };
    form.addEventListener('submit', save);
    const actions = h(
      'div',
      { class: 'actions' },
      button('Salvar insumo', () => void save(), 'primary'),
      button('Cancelar', () => close(), 'secondary'),
    );
    const extra = ing
      ? h(
          'div',
          { class: 'actions actions--minor' },
          button(
            'Duplicar',
            async () => {
              try {
                await ctx.svc.saveIngredient({
                  ...ing,
                  id: undefined,
                  name: `${ing.name} (cópia)`.slice(0, 80),
                });
                close();
                ctx.toast('Insumo duplicado.');
                await ctx.refresh();
              } catch (err) {
                showFormError(form, errMsg(err));
              }
            },
            'text',
          ),
          button(
            'Excluir',
            async () => {
              const used = await ctx.svc.recipesUsing(ing.id);
              if (used.length) {
                showFormError(
                  form,
                  `"${ing.name}" está em ${used.length === 1 ? '1 receita' : `${used.length} receitas`}: ${used.map((r) => r.name).join(', ')}. Tire o insumo dessas receitas antes de excluir.`,
                );
                return;
              }
              const ok = await confirmDialog(
                'Excluir insumo?',
                `Excluir "${ing.name}"? Isto não pode ser desfeito.`,
                'Excluir insumo',
                'Manter',
                true,
              );
              if (!ok) return;
              await ctx.svc.deleteIngredient(ing.id);
              close();
              ctx.toast('Insumo excluído.');
              await ctx.refresh();
            },
            'text',
          ),
        )
      : null;
    return [form, actions, extra];
  });
}
