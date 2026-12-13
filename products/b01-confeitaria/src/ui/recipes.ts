import { h, mount } from '../../../../packages/factory/src/browser/dom.ts';
import { DEMO_RECIPE_LIMIT, ingredientCost, recipeCost } from '../domain/calc.ts';
import type { Ingredient, Recipe, RecipeItem } from '../domain/model.ts';
import { compatibleUnits, parseQty, UNIT_LABEL, type Unit } from '../domain/units.ts';
import { type Ctx, header } from './app.ts';
import {
  money,
  moneyInput,
  percentInput,
  qtyText,
  readInt,
  readMoney,
  readPercent,
  yieldText,
} from './format.ts';
import { editIngredient } from './ingredients.ts';
import {
  banner,
  button,
  clearFormErrors,
  confirmDialog,
  emptyState,
  errMsg,
  field,
  formError,
  selectField,
  showFormError,
  uid,
  val,
} from './kit.ts';

export const PORTION_LABELS = ['porção', 'fatia', 'unidade', 'pote', 'cento', 'kg'];

export function recipesScreen(ctx: Ctx): HTMLElement {
  if (ctx.path[0]) return recipeEditor(ctx, ctx.path[0] === 'nova' ? undefined : ctx.path[0]);
  const { recipes, ingredients, fixedCosts, settings } = ctx.data;
  const demoFull = !ctx.license.licensed && recipes.length >= DEMO_RECIPE_LIMIT;
  const add = button('Nova receita', () => ctx.go('#/receitas/nova'), 'primary', { disabled: demoFull });
  const demo = !ctx.license.licensed
    ? banner(
        'info',
        `Modo demonstração: ${Math.min(recipes.length, DEMO_RECIPE_LIMIT)} de ${DEMO_RECIPE_LIMIT} receitas.`,
        demoFull
          ? 'Para cadastrar mais receitas e tirar a marca dos PDFs, ative o código de licença.'
          : 'Na demonstração tudo funciona, com até 3 receitas e PDF marcado.',
        [button('Ativar licença', () => ctx.go('#/ajustes/licenca'), 'text')],
      )
    : null;
  if (!recipes.length)
    return h(
      'section',
      {},
      header('Receitas'),
      demo,
      ingredients.length
        ? emptyState(
            'receitas',
            'Nenhuma receita.',
            'Monte a primeira com os insumos que você já cadastrou.',
            button('Nova receita', () => ctx.go('#/receitas/nova'), 'primary'),
          )
        : emptyState(
            'receitas',
            'Nenhuma receita.',
            'Primeiro cadastre os insumos que entram nela (farinha, ovos, leite...).',
            button('Cadastrar insumos', () => ctx.go('#/insumos'), 'primary'),
          ),
    );
  return h(
    'section',
    {},
    header('Receitas', add),
    demo,
    h(
      'ul',
      { class: 'list' },
      recipes.map((r) => {
        const c = recipeCost(r, ingredients, fixedCosts, settings);
        const value = c.ok ? `${money(c.perPortionCents)} por ${r.portionLabel}` : 'precisa de ajuste';
        return h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              class: 'row',
              onclick: () => ctx.go(`#/receitas/${encodeURIComponent(r.id)}`),
            },
            h(
              'span',
              { class: 'row__main' },
              h('span', { class: 'row__title' }, r.name),
              h('span', { class: 'sr-only' }, ', '),
              h('span', { class: 'row__sub' }, `Rende ${yieldText(r.yieldPortions, r.portionLabel)}`),
            ),
            h('span', { class: 'sr-only' }, ', '),
            h('span', { class: `row__value num${c.ok ? '' : ' row__value--warn'}` }, value),
            h('span', { class: 'sr-only' }, ', editar'),
          ),
        );
      }),
    ),
  );
}

interface Line {
  ingredientId: string;
  qty: string;
  unit: Unit;
}

