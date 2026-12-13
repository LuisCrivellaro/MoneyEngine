import { h } from '../../../../packages/factory/src/browser/dom.ts';

/** Peças de interface do Calda: ícones, campos, avisos, diálogos e estados vazios. */

const PATHS: Record<string, string> = {
  receitas: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 1 3-3h11',
  insumos: 'M6 8h12l-1 12H7z M9 8V6a3 3 0 0 1 6 0v2',
  precos: 'M3 12l9-9h8v8l-9 9z M16 8h.01',
  custos: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6',
  ajustes: 'M4 6h10 M18 6h2 M4 12h4 M12 12h8 M4 18h12 M16 4v4 M10 10v4 M18 16v4',
  alerta: 'M12 3l9 16H3z M12 10v4 M12 17h.01',
  info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M12 11v6 M12 7h.01',
  ok: 'M5 12l4 4 10-10',
  relogio: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M12 7v5l3 2',
  mais: 'M12 5v14 M5 12h14',
};

export function icon(name: keyof typeof PATHS | string, size = 24): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', PATHS[name] ?? PATHS.info ?? '');
  svg.append(p);
  return svg;
}

let seq = 0;
export const uid = (p = 'f') => `${p}-${++seq}`;

export interface FieldOpts {
  label: string;
  name: string;
  value?: string;
  type?: string;
  inputmode?: string;
  prefix?: string;
  suffix?: string;
  help?: string;
  required?: boolean;
  autocomplete?: string;
  maxlength?: number;
  multiline?: boolean;
}

/** Campo com rótulo sempre visível, prefixo/sufixo fora do valor e área de erro ligada por aria. */
export function field(o: FieldOpts): HTMLElement {
  const id = uid(o.name);
  const helpId = o.help ? `${id}-help` : undefined;
  const errId = `${id}-err`;
  const attrs = {
    id,
    name: o.name,
    value: o.value ?? '',
    inputmode: o.inputmode,
    autocomplete: o.autocomplete ?? 'off',
    maxlength: o.maxlength,
    required: o.required,
    'aria-describedby': [helpId, errId].filter(Boolean).join(' '),
    'data-label': o.label,
  };
  const input = o.multiline
    ? h('textarea', { ...attrs, rows: 4, class: 'input' })
    : h('input', {
        ...attrs,
        type: o.type ?? 'text',
        class: `input${o.prefix || o.suffix ? ' input--affix' : ''}`,
      });
  if (o.multiline) (input as HTMLTextAreaElement).value = o.value ?? '';
  return h(
    'div',
    { class: 'field' },
    h('label', { for: id, class: 'field__label' }, o.label),
    o.prefix || o.suffix
      ? h(
          'div',
          { class: 'affix' },
          o.prefix ? h('span', { class: 'affix__pre', 'aria-hidden': 'true' }, o.prefix) : null,
          input,
          o.suffix ? h('span', { class: 'affix__suf', 'aria-hidden': 'true' }, o.suffix) : null,
        )
      : input,
    o.help ? h('p', { id: helpId, class: 'field__help' }, o.help) : null,
    h('p', { id: errId, class: 'field__error', hidden: true }),
  );
}

export function selectField(o: {
  label: string;
  name: string;
  options: { value: string; label: string }[];
  value?: string;
  help?: string;
}): HTMLElement {
  const id = uid(o.name);
  const sel = h(
    'select',
    { id, name: o.name, class: 'input', 'data-label': o.label },
    o.options.map((op) => h('option', { value: op.value, selected: op.value === o.value }, op.label)),
  );
  return h(
    'div',
    { class: 'field' },
    h('label', { for: id, class: 'field__label' }, o.label),
    sel,
    o.help ? h('p', { class: 'field__help' }, o.help) : null,
  );
}

export function checkField(o: { label: string; name: string; checked: boolean; help?: string }): HTMLElement {
  const id = uid(o.name);
  return h(
    'div',
    { class: 'check' },
    h('input', { type: 'checkbox', id, name: o.name, checked: o.checked, class: 'check__box' }),
    h('label', { for: id }, o.label),
    o.help ? h('p', { class: 'field__help' }, o.help) : null,
  );
}

export type Tone = 'ok' | 'warn' | 'err' | 'info';
const TONE_ICON: Record<Tone, string> = { ok: 'ok', warn: 'alerta', err: 'alerta', info: 'info' };

