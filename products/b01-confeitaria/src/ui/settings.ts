import { download, h, readFileText } from '../../../../packages/factory/src/browser/dom.ts';
import type { Snapshot } from '../../../../packages/factory/src/store.ts';
import { APP_VERSION, ENVIRONMENT, REVOKED_URL, SUPPORT_EMAIL } from '../config.ts';
import { BACKUP_MIN_PASSWORD, LICENSE_MESSAGES } from '../services.ts';
import { applyTheme, type Ctx, header } from './app.ts';
import { dateBr } from './format.ts';
import {
  banner,
  button,
  clearFormErrors,
  confirmDialog,
  errMsg,
  field,
  formError,
  icon,
  openDialog,
  selectField,
  showFormError,
  val,
} from './kit.ts';

const SECTIONS = [
  { id: 'negocio', label: 'Meu negócio', sub: 'Nome e contato que aparecem nos PDFs, tema' },
  { id: 'backup', label: 'Backup', sub: 'Salvar e restaurar seus dados' },
  { id: 'instalar', label: 'Instalar no aparelho', sub: 'Tela inicial e uso sem internet' },
  { id: 'licenca', label: 'Licença', sub: 'Ativar o código da compra' },
  { id: 'sobre', label: 'Sobre e privacidade', sub: 'Versão, dados e apagar tudo' },
];

export function settingsScreen(ctx: Ctx): HTMLElement | Promise<HTMLElement> {
  const sub = ctx.path[0];
  const back = h('p', {}, h('a', { href: '#/ajustes' }, '← Ajustes'));
  if (sub === 'negocio') return h('section', {}, header('Meu negócio'), back, businessForm(ctx));
  if (sub === 'backup') return h('section', {}, header('Backup'), back, backupPanel(ctx));
  if (sub === 'instalar') return h('section', {}, header('Instalar no aparelho'), back, installPanel(ctx));
  if (sub === 'licenca') return h('section', {}, header('Licença'), back, licensePanel(ctx));
  if (sub === 'sobre') return h('section', {}, header('Sobre e privacidade'), back, aboutPanel(ctx));
  const lic = ctx.license.licensed ? 'Licença ativa' : 'Modo demonstração';
  const last = ctx.data.settings.lastBackupAt;
  return h(
    'section',
    {},
    header('Ajustes'),
    h(
      'ul',
      { class: 'list' },
      SECTIONS.map((s) => {
        const extra =
          s.id === 'licenca'
            ? lic
            : s.id === 'backup'
              ? last
                ? `Último: ${dateBr(last)}`
                : 'Nenhum backup ainda'
              : s.id === 'instalar' && ctx.install.standalone
                ? 'Instalado'
                : '';
        return h(
          'li',
          {},
          h(
            'a',
            { href: `#/ajustes/${s.id}`, class: 'row' },
            h(
              'span',
              { class: 'row__main' },
              h('span', { class: 'row__title' }, s.label),
              h('span', { class: 'row__sub' }, s.sub),
            ),
            extra ? h('span', { class: 'row__value' }, extra) : null,
          ),
        );
      }),
    ),
  );
}

function businessForm(ctx: Ctx): HTMLElement {
  const s = ctx.data.settings;
  const form = h(
    'form',
    { class: 'form', novalidate: true },
    formError(),
    field({
      label: 'Nome do negócio',
      name: 'businessName',
      value: s.businessName,
      maxlength: 80,
      help: 'Aparece no topo dos PDFs.',
    }),
    field({
      label: 'Contato (opcional)',
      name: 'contact',
      value: s.contact,
      maxlength: 80,
      help: 'Ex.: WhatsApp ou Instagram. Aparece nos PDFs.',
    }),
    selectField({
      label: 'Tema',
      name: 'theme',
      value: s.theme,
      options: [
        { value: 'auto', label: 'Automático (segue o aparelho)' },
        { value: 'light', label: 'Claro' },
        { value: 'dark', label: 'Escuro' },
      ],
    }),
  );
  const save = async (e?: Event) => {
    e?.preventDefault();
    clearFormErrors(form);
    try {
      const theme = val(form, 'theme') as 'auto' | 'light' | 'dark';
      await ctx.svc.saveSettings({
        businessName: val(form, 'businessName'),
        contact: val(form, 'contact'),
        theme,
      });
      applyTheme(theme);
      ctx.toast('Dados do negócio salvos.');
      await ctx.refresh();
    } catch (err) {
      showFormError(form, errMsg(err));
    }
  };
  form.addEventListener('submit', save);
  return h(
    'div',
    {},
    form,
    h(
      'div',
      { class: 'actions' },
      button('Salvar', () => void save(), 'primary'),
    ),
  );
}

