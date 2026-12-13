import { announce, h, mount } from '../../../../packages/factory/src/browser/dom.ts';
import { ENVIRONMENT } from '../config.ts';
import { backupDue } from '../domain/calc.ts';
import type { AppData, AppService, LicenseState } from '../services.ts';
import { banner, button, confirmDialog, icon } from './kit.ts';

/** Contexto que cada tela recebe: dados atuais, serviço e navegação. */
export interface Ctx {
  svc: AppService;
  data: AppData;
  license: LicenseState;
  today: string;
  now: () => Date;
  install: InstallState;
  /** Recarrega os dados e redesenha a tela atual. */
  refresh(): Promise<void>;
  go(hash: string): void;
  toast(message: string): void;
  /** A tela marca alteração não salva (pergunta antes de sair). */
  setDirty(dirty: boolean): void;
  params: URLSearchParams;
  /** Partes da rota depois do destino: "#/receitas/abc" -> ["abc"]. */
  path: string[];
}

export interface InstallState {
  /** Evento guardado do navegador (Chrome/Android/desktop) para pedir instalação. */
  prompt: (Event & { prompt(): Promise<void> }) | null;
  standalone: boolean;
  persisted: boolean | null;
}

export type Screen = (ctx: Ctx) => HTMLElement | Promise<HTMLElement>;

const NAV = [
  { id: 'receitas', label: 'Receitas' },
  { id: 'insumos', label: 'Insumos' },
  { id: 'precos', label: 'Preços' },
  { id: 'custos', label: 'Custos' },
  { id: 'ajustes', label: 'Ajustes' },
] as const;

export class App {
  private readonly root: HTMLElement;
  private readonly svc: AppService;
  private readonly screens: Record<string, Screen>;
  private readonly onboarding: Screen;
  private data!: AppData;
  private license: LicenseState = { licensed: false };
  private dirty = false;
  private lastHash = '';
  private ignoreNextHash = false;
  private toastTimer = 0;
  private applyUpdate: (() => void) | null = null;
  readonly install: InstallState = { prompt: null, standalone: false, persisted: null };

  constructor(root: HTMLElement, svc: AppService, screens: Record<string, Screen>, onboarding: Screen) {
    this.root = root;
    this.svc = svc;
    this.screens = screens;
    this.onboarding = onboarding;
  }

  async start(): Promise<void> {
    await this.svc.init();
    await this.reload();
    window.addEventListener('hashchange', () => void this.onHash());
    window.addEventListener('beforeunload', (e) => {
      if (this.dirty) e.preventDefault();
    });
    if (!location.hash) history.replaceState(null, '', '#/receitas');
    this.lastHash = location.hash;
    await this.render();
  }

  async reload(): Promise<void> {
    this.data = await this.svc.load();
    this.license = await this.svc.licenseState();
    applyTheme(this.data.settings.theme);
  }

  private async onHash(): Promise<void> {
    if (this.ignoreNextHash) {
      this.ignoreNextHash = false;
      return;
    }
    if (this.dirty) {
      const leave = await confirmDialog(
        'Sair sem salvar?',
        'Você mudou esta tela e ainda não salvou. Se sair agora, as mudanças se perdem.',
        'Sair sem salvar',
        'Continuar editando',
      );
      if (!leave) {
        this.ignoreNextHash = true;
        history.replaceState(null, '', this.lastHash);
        return;
      }
      this.dirty = false;
    }
    this.lastHash = location.hash;
    await this.render();
    document.getElementById('main')?.focus();
  }

