import { h, mount, registerServiceWorker } from '../../../packages/factory/src/browser/dom.ts';
import { IdbKV, requestPersistence } from '../../../packages/factory/src/browser/idb.ts';
import { LocalStore } from '../../../packages/factory/src/store.ts';
import { LICENSE_PUBLIC_KEY } from './config.ts';
import { APP_ID } from './domain/model.ts';
import { AppService } from './services.ts';
import { App, errorState } from './ui/app.ts';
import { costsScreen } from './ui/costs.ts';
import { ingredientsScreen } from './ui/ingredients.ts';
import { onboardingScreen } from './ui/onboarding.ts';
import { pricesScreen } from './ui/prices.ts';
import { recipesScreen } from './ui/recipes.ts';
import { fetchRevoked, settingsScreen } from './ui/settings.ts';

/** Entrada do app no navegador: abre o IndexedDB, desenha as telas e liga o modo offline. */
async function boot(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) return;
  if (!('indexedDB' in window)) {
    mount(
      root,
      h(
        'p',
        { class: 'empty' },
        'Este navegador não guarda dados no aparelho. Atualize o navegador ou use outro.',
      ),
    );
    return;
  }
  const svc = new AppService(new LocalStore(new IdbKV(APP_ID), APP_ID), LICENSE_PUBLIC_KEY);
  const app = new App(
    root,
    svc,
    {
      receitas: recipesScreen,
      insumos: ingredientsScreen,
      precos: pricesScreen,
      custos: costsScreen,
      ajustes: settingsScreen,
    },
    onboardingScreen,
  );
  app.install.standalone =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    app.install.prompt = e as Event & { prompt(): Promise<void> };
  });
  window.addEventListener('appinstalled', () => {
    app.install.standalone = true;
    app.install.prompt = null;
  });
  try {
    await app.start();
  } catch (e) {
    mount(root, errorState(e));
    return;
  }
  void registerServiceWorker('./sw.js', (apply) => app.offerUpdate(apply));
  requestPersistence().then((p) => {
    app.install.persisted = p;
  });
  // Com internet e licença ativa, atualiza a lista de códigos cancelados (sem enviar dado nenhum).
  if ((await svc.licenseState()).licensed) {
    const list = await fetchRevoked();
    if (list) {
      const st = await svc.updateRevocations(list);
      if (!st.licensed) await app.reload().then(() => app.render());
    }
  }
}

void boot();