function strength(p: string): { label: string; tone: 'err' | 'warn' | 'ok' } {
  let score = 0;
  if (p.length >= BACKUP_MIN_PASSWORD) score++;
  if (p.length >= 14) score++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) score++;
  if (p.length < BACKUP_MIN_PASSWORD || score <= 1) return { label: 'fraca', tone: 'err' };
  if (score === 2) return { label: 'razoável', tone: 'warn' };
  return { label: 'boa', tone: 'ok' };
}

function backupPanel(ctx: Ctx): HTMLElement {
  const last = ctx.data.settings.lastBackupAt;
  const status = h('div', { role: 'status', 'aria-live': 'polite' });
  return h(
    'div',
    {},
    h('p', { class: 'lead' }, last ? `Último backup: ${dateBr(last)}.` : 'Você ainda não fez backup.'),
    h(
      'p',
      {},
      'Os seus dados ficam só neste aparelho. O backup é um arquivo cifrado com uma senha sua: guarde-o no Google Drive, no e-mail ou no computador.',
    ),
    h(
      'div',
      { class: 'actions' },
      button('Salvar backup agora', () => saveBackupDialog(ctx, status), 'primary'),
      button('Restaurar de um arquivo', () => restoreDialog(ctx, status), 'secondary'),
    ),
    status,
  );
}

function saveBackupDialog(ctx: Ctx, status: HTMLElement): void {
  openDialog('Salvar backup', (close) => {
    const meter = h('p', { class: 'tag', 'aria-live': 'polite' });
    const form = h(
      'form',
      { class: 'form', novalidate: true },
      formError(),
      banner(
        'warn',
        'Se você perder a senha, ninguém consegue abrir o arquivo, nem nós.',
        'Anote a senha em lugar seguro.',
      ),
      field({
        label: 'Senha do backup',
        name: 'pw',
        type: 'password',
        autocomplete: 'new-password',
        help: `Mínimo de ${BACKUP_MIN_PASSWORD} caracteres.`,
      }),
      meter,
      field({ label: 'Repita a senha', name: 'pw2', type: 'password', autocomplete: 'new-password' }),
    );
    form.addEventListener('input', () => {
      const p = val(form, 'pw');
      const st = strength(p);
      meter.className = `tag tag--${st.tone}`;
      meter.replaceChildren(
        icon(st.tone === 'ok' ? 'ok' : 'alerta', 16),
        ` Força da senha: ${p ? st.label : '—'}`,
      );
    });
    const go = async (e?: Event) => {
      e?.preventDefault();
      clearFormErrors(form);
      const pw = val(form, 'pw');
      if (pw.length < BACKUP_MIN_PASSWORD)
        return showFormError(form, `Senha do backup: mínimo de ${BACKUP_MIN_PASSWORD} caracteres`);
      if (pw !== val(form, 'pw2'))
        return showFormError(form, 'Repita a senha: as duas senhas não são iguais');
      close();
      status.replaceChildren(banner('info', 'Cifrando...', 'Isso pode levar alguns segundos.'));
      try {
        const { fileName, json } = await ctx.svc.exportBackup(pw);
        download(fileName, json, 'application/octet-stream');
        await ctx.refresh();
        ctx.toast('Backup salvo.');
      } catch (err) {
        status.replaceChildren(banner('err', 'Não consegui salvar o backup.', errMsg(err), [], 'alert'));
      }
    };
    form.addEventListener('submit', go);
    return [
      form,
      h(
        'div',
        { class: 'actions' },
        button('Salvar backup', () => void go(), 'primary'),
        button('Cancelar', () => close(), 'secondary'),
      ),
    ];
  });
}

