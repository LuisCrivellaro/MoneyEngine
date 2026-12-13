// Tracking primário das páginas de vendas: sem cookie, sem armazenamento e sem dado pessoal.
// Conta visualização e clique no botão; repassa as UTMs da URL para o link do checkout.
// Pixels de terceiros (Meta, Google) ficam desligados até a Etapa 09 e, quando ligados,
// só depois do consentimento (ver docs/sales.md).
(() => {
  const body = document.body;
  const product = body.dataset.product;
  const offer = body.dataset.offer;
  const params = new URLSearchParams(location.search);
  const utm = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
    const v = params.get(k);
    if (v && /^[\w.-]{1,100}$/.test(v)) utm[k] = v;
  }
  const page = crypto.randomUUID();
  const send = (name, extra) => {
    const data = JSON.stringify({ id: `${page}:${name}:${extra || ''}`, name, product, offer, utm });
    if (!navigator.sendBeacon?.('/t', new Blob([data], { type: 'application/json' })))
      fetch('/t', {
        method: 'POST',
        body: data,
        headers: { 'content-type': 'application/json' },
        keepalive: true,
      }).catch(() => {});
  };
  for (const a of document.querySelectorAll('a[data-cta]')) {
    const url = new URL(a.getAttribute('href'), location.href);
    for (const [k, v] of Object.entries(utm)) url.searchParams.set(k, v);
    a.setAttribute('href', url.pathname + url.search);
    a.addEventListener('click', () => send('cta_click', a.dataset.cta));
  }
  send('page_view', '');
})();
