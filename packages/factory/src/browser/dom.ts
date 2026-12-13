/**
 * Ajudantes mínimos de DOM para os produtos da fábrica, sem framework. Texto sempre entra como
 * `textContent` (nunca `innerHTML`), o que fecha a porta para XSS com dado do usuário.
 */

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined | EventListener>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = String(v);
    else if (k === 'value' && 'value' in el) (el as HTMLInputElement).value = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return el;
}

/** Troca o conteúdo do elemento. */
export function mount(target: Element, ...nodes: (Child | Child[])[]): void {
  target.replaceChildren();
  for (const n of nodes.flat()) {
    if (n === null || n === undefined || n === false) continue;
    target.append(typeof n === 'string' || typeof n === 'number' ? document.createTextNode(String(n)) : n);
  }
}

/** Baixa bytes ou texto como arquivo (backup, PDF). */
export function download(fileName: string, data: Uint8Array | string, type: string): void {
  const blob = new Blob([typeof data === 'string' ? data : new Uint8Array(data)], { type });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: fileName });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Lê um arquivo escolhido pelo usuário como texto, com limite de tamanho. */
export function readFileText(file: File, maxBytes: number): Promise<string> {
  if (file.size > maxBytes) return Promise.reject(new Error('Arquivo grande demais.'));
  return file.text();
}

/** Anúncio para leitores de tela (região aria-live única). */
export function announce(message: string): void {
  let live = document.getElementById('sr-live');
  if (!live) {
    live = h('div', { id: 'sr-live', class: 'sr-only', 'aria-live': 'polite', role: 'status' });
    document.body.append(live);
  }
  live.textContent = '';
  setTimeout(() => {
    if (live) live.textContent = message;
  }, 50);
}

/**
 * Registra o service worker gerado pelo build. Falha em silêncio fora de HTTPS/localhost.
 * Com `onUpdate`, avisa quando uma versão nova já está baixada e esperando; `apply()` troca
 * para ela e recarrega a página. Sem chamar `apply`, a versão nova entra quando o app fechar.
 */
export async function registerServiceWorker(
  path = './sw.js',
  onUpdate?: (apply: () => void) => void,
): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  try {
    const sw = navigator.serviceWorker;
    const reg = await sw.register(path);
    if (!onUpdate) return;
    const offer = (worker: ServiceWorker) =>
      onUpdate(() => {
        sw.addEventListener('controllerchange', () => location.reload(), { once: true });
        worker.postMessage('skip-waiting');
      });
    // Só é "atualização" se já havia uma versão controlando a página (não na primeira instalação).
    if (reg.waiting && sw.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && sw.controller) offer(worker);
      });
    });
  } catch {
    // sem service worker o app funciona, só não fica disponível offline
  }
}