function restoreDialog(ctx: Ctx, status: HTMLElement): void {
  openDialog('Restaurar backup', (close) => {
    const fileId = 'backup-file';
    const form = h(
      'form',
      { class: 'form', novalidate: true },
      formError(),
      h(
        'div',
        { class: 'field' },
        h('label', { for: fileId, class: 'field__label' }, 'Arquivo de backup'),
        h('input', {
          id: fileId,
          name: 'file',
          type: 'file',
          class: 'input',
          accept: '.calda,.json,application/json,application/octet-stream',
          'data-label': 'Arquivo de backup',
          'aria-describedby': `${fileId}-err`,
        }),
        h('p', { id: `${fileId}-err`, class: 'field__error', hidden: true }),
      ),
      field({ label: 'Senha do backup', name: 'pw', type: 'password', autocomplete: 'current-password' }),
    );
    const go = async (e?: Event) => {
      e?.preventDefault();
      clearFormErrors(form);
      const file = form.querySelector<HTMLInputElement>('[name="file"]')?.files?.[0];
      if (!file) return showFormError(form, 'Arquivo de backup: escolha o arquivo');
      let snapshot: Snapshot;
      let summary: { ingredients: number; recipes: number; fixedCosts: number; exportedAt: string };
      try {
        const text = await readFileText(file, 20 * 1024 * 1024);
        ({ snapshot, summary } = await ctx.svc.openBackup(text, val(form, 'pw')));
      } catch (err) {
        return showFormError(form, errMsg(err));
      }
      close();
      const when = summary.exportedAt ? ` de ${dateBr(summary.exportedAt)}` : '';
      const ok = await confirmDialog(
        'Substituir os dados atuais?',
        `O backup${when} tem ${summary.ingredients} insumos, ${summary.recipes} receitas e ${summary.fixedCosts} custos fixos. Isto substitui tudo o que está neste aparelho agora.`,
        'Restaurar backup',
        'Cancelar',
        true,
      );
      if (!ok) return;
      try {
        await ctx.svc.restoreSnapshot(snapshot);
        await ctx.refresh();
        ctx.toast('Backup restaurado.');
      } catch (err) {
        status.replaceChildren(
          banner(
            'err',
            'O arquivo está incompleto ou foi alterado. Nada foi apagado.',
            errMsg(err),
            [],
            'alert',
          ),
        );
      }
    };
    form.addEventListener('submit', go);
    return [
      form,
      h(
        'div',
        { class: 'actions' },
        button('Abrir backup', () => void go(), 'primary'),
        button('Cancelar', () => close(), 'secondary'),
      ),
    ];
  });
}

function installPanel(ctx: Ctx): HTMLElement {
  const { install } = ctx;
  const persisted =
    install.persisted === null
      ? null
      : h(
          'p',
          { class: 'tag' },
          install.persisted
            ? 'O navegador prometeu manter os dados.'
            : 'O navegador pode apagar os dados se faltar espaço. Faça backup.',
        );
  if (install.standalone) return h('div', {}, banner('ok', 'Instalado. Continue fazendo backup.'), persisted);
  const prompt = install.prompt;
  return h(
    'div',
    {},
    h(
      'p',
      {},
      'No iPhone, o navegador pode apagar os dados de sites que não foram instalados. Instalando o Calda na tela inicial, os dados ficam mais protegidos. Mesmo assim, faça backup.',
    ),
    prompt
      ? h(
          'div',
          { class: 'actions' },
          button(
            'Instalar na tela inicial',
            async () => {
              await prompt.prompt();
              install.prompt = null;
              await ctx.refresh();
            },
            'primary',
          ),
        )
      : null,
    h('h2', { class: 'section-title' }, 'iPhone (Safari)'),
    h(
      'ol',
      { class: 'steps' },
      h('li', {}, 'Toque em Compartilhar.'),
      h('li', {}, 'Toque em Adicionar à Tela de Início.'),
      h('li', {}, 'Toque em Adicionar.'),
    ),
    h('h2', { class: 'section-title' }, 'Android (Chrome)'),
    h(
      'ol',
      { class: 'steps' },
      h('li', {}, 'Toque no menu (três pontos).'),
      h('li', {}, 'Toque em Instalar app ou Adicionar à tela inicial.'),
    ),
    persisted,
  );
}

export async function fetchRevoked(): Promise<string[] | null> {
  if (!navigator.onLine) return null;
  try {
    const r = await fetch(REVOKED_URL, { cache: 'no-store' });
    if (!r.ok) return null;
    const list = (await r.json()) as unknown;
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : null;
  } catch {
    return null;
  }
}