function recipeEditor(ctx: Ctx, id?: string): HTMLElement {
  const existing = id ? ctx.data.recipes.find((r) => r.id === id) : undefined;
  if (id && !existing)
    return h(
      'section',
      {},
      header('Receita'),
      emptyState(
        'receitas',
        'Receita não encontrada.',
        'Ela pode ter sido excluída.',
        button('Voltar às receitas', () => ctx.go('#/receitas'), 'primary'),
      ),
    );
  let ingredients = [...ctx.data.ingredients];
  const lines: Line[] = existing
    ? existing.items.map((i) => ({ ingredientId: i.ingredientId, qty: qtyText(i.qty), unit: i.unit }))
    : [];
  const linesBox = h('div', { class: 'lines' });
  const result = h('div', { class: 'price-tag', 'aria-live': 'polite' });
  // Barra fixa do celular: só o total, sempre do mesmo tamanho (o painel completo fica no fim do
  // formulário). Um painel fixo que cresce ao perder o foco cobria o botão no meio do toque.
  const totalBar = h('p', { class: 'editor__total num', 'aria-hidden': 'true' });
  const portionOptions = [...new Set([...(existing ? [existing.portionLabel] : []), ...PORTION_LABELS])];

  const form = h(
    'form',
    { class: 'form', novalidate: true },
    formError(),
    field({ label: 'Nome da receita', name: 'name', value: existing?.name, maxlength: 80 }),
    h(
      'div',
      { class: 'grid-2' },
      field({
        label: 'Rendimento',
        name: 'yield',
        value: existing ? String(existing.yieldPortions) : '',
        inputmode: 'numeric',
      }),
      selectField({
        label: 'Unidade do rendimento',
        name: 'portionLabel',
        value: existing?.portionLabel ?? 'porção',
        options: portionOptions.map((p) => ({ value: p, label: p })),
      }),
    ),
    h('h2', { class: 'section-title' }, 'Ingredientes'),
    linesBox,
    h(
      'div',
      { class: 'actions actions--minor' },
      button(
        'Adicionar ingrediente',
        () => {
          const first = ingredients[0];
          if (!first) return;
          lines.push({ ingredientId: first.id, qty: '', unit: first.unit });
          drawLines();
          changed();
          linesBox.querySelector<HTMLElement>('.line:last-child select')?.focus();
        },
        'secondary',
      ),
      button(
        'Cadastrar insumo novo',
        () =>
          editIngredient(ctx, undefined, (saved) => {
            ingredients = [...ingredients, saved].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
            lines.push({ ingredientId: saved.id, qty: '', unit: saved.unit });
            drawLines();
            changed();
          }),
        'text',
      ),
    ),
    field({
      label: 'Perda',
      name: 'loss',
      suffix: '%',
      inputmode: 'decimal',
      value: existing ? percentInput(existing.lossBps) : '0',
      help: 'Parte do que você faz que não vira produto vendido (quebra, aparas, sobra, prova). Ex.: 10%.',
    }),
    h(
      'div',
      { class: 'grid-2' },
      field({
        label: 'Tempo de preparo',
        name: 'prep',
        suffix: 'min',
        inputmode: 'numeric',
        value: existing ? String(existing.prepMinutes) : '',
      }),
      field({
        label: 'Embalagem por unidade vendida',
        name: 'packaging',
        prefix: 'R$',
        inputmode: 'decimal',
        value: existing ? moneyInput(existing.packagingCents) : '0,00',
      }),
    ),
  );

  const byId = () => new Map(ingredients.map((i) => [i.id, i]));

  function drawLines() {
    const map = byId();
    if (!lines.length) {
      linesBox.replaceChildren(
        h(
          'p',
          { class: 'muted' },
          ingredients.length
            ? 'Nenhum ingrediente ainda. Toque em "Adicionar ingrediente".'
            : 'Cadastre um insumo para começar.',
        ),
      );
      return;
    }
    linesBox.replaceChildren(
      ...lines.map((ln, idx) => {
        const ing = map.get(ln.ingredientId);
        const units = ing ? compatibleUnits(ing.unit) : [ln.unit];
        if (!units.includes(ln.unit)) ln.unit = units[0] as Unit;
        const ingId = uid('ing');
        const qtyId = uid('qty');
        const unitId = uid('unit');
        const costText = () => {
          try {
            if (ing) return `Custo: ${money(Math.ceil(ingredientCost(ing, parseQty(ln.qty, 'q'), ln.unit)))}`;
          } catch {
            // quantidade ainda incompleta
          }
          return 'Custo: —';
        };
        const costEl = h('p', { class: 'line__cost num' }, costText());
        return h(
          'fieldset',
          { class: 'line' },
          h('legend', { class: 'sr-only' }, `Ingrediente ${idx + 1}`),
          h(
            'div',
            { class: 'field line__ing' },
            h('label', { for: ingId, class: 'field__label' }, 'Insumo'),
            h(
              'select',
              {
                id: ingId,
                class: 'input',
                'data-label': `Insumo ${idx + 1}`,
                onchange: (e: Event) => {
                  ln.ingredientId = (e.target as HTMLSelectElement).value;
                  drawLines();
                  changed();
                },
              },
              (ing
                ? []
                : [h('option', { value: ln.ingredientId, selected: true }, 'Insumo apagado: escolha outro')]
              ).concat(
                ingredients.map((i) =>
                  h('option', { value: i.id, selected: i.id === ln.ingredientId }, i.name),
                ),
              ),
            ),
          ),
          h(
            'div',
            { class: 'field line__qty' },
            h('label', { for: qtyId, class: 'field__label' }, 'Quantidade'),
            h('input', {
              id: qtyId,
              class: 'input num',
              inputmode: 'decimal',
              value: ln.qty,
              autocomplete: 'off',
              'data-label': `Quantidade do item ${idx + 1}`,
              'aria-describedby': `${qtyId}-err`,
              oninput: (e: Event) => {
                ln.qty = (e.target as HTMLInputElement).value;
                costEl.textContent = costText();
              },
            }),
            h('p', { id: `${qtyId}-err`, class: 'field__error', hidden: true }),
          ),
          h(
            'div',
            { class: 'field line__unit' },
            h('label', { for: unitId, class: 'field__label' }, 'Unidade'),
            h(
              'select',
              {
                id: unitId,
                class: 'input',
                onchange: (e: Event) => {
                  ln.unit = (e.target as HTMLSelectElement).value as Unit;
                  drawLines();
                  changed();
                },
              },
              units.map((u) => h('option', { value: u, selected: u === ln.unit }, UNIT_LABEL[u])),
            ),
          ),
          costEl,
          button(
            'Remover',
            () => {
              lines.splice(idx, 1);
              drawLines();
              changed();
            },
            'text',
            { 'aria-label': `Remover ingrediente ${idx + 1}${ing ? ` (${ing.name})` : ''}` },
          ),
        );
      }),
    );
  }

  /** Lê o formulário. `strict` falha no primeiro campo inválido; senão usa o que dá. */
  function read(strict: boolean): Partial<Recipe> {
    const soft = <T>(fn: () => T, fallback: T): T => {
      if (strict) return fn();
      try {
        return fn();
      } catch {
        return fallback;
      }
    };
    const items: RecipeItem[] = [];
    lines.forEach((ln, i) => {
      const qty = soft(() => parseQty(ln.qty, `Quantidade do item ${i + 1}`), 0);
      if (qty > 0) items.push({ ingredientId: ln.ingredientId, qty, unit: ln.unit });
    });
    return {
      id: existing?.id,
      name: val(form, 'name').trim(),
      items,
      yieldPortions: soft(() => readInt(val(form, 'yield'), 'Rendimento', 1, 10_000), 0),
      portionLabel: val(form, 'portionLabel'),
      lossBps: soft(() => readPercent(val(form, 'loss'), 'Perda', 90), 0),
      prepMinutes: soft(
        () => (val(form, 'prep').trim() ? readInt(val(form, 'prep'), 'Tempo de preparo', 0, 10_000) : 0),
        0,
      ),
      packagingCents: soft(() => readMoney(val(form, 'packaging'), 'Embalagem por unidade vendida', true), 0),
    };
  }

  function drawResult() {
    const draft = read(false) as Recipe;
    const { fixedCosts, settings } = ctx.data;
    if (!draft.yieldPortions || !draft.items.length) {
      totalBar.textContent = 'Custo por unidade: —';
      result.replaceChildren(
        h('p', { class: 'price-tag__label' }, 'Custo por unidade vendida'),
        h('p', { class: 'muted' }, 'Informe o rendimento e pelo menos um ingrediente com quantidade.'),
      );
      return;
    }
    const c = recipeCost(draft, ingredients, fixedCosts, settings);
    totalBar.textContent = `Custo por ${draft.portionLabel}: ${c.ok ? money(c.perPortionCents) : '—'}`;
    const rows: [string, string][] = [
      [`Ingredientes${draft.lossBps ? ' (com perda)' : ''}`, money(c.perPortion.ingredientsCents)],
      [`Sua mão de obra (${draft.prepMinutes} min)`, money(c.perPortion.laborCents)],
      ['Custos fixos rateados', money(c.perPortion.fixedShareCents)],
      ['Embalagem', money(c.perPortion.packagingCents)],
    ];
    mount(
      result,
      h('p', { class: 'price-tag__label' }, `Custo por ${draft.portionLabel}`),
      h('p', { class: 'price-tag__value num' }, c.ok ? money(c.perPortionCents) : '—'),
      c.problems.length ? h('p', { class: 'field__error' }, c.problems[0] as string) : null,
      h(
        'dl',
        { class: 'breakdown' },
        rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', { class: 'num' }, v)]),
      ),
      draft.lossBps
        ? h(
            'p',
            { class: 'calc-line num' },
            `Perda de ${percentInput(draft.lossBps)}%: ${qtyText(Math.round(c.effectivePortions * 100) / 100)} de ${draft.yieldPortions} ${draft.portionLabel} viram venda.`,
          )
        : null,
      !fixedCosts.length
        ? h(
            'p',
            { class: 'calc-line' },
            'Custos fixos: R$ 0,00. ',
            h('a', { href: '#/custos' }, 'Cadastrar custos fixos'),
          )
        : null,
      !settings.hourRateCents
        ? h(
            'p',
            { class: 'calc-line' },
            'Sua hora está em R$ 0,00. ',
            h('a', { href: '#/custos' }, 'Definir o valor da sua hora'),
          )
        : null,
      existing && c.ok
        ? h('p', {}, h('a', { href: `#/precos?r=${encodeURIComponent(existing.id)}` }, 'Ver preço por canal'))
        : null,
    );
  }

  let dirty = false;
  function changed() {
    if (!dirty) {
      dirty = true;
      ctx.setDirty(true);
    }
    drawResult();
  }
  form.addEventListener('input', changed);
  form.addEventListener('change', changed);

  async function save(e?: Event) {
    e?.preventDefault();
    clearFormErrors(form);
    try {
      const d = read(true);
      if (!d.name) throw new Error('Nome da receita: obrigatório');
      if (!d.items?.length) throw new Error('Adicione pelo menos um ingrediente com quantidade.');
      const saved = await ctx.svc.saveRecipe(d);
      ctx.setDirty(false);
      dirty = false;
      ctx.toast('Receita salva.');
      await ctx.refresh();
      if (!existing) ctx.go(`#/receitas/${encodeURIComponent(saved.id)}`);
    } catch (err) {
      showFormError(form, errMsg(err));
    }
  }
  form.addEventListener('submit', save);

  drawLines();
  drawResult();
  if (!lines.length && ingredients.length && !existing) {
    const first = ingredients[0] as Ingredient;
    lines.push({ ingredientId: first.id, qty: '', unit: first.unit });
    drawLines();
  }

  return h(
    'section',
    { class: 'editor' },
    header(
      existing ? 'Editar receita' : 'Nova receita',
      button('Salvar receita', () => void save(), 'primary'),
    ),
    h('p', {}, h('a', { href: '#/receitas' }, '← Receitas')),
    h('div', { class: 'editor__grid' }, form, h('aside', { class: 'editor__result' }, result)),
    totalBar,
    h(
      'div',
      { class: 'actions' },
      button('Salvar receita', () => void save(), 'primary'),
      existing
        ? button(
            'Excluir receita',
            async () => {
              const ok = await confirmDialog(
                'Excluir receita?',
                `Excluir "${existing.name}"? Isto não pode ser desfeito.`,
                'Excluir receita',
                'Manter',
                true,
              );
              if (!ok) return;
              await ctx.svc.deleteRecipe(existing.id);
              ctx.setDirty(false);
              ctx.toast('Receita excluída.');
              await ctx.refresh();
              ctx.go('#/receitas');
            },
            'text',
          )
        : null,
    ),
  );
}
