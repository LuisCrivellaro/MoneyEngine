import { announce, h, mount, registerServiceWorker } from '../../../packages/factory/src/browser/dom.ts';
import { IdbKV, requestPersistence } from '../../../packages/factory/src/browser/idb.ts';
import { type CollectionSpec, type Doc, LocalStore } from '../../../packages/factory/src/store.ts';
import { ValidationError } from '../../../packages/shared/src/errors.ts';

/**
 * Ponto de partida de um produto da fábrica: PWA local-first, dados no IndexedDB do aparelho,
 * validação na entrada, estado vazio, aviso de versão nova. Troque a coleção de exemplo pelas do
 * produto (ver products/b01-confeitaria para um app completo: licença, backup, PDF).
 */

const APP_ID = '__PRODUCT_ID__';
/** Ambiente: 'teste' mostra a faixa "versão de teste"; produção só com aprovação do Luis. */
const ENVIRONMENT: 'teste' | 'producao' = 'teste';

interface Item extends Doc {
  name: string;
}

export const items: CollectionSpec<Item> = {
  name: 'itens',
  validate(raw) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const name = typeof r.name === 'string' ? r.name.trim() : '';
    if (!name || name.length > 80) throw new ValidationError('Escreva um nome com até 80 caracteres.');
    if (typeof r.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(r.id)) throw new ValidationError('id inválido');
    return { id: r.id, name, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '' };
  },
};

async function boot(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) return;
  const store = new LocalStore(new IdbKV(APP_ID), APP_ID);
  await store.open();

  const input = h('input', { id: 'novo', name: 'name', maxlength: 80, autocomplete: 'off' });
  const error = h('p', { class: 'erro', role: 'alert' });
  const list = h('ul', { class: 'lista' });

  const draw = async () => {
    const all = await store.list(items);
    mount(
      list,
      all.length
        ? all.map((it) =>
            h(
              'li',
              {},
              h('span', {}, it.name),
              h(
                'button',
                {
                  type: 'button',
                  'aria-label': `Apagar ${it.name}`,
                  onclick: async () => {
                    await store.remove(items.name, it.id);
                    announce(`${it.name} apagado.`);
                    await draw();
                  },
                },
                'Apagar',
              ),
            ),
          )
        : h('li', { class: 'vazio' }, 'Nada cadastrado ainda.'),
    );
  };

  const form = h(
    'form',
    {
      onsubmit: async (e: Event) => {
        e.preventDefault();
        try {
          await store.put(items, { id: crypto.randomUUID().slice(0, 8), name: input.value });
          input.value = '';
          error.textContent = '';
          await draw();
        } catch (err) {
          error.textContent = err instanceof ValidationError ? err.message : 'Não foi possível salvar.';
        }
      },
    },
    h('label', { for: 'novo' }, 'Novo item'),
    input,
    h('button', { type: 'submit' }, 'Salvar'),
    error,
  );

  mount(
    root,
    ENVIRONMENT === 'teste'
      ? h('p', { class: 'faixa' }, 'Versão de teste local: nada aqui é cobrado nem enviado.')
      : null,
    h('main', { id: 'main' }, h('h1', {}, '__PRODUCT_NAME__'), form, list),
  );
  await draw();
  void registerServiceWorker('./sw.js', (apply) => {
    root.prepend(
      h(
        'p',
        { class: 'faixa', role: 'status' },
        'Nova versão pronta. ',
        h('button', { type: 'button', onclick: apply }, 'Atualizar agora'),
      ),
    );
  });
  void requestPersistence();
}

void boot();