function licensePanel(ctx: Ctx): HTMLElement {
  const lic = ctx.license;
  const help = SUPPORT_EMAIL
    ? h('p', {}, h('a', { href: `mailto:${SUPPORT_EMAIL}` }, 'Preciso de ajuda'))
    : null;
  if (lic.licensed)
    return h(
      'div',
      {},
      banner(
        'ok',
        'Licença ativa neste aparelho.',
        lic.buyerRef ? `Referência da compra: ${lic.buyerRef}` : undefined,
      ),
      h('p', {}, 'Guarde o e-mail com o código: ele serve para ativar de novo se você trocar de aparelho.'),
      help,
    );
  const form = h(
    'form',
    { class: 'form', novalidate: true },
    formError(),
    lic.unsupported ? banner('err', LICENSE_MESSAGES.navegador as string, undefined, [], 'alert') : null,
    lic.reason
      ? banner('err', LICENSE_MESSAGES[lic.reason] ?? 'Código recusado.', undefined, [], 'alert')
      : null,
    field({
      label: 'Código de licença',
      name: 'token',
      multiline: true,
      help: 'Você recebeu este código por e-mail depois da compra. Cole aqui. Funciona sem internet.',
    }),
  );
  const go = async (e?: Event) => {
    e?.preventDefault();
    clearFormErrors(form);
    const revoked = (await fetchRevoked()) ?? [];
    const r = await ctx.svc.activate(val(form, 'token'), new Set(revoked));
    if (!r.ok) return showFormError(form, `Código de licença: ${r.message}`);
    ctx.toast('Licença ativa.');
    await ctx.refresh();
  };
  form.addEventListener('submit', go);
  return h(
    'div',
    {},
    h(
      'p',
      {},
      'Sem licença o Calda funciona em modo demonstração: até 3 receitas e PDF com a marca "DEMONSTRAÇÃO".',
    ),
    form,
    h(
      'div',
      { class: 'actions' },
      button('Ativar', () => void go(), 'primary'),
    ),
    help,
  );
}

function aboutPanel(ctx: Ctx): HTMLElement {
  return h(
    'div',
    {},
    h('p', {}, `Calda, versão ${APP_VERSION}${ENVIRONMENT === 'teste' ? ' (ambiente de teste)' : ''}.`),
    h(
      'p',
      {},
      'Os seus dados ficam neste aparelho. O Calda não tem login, não envia receitas nem preços para servidor e não usa rastreamento.',
    ),
    h(
      'p',
      {},
      'Com internet, o app só baixa as próprias atualizações e a lista de licenças canceladas (sem enviar dado seu).',
    ),
    h(
      'p',
      {},
      'Calcula com os dados que você informa. Não emite nota fiscal nem calcula imposto. Não afiliado ao iFood.',
    ),
    h(
      'p',
      {},
      h('a', { href: './privacidade.html' }, 'Política de privacidade'),
      ' · ',
      h('a', { href: './termos.html' }, 'Termos de uso'),
    ),
    h('h2', { class: 'section-title' }, 'Apagar tudo'),
    h(
      'p',
      {},
      'Apaga insumos, receitas, custos, taxas, ajustes e a licença deste aparelho. Não dá para desfazer: faça backup antes.',
    ),
    h(
      'div',
      { class: 'actions' },
      button('Apagar todos os dados', () => eraseDialog(ctx), 'danger'),
    ),
  );
}

function eraseDialog(ctx: Ctx): void {
  openDialog('Apagar todos os dados?', (close) => {
    const form = h(
      'form',
      { class: 'form', novalidate: true },
      formError(),
      h('p', {}, 'Isto apaga tudo deste aparelho e não pode ser desfeito.'),
      field({ label: 'Digite APAGAR para confirmar', name: 'confirm', autocomplete: 'off' }),
    );
    const go = async (e?: Event) => {
      e?.preventDefault();
      clearFormErrors(form);
      try {
        await ctx.svc.deleteEverything(val(form, 'confirm'));
        close();
        await ctx.refresh();
        ctx.go('#/receitas');
      } catch (err) {
        showFormError(form, `Digite APAGAR para confirmar: ${errMsg(err)}`);
      }
    };
    form.addEventListener('submit', go);
    return [
      form,
      h(
        'div',
        { class: 'actions' },
        button('Apagar tudo', () => void go(), 'danger'),
        button('Manter meus dados', () => close(), 'secondary'),
      ),
    ];
  });
}