export function banner(
  tone: Tone,
  title: string,
  text?: string,
  actions: HTMLElement[] = [],
  role: 'status' | 'alert' = 'status',
): HTMLElement {
  return h(
    'div',
    { class: `banner banner--${tone}`, role },
    icon(TONE_ICON[tone] ?? 'info'),
    h(
      'div',
      { class: 'banner__body' },
      h('p', { class: 'banner__title' }, title),
      text ? h('p', { class: 'banner__text' }, text) : null,
      actions.length ? h('div', { class: 'banner__actions' }, actions) : null,
    ),
  );
}

export function button(
  label: string,
  onClick: (e: Event) => void,
  variant: 'primary' | 'secondary' | 'text' | 'danger' = 'secondary',
  attrs: Record<string, string | boolean | undefined> = {},
): HTMLButtonElement {
  return h('button', { type: 'button', class: `btn btn--${variant}`, onclick: onClick, ...attrs }, label);
}

export function emptyState(iconName: string, title: string, text: string, action?: HTMLElement): HTMLElement {
  return h(
    'div',
    { class: 'empty' },
    icon(iconName, 32),
    h('p', { class: 'empty__title' }, title),
    h('p', { class: 'empty__text' }, text),
    action ?? null,
  );
}

/** Mostra o erro no formulário: no campo cujo rótulo abre a mensagem, ou no topo. */
export function showFormError(form: HTMLElement, message: string): void {
  clearFormErrors(form);
  const fields = [...form.querySelectorAll<HTMLElement>('[data-label]')];
  const target = fields.find((f) => message.startsWith(`${f.dataset.label}:`));
  if (target) {
    target.setAttribute('aria-invalid', 'true');
    const err = form.querySelector<HTMLElement>(`#${target.id}-err`);
    if (err) {
      err.hidden = false;
      err.replaceChildren(icon('alerta', 16), document.createTextNode(` ${message}`));
    }
    target.focus();
    return;
  }
  const box = form.querySelector<HTMLElement>('.form-error');
  if (box) {
    box.hidden = false;
    box.replaceChildren(icon('alerta', 20), h('span', {}, message));
    box.focus();
  }
}

export function clearFormErrors(form: HTMLElement): void {
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  for (const el of form.querySelectorAll<HTMLElement>('.field__error')) {
    el.hidden = true;
    el.replaceChildren();
  }
  const box = form.querySelector<HTMLElement>('.form-error');
  if (box) box.hidden = true;
}

export const formError = () => h('div', { class: 'form-error', role: 'alert', tabindex: '-1', hidden: true });

/**
 * Diálogo nativo (`<dialog>`): foco preso, Esc fecha, foco volta a quem abriu. Folha de baixo no
 * celular (CSS). Devolve a função de fechar.
 */
export function openDialog(
  title: string,
  body: (close: () => void) => (HTMLElement | null)[],
  onClose?: () => void,
): () => void {
  const opener = document.activeElement as HTMLElement | null;
  const titleId = uid('dlg');
  const dlg = h('dialog', { class: 'dialog', 'aria-labelledby': titleId });
  const close = () => dlg.close();
  dlg.addEventListener('close', () => {
    dlg.remove();
    if (!document.querySelector('dialog[open]')) document.body.classList.remove('no-scroll');
    onClose?.();
    opener?.focus?.();
  });
  dlg.append(
    h('div', { class: 'dialog__head' }, h('h2', { id: titleId, class: 'dialog__title' }, title)),
    h('div', { class: 'dialog__body' }, body(close)),
  );
  document.body.append(dlg);
  document.body.classList.add('no-scroll');
  dlg.showModal();
  dlg.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
  return close;
}

/** Pergunta com duas ações de verbo explícito. Resolve true só na ação principal. */
export function confirmDialog(
  title: string,
  text: string,
  yes: string,
  no: string,
  danger = false,
): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    openDialog(
      title,
      (close) => [
        h('p', {}, text),
        h(
          'div',
          { class: 'actions' },
          button(
            yes,
            () => {
              answer = true;
              close();
            },
            danger ? 'danger' : 'primary',
          ),
          button(no, () => close(), 'secondary'),
        ),
      ],
      () => resolve(answer),
    );
  });
}

/** Valor de um campo do formulário pelo `name`. */
export function val(form: HTMLElement, name: string): string {
  const el = form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
    `[name="${name}"]`,
  );
  return el ? el.value : '';
}

export function checked(form: HTMLElement, name: string): boolean {
  return form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.checked === true;
}

export const errMsg = (e: unknown) =>
  e instanceof Error ? e.message.replace(/^ValidationError:\s*/, '') : 'Algo deu errado. Tente de novo.';
