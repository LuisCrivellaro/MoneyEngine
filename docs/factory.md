# Fábrica de produtos (`packages/factory`)

Componentes reutilizáveis para produtos digitais local-first vendidos por checkout (Etapa 07). Decisão em [DECISIONS.md](../DECISIONS.md) D-037. Sem dependências e sem DOM: o mesmo código roda no navegador (compilado com `tsc`) e nos testes do Node.

| Módulo | Para quê | Arquivo |
|---|---|---|
| Dinheiro | centavos, pontos-base, leitura de "R$ 1.234,56", preço que cobre taxas e margem (`priceFor`), margem de um preço (`marginAt`) | `money.ts` |
| Tabela de taxas | taxas versionadas por vigência e faixa de preço, sempre com fonte e data da coleta (`rateAt`, `rateAgeDays`) | `rates.ts` |
| Armazenamento local | coleções validadas sobre IndexedDB (ou memória), esquema com versão e migrações, restauração que valida tudo antes de apagar | `store.ts` |
| Backup cifrado | PBKDF2-SHA-256 (600 mil iterações) + AES-GCM; cabeçalho autenticado; backup de outro produto é recusado | `backup.ts` |
| Licença | Ed25519: o servidor assina, o app confere offline; sem dado pessoal (só `buyerRef`); revogação por lista | `license.ts` |
| PDF | gerador mínimo (Helvetica, WinAnsi com acentos), relatório com tabela e quebra de página | `pdf.ts` |
| i18n | dicionários com idioma base, plural, moeda e data por `Intl`; lista de traduções faltando | `i18n.ts` |
| PWA | manifesto instalável; service worker com cache versionado e troca atômica; arquivos do app pelo cache, pedido com `cache: 'no-store'` pela rede (cache só sem internet); plano dos ícones PNG a partir do SVG (`iconJobs`) | `pwa.ts` |
| Navegador | `h`/`mount`, aviso para leitor de tela, `registerServiceWorker(path, onUpdate)` que avisa quando há versão nova baixada e aplica com um clique, IndexedDB | `browser/dom.ts`, `browser/idb.ts` (só navegador, `tsconfig.browser.json`) |
| Servidor local | serve o `dist/` em 127.0.0.1 para avaliar (offline e instalação exigem localhost); não sai da pasta, não lista diretórios | `serve-static.ts` |

**Build do produto:** `npm run me -- products build <slug>` segue os imports de `products/<slug>/src/main.ts`, tira os tipos com o próprio Node (`stripTypeScriptTypes`, sem bundler), copia `public/` e, se `product.json` tiver `pwa`, gera manifesto e service worker. Saída em `products/<slug>/dist/` (fora do git). Import de `node:` ou de pacote npm é recusado: o app roda só no navegador. Código em `build-static.ts` (só Node, fora do índice). `product.json` → `build.copy` copia arquivos de outras pastas do produto (ex.: `design/tokens.css`) sem duplicá-los no repositório.

**Novo produto:** `npm run me -- products new <slug> --name "Nome"` copia `products/_template`, que já é um PWA mínimo da fábrica (coleção de exemplo com validação, estado vazio, aviso de versão, faixa "versão de teste"), e troca `__PRODUCT_ID__`, `__PRODUCT_NAME__` e `__SHORT_NAME__` em `product.json`, `README.md`, `src/main.ts`, `public/index.html` e `design/icon.svg`. O nome é validado (letras, números, espaço e `. , : ( ) -`) porque entra em JSON, HTML, SVG e código. Depois: `me products icons <slug>`, `me products build <slug>`, `me products serve <slug>`. O build recusa manifesto que aponta para ícone ausente.

**Teste no navegador:** cada produto pode ter um E2E em `test/e2e/*.e2e.ts`, fora do `npm test` (precisa do Edge). Modelo: `npm run e2e:calda`, que faz o build, serve, percorre o app, roda o axe-core nas telas e grava capturas e vídeo em `demo/` (D-040).

**Outros comandos do produto:**

- `me products icons <slug>`: gera os PNGs do manifesto a partir de `design/icon.svg` (Edge sem janela). SVG com script ou referência externa é recusado.
- `me products serve <slug> [--port 4173]`: serve o build em `http://localhost:4173` para avaliar. No Claude Code, a configuração `calda` em `.claude/launch.json` abre o mesmo no painel do navegador.
- `me products license keygen|issue|revoke <slug>`: chaves e códigos de TESTE (privada em `data/keys/`, fora do git). `revoke` grava `public/revoked.json`, que entra no próximo build.

**Atualização do app instalado:** a versão nova fica esperando até a cliente tocar em "Atualizar agora" (aviso que o app mostra sem redesenhar a tela, com confirmação se houver edição não salva) ou fechar o app. A lista de licenças canceladas é pedida com `cache: 'no-store'`, vai à rede mesmo com o app em cache e fica fora do pré-cache do service worker; o app une a lista nova à guardada, então uma cópia velha nunca desfaz um cancelamento (D-040).

Do lado do servidor (Worker de licença), o webhook da Hotmart é tratado por `packages/commerce/src/hotmart.ts`: formato 2.0.0 conferido na documentação oficial em 2026-12-13, token no cabeçalho `X-HOTMART-HOTTOK` comparado em tempo constante, e-mail do comprador convertido em sha256 na entrada, eventos sem efeito (boleto impresso, atraso, expiração, fim da garantia) ignorados sem erro. O evento normalizado segue para `CommerceEventStore` (deduplicação) e `planCommerceEvent` (liberar ou revogar acesso).

## Fluxo de venda e acesso (quando o Luis aprovar conta e checkout)

1. Compra aprovada na Hotmart → webhook → `parseHotmartWebhook` → deduplicação → licença assinada (`signLicense`) entregue por e-mail da própria Hotmart ou página de obrigado.
2. O cliente cola a licença no app → `verifyLicense` offline com a chave pública embutida.
3. Reembolso ou chargeback → `purchase.refunded/chargeback` → `packages/commerce/src/fulfillment.ts` põe o id da licença na lista de revogação, que o app consulta quando está online. Testado de ponta a ponta no navegador em 2026-12-13 (ambiente de teste): código cancelado → app instalado volta ao modo demonstração, dados preservados.

Nada disso está ligado: a integração Hotmart segue `pending` em `packages/integrations/src/registry.ts`. Conta, chave privada e domínio dependem do Luis.

## Limites conhecidos

- Ed25519 no WebCrypto exige navegadores recentes (Chrome 137+, Safari 17+, Firefox 129+). Em navegador antigo, o app mostra aviso em vez de liberar.
- O PDF não embute fontes nem imagens; para assinatura desenhada, o produto troca por uma biblioteca de licença permissiva (pdf-lib, MIT, conferir antes).
- A licença só aceita base64url canônico: cada código tem um único texto válido.
- O backup recusa, antes de derivar a chave, arquivo com mais de 5 milhões de iterações de PBKDF2 ou com salt e iv de tamanho errado (arquivo adulterado não trava a aba).
- Safari no iOS pode apagar dados de sites não instalados: o produto pede para instalar o PWA e lembra o backup.