  private route(): { id: string; path: string[]; params: URLSearchParams } {
    const raw = location.hash.replace(/^#\/?/, '');
    const [p = '', q = ''] = raw.split('?');
    let parts: string[];
    try {
      parts = p.split('/').filter(Boolean).map(decodeURIComponent);
    } catch {
      parts = []; // "%E0" e afins: endereço inválido volta para a tela inicial
    }
    // Object.hasOwn: "#/constructor" não pode casar com propriedade herdada de Object.
    const id = parts[0] && Object.hasOwn(this.screens, parts[0]) ? parts[0] : 'receitas';
    return { id, path: parts.slice(1), params: new URLSearchParams(q) };
  }

  private ctx(path: string[], params: URLSearchParams): Ctx {
    return {
      svc: this.svc,
      data: this.data,
      license: this.license,
      today: this.svc.today(),
      now: () => new Date(),
      install: this.install,
      refresh: async () => {
        await this.reload();
        await this.render();
      },
      go: (hash) => {
        if (location.hash === hash) void this.render();
        else location.hash = hash;
      },
      toast: (m) => this.toast(m),
      setDirty: (d) => {
        this.dirty = d;
      },
      params,
      path,
    };
  }

  async render(): Promise<void> {
    const { id, path, params } = this.route();
    const ctx = this.ctx(path, params);
    if (!this.data.settings.onboarded) {
      mount(
        this.root,
        h('main', { id: 'main', class: 'onboarding', tabindex: '-1' }, await this.onboarding(ctx)),
      );
      return;
    }
    const screen = this.screens[id] as Screen;
    let content: HTMLElement;
    try {
      content = await screen(ctx);
    } catch (e) {
      content = errorState(e);
    }
    mount(
      this.root,
      h('a', { href: '#main', class: 'skip' }, 'Pular para o conteúdo'),
      ENVIRONMENT === 'teste'
        ? h('p', { class: 'env-tag' }, 'Versão de teste local: nada aqui é cobrado nem enviado.')
        : null,
      h(
        'div',
        { class: 'shell' },
        this.nav(id),
        h('main', { id: 'main', class: 'main', tabindex: '-1' }, this.topBanners(id, ctx), content),
      ),
      h('div', { class: 'toast', role: 'status', 'aria-live': 'polite', hidden: true }),
    );
    document.title = `${NAV.find((n) => n.id === id)?.label ?? 'Calda'} · Calda`;
  }

  private nav(current: string): HTMLElement {
    return h(
      'nav',
      { class: 'nav', 'aria-label': 'Principal' },
      h(
        'ul',
        {},
        ...NAV.map((n) =>
          h(
            'li',
            {},
            h(
              'a',
              { href: `#/${n.id}`, class: 'nav__item', 'aria-current': n.id === current ? 'page' : null },
              icon(n.id),
              h('span', {}, n.label),
            ),
          ),
        ),
      ),
    );
  }

  /** Avisos do topo: lembrete de backup, convite para instalar e modo demonstração. */
  private topBanners(id: string, ctx: Ctx): HTMLElement | null {
    if (this.applyUpdate) return h('div', { class: 'banners' }, this.updateBanner());
    // Só nas listas (não no editor) e um aviso por vez: no celular, vários avisos empurram o conteúdo para baixo.
    if ((id !== 'receitas' && id !== 'ajustes') || ctx.path.length > 0) return null;
    const s = this.data.settings;
    const out: HTMLElement[] = [];
    const hasData = this.data.recipes.length + this.data.ingredients.length > 0;
    if (backupDue(s.lastBackupAt, hasData, new Date(), s.backupSnoozeUntil)) {
      const days = s.lastBackupAt ? Math.floor((Date.now() - Date.parse(s.lastBackupAt)) / 86_400_000) : null;
      out.push(
        banner(
          'warn',
          days === null ? 'Você ainda não fez backup.' : `Faz ${days} dias desde o último backup.`,
          'Os dados ficam só neste aparelho. Um backup protege contra perda do celular ou limpeza do navegador.',
          [
            button('Salvar agora', () => ctx.go('#/ajustes/backup'), 'primary'),
            button(
              'Lembrar depois',
              async () => {
                await this.svc.saveSettings({
                  backupSnoozeUntil: new Date(Date.now() + 7 * 86_400_000).toISOString(),
                });
                await ctx.refresh();
              },
              'text',
            ),
          ],
        ),
      );
    }
    if (!out.length && id === 'receitas' && !this.install.standalone && s.installDismissals < 3) {
      out.push(
        banner(
          'info',
          'Instale o Calda na tela inicial.',
          'Os dados ficam mais protegidos e o app abre sem internet.',
          [
            button('Como instalar', () => ctx.go('#/ajustes/instalar'), 'secondary'),
            button(
              'Agora não',
              async () => {
                await this.svc.saveSettings({ installDismissals: s.installDismissals + 1 });
                await ctx.refresh();
              },
              'text',
            ),
          ],
        ),
      );
    }
    return out.length ? h('div', { class: 'banners' }, out) : null;
  }

  /** Versão nova baixada pelo service worker: mostra o aviso sem redesenhar a tela (não perde edição). */
  offerUpdate(apply: () => void): void {
    this.applyUpdate = apply;
    const main = this.root.querySelector('main.main');
    if (main && !main.querySelector('.banner--update')) main.prepend(this.updateBanner());
  }

  private updateBanner(): HTMLElement {
    const b = banner(
      'info',
      'Nova versão do Calda pronta.',
      'Atualizar leva um segundo. Seus dados continuam aqui.',
      [
        button(
          'Atualizar agora',
          async () => {
            if (this.dirty) {
              const ok = await confirmDialog(
                'Atualizar sem salvar?',
                'Você mudou esta tela e ainda não salvou. Ao atualizar, as mudanças se perdem.',
                'Atualizar',
                'Continuar editando',
              );
              if (!ok) return;
              this.dirty = false;
            }
            this.applyUpdate?.();
          },
          'primary',
        ),
      ],
    );
    b.classList.add('banner--update');
    return b;
  }

  toast(message: string): void {
    const t = this.root.querySelector<HTMLElement>('.toast');
    announce(message);
    if (!t) return;
    t.textContent = message;
    t.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      t.hidden = true;
    }, 6000);
  }
}

export function applyTheme(theme: 'auto' | 'light' | 'dark'): void {
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

export function errorState(e: unknown): HTMLElement {
  console.error(e);
  return h(
    'div',
    { class: 'empty' },
    icon('alerta', 32),
    h('p', { class: 'empty__title' }, 'Não consegui abrir os dados deste aparelho.'),
    h('p', { class: 'empty__text' }, 'Feche outras abas do Calda e tente de novo.'),
    button('Tentar de novo', () => location.reload(), 'primary'),
  );
}

/** Cabeçalho de tela: título em serifa e ação principal opcional. */
export function header(title: string, action?: HTMLElement | null, sub?: string): HTMLElement {
  return h(
    'header',
    { class: 'screen-head' },
    h('div', {}, h('h1', {}, title), sub ? h('p', { class: 'screen-head__sub' }, sub) : null),
    action ?? null,
  );
}
