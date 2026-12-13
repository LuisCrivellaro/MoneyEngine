import { h } from '../../../../packages/factory/src/browser/dom.ts';
import type { Ctx } from './app.ts';
import { moneyInput, readMoney } from './format.ts';
import { banner, button, clearFormErrors, errMsg, field, formError, showFormError, val } from './kit.ts';

/** Primeira abertura: 3 passos, sem conta e sem tela de planos. Pulável a partir do passo 2. */
export function onboardingScreen(ctx: Ctx): HTMLElement {
  const step = Math.min(3, Math.max(1, Number(ctx.params.get('passo') ?? '1') || 1));
  const s = ctx.data.settings;
  const goStep = (n: number) => ctx.go(`#/receitas?passo=${n}`);
  const finish = async (to: string) => {
    await ctx.svc.saveSettings({ onboarded: true });
    await ctx.refresh();
    ctx.go(to);
  };
  const progress = h(
    'div',
    { class: 'progress' },
    h('p', { class: 'progress__label' }, `Passo ${step} de 3`),
    h(
      'div',
      {
        class: 'progress__bar',
        role: 'progressbar',
        'aria-valuemin': 1,
        'aria-valuemax': 3,
        'aria-valuenow': step,
        'aria-label': `Passo ${step} de 3`,
      },
      h('span', { class: `progress__fill progress__fill--${step}` }),
    ),
  );
  const logo = h('img', {
    src: './logo.svg',
    alt: 'Calda',
    class: 'onboarding__logo',
    width: 140,
    height: 48,
  });

  if (step === 1) {
    const form = h(
      'form',
      { class: 'form', novalidate: true },
      formError(),
      field({
        label: 'Nome do negócio',
        name: 'businessName',
        value: s.businessName,
        maxlength: 80,
        help: 'Aparece nos PDFs de orçamento e cardápio.',
      }),
    );
    const next = async (e?: Event) => {
      e?.preventDefault();
      clearFormErrors(form);
      try {
        await ctx.svc.saveSettings({ businessName: val(form, 'businessName') });
        await ctx.refresh();
        goStep(2);
      } catch (err) {
        showFormError(form, errMsg(err));
      }
    };
    form.addEventListener('submit', next);
    return h(
      'div',
      { class: 'onboarding__card' },
      logo,
      progress,
      h('h1', {}, 'O seu negócio'),
      h(
        'p',
        {},
        'Preço e ficha técnica para quem vende comida. O Calda calcula o preço mínimo que cobre custo, taxas e a sua hora. Não garante venda nem lucro.',
      ),
      banner('info', 'Os seus dados ficam só neste aparelho. Não precisa de login.'),
      form,
      h(
        'div',
        { class: 'actions' },
        button('Continuar', () => void next(), 'primary'),
      ),
    );
  }

  if (step === 2) {
    const form = h(
      'form',
      { class: 'form', novalidate: true },
      formError(),
      field({
        label: 'Quanto você quer ganhar por hora de trabalho',
        name: 'hour',
        prefix: 'R$',
        inputmode: 'decimal',
        value: s.hourRateCents ? moneyInput(s.hourRateCents) : '',
      }),
      field({
        label: 'Custos fixos do mês (aluguel, gás, internet...)',
        name: 'fixed',
        prefix: 'R$',
        inputmode: 'decimal',
        help: 'Um total basta. Você pode detalhar depois na tela Custos.',
      }),
    );
    const next = async (e?: Event) => {
      e?.preventDefault();
      clearFormErrors(form);
      try {
        const hourRateCents = readMoney(
          val(form, 'hour'),
          'Quanto você quer ganhar por hora de trabalho',
          true,
        );
        const fixed = readMoney(val(form, 'fixed'), 'Custos fixos do mês (aluguel, gás, internet...)', true);
        await ctx.svc.saveSettings({ hourRateCents });
        if (fixed > 0 && !ctx.data.fixedCosts.length)
          await ctx.svc.saveFixedCost({ name: 'Custos fixos do mês (total)', monthlyCents: fixed });
        await ctx.refresh();
        goStep(3);
      } catch (err) {
        showFormError(form, errMsg(err));
      }
    };
    form.addEventListener('submit', next);
    return h(
      'div',
      { class: 'onboarding__card' },
      logo,
      progress,
      h('h1', {}, 'Quanto vale a sua hora e o que você paga por mês'),
      h('p', {}, 'Esses dois números entram no custo de cada receita, pelo tempo de preparo.'),
      form,
      h(
        'div',
        { class: 'actions' },
        button('Continuar', () => void next(), 'primary'),
        button('Preencher depois', () => goStep(3), 'text'),
      ),
    );
  }

  const prompt = ctx.install.prompt;
  return h(
    'div',
    { class: 'onboarding__card' },
    logo,
    progress,
    h('h1', {}, 'Instalar e guardar'),
    h(
      'p',
      {},
      'Instalado na tela inicial, o Calda abre sem internet e os dados ficam mais protegidos. Mesmo assim, faça backup de vez em quando em Ajustes.',
    ),
    ctx.install.standalone
      ? banner('ok', 'O Calda já está instalado neste aparelho.')
      : h(
          'div',
          {},
          h('p', { class: 'section-title' }, 'No iPhone (Safari)'),
          h(
            'ol',
            { class: 'steps' },
            h('li', {}, 'Toque em Compartilhar.'),
            h('li', {}, 'Toque em Adicionar à Tela de Início.'),
            h('li', {}, 'Toque em Adicionar.'),
          ),
          h('p', { class: 'section-title' }, 'No Android (Chrome)'),
          h(
            'ol',
            { class: 'steps' },
            h('li', {}, 'Toque no menu (três pontos).'),
            h('li', {}, 'Toque em Instalar app.'),
          ),
        ),
    h(
      'div',
      { class: 'actions' },
      prompt && !ctx.install.standalone
        ? button(
            'Instalar na tela inicial',
            async () => {
              await prompt.prompt();
              ctx.install.prompt = null;
            },
            'secondary',
          )
        : null,
      button('Cadastrar o primeiro insumo', () => void finish('#/insumos'), 'primary'),
      button('Agora não', () => void finish('#/receitas'), 'text'),
    ),
  );
}
