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
| PWA | manifesto instalável e service worker com cache versionado e troca atômica | `pwa.ts` |

**Build do produto:** `npm run me -- products build <slug>` segue os imports de `products/<slug>/src/main.ts`, tira os tipos com o próprio Node (`stripTypeScriptTypes`, sem bundler), copia `public/` e, se `product.json` tiver `pwa`, gera manifesto e service worker. Saída em `products/<slug>/dist/` (fora do git). Import de `node:` ou de pacote npm é recusado: o app roda só no navegador. Código em `build-static.ts` (só Node, fora do índice).

Do lado do servidor (Worker de licença), o webhook da Hotmart é tratado por `packages/commerce/src/hotmart.ts`: formato 2.0.0 conferido na documentação oficial em 2026-12-13, token no cabeçalho `X-HOTMART-HOTTOK` comparado em tempo constante, e-mail do comprador convertido em sha256 na entrada, eventos sem efeito (boleto impresso, atraso, expiração, fim da garantia) ignorados sem erro. O evento normalizado segue para `CommerceEventStore` (deduplicação) e `planCommerceEvent` (liberar ou revogar acesso).

## Fluxo de venda e acesso (quando o Luis aprovar conta e checkout)

1. Compra aprovada na Hotmart → webhook → `parseHotmartWebhook` → deduplicação → licença assinada (`signLicense`) entregue por e-mail da própria Hotmart ou página de obrigado.
2. O cliente cola a licença no app → `verifyLicense` offline com a chave pública embutida.
3. Reembolso ou chargeback → `purchase.refunded/chargeback` → id da licença entra na lista de revogação, que o app consulta quando está online.

Nada disso está ligado: a integração Hotmart segue `pending` em `packages/integrations/src/registry.ts`. Conta, chave privada e domínio dependem do Luis.

## Limites conhecidos

- Ed25519 no WebCrypto exige navegadores recentes (Chrome 137+, Safari 17+, Firefox 129+). Em navegador antigo, o app mostra aviso em vez de liberar.
- O PDF não embute fontes nem imagens; para assinatura desenhada, o produto troca por uma biblioteca de licença permissiva (pdf-lib, MIT, conferir antes).
- Safari no iOS pode apagar dados de sites não instalados: o produto pede para instalar o PWA e lembra o backup.
