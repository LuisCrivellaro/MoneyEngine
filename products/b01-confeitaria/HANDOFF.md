# Calda (b01): onde parou (2026-12-13, segunda sessão)

**Como avaliar:** `npm run me -- products build b01-confeitaria` e `npm run me -- products serve b01-confeitaria`, depois abrir http://localhost:4173. No Claude Code, a configuração `calda` em `.claude/launch.json` faz o mesmo no painel do navegador. Licença de teste: `npm run me -- products license issue b01-confeitaria --buyer teste@example.com`.

**Feito e testado:**
- Domínio, serviços e telas (`src/`), página, estilos, ícones PNG, privacidade e termos PRELIMINARES (`public/`).
- Entrega por licença em teste (`packages/commerce/src/fulfillment.ts`) e `me products license keygen|issue|revoke`. Chave pública de teste em `src/config.ts`, privada em `data/keys/` (fora do git).
- Teste no navegador em 360 px e 1280 px: onboarding, insumo, receita, preço por canal, licença (válida, variante não canônica recusada), uso sem internet com o servidor desligado, atualização com aviso, cancelamento de licença chegando ao app instalado.
- axe-core 4.14.1: 0 violações WCAG 2.2 AA em 12 telas e nos termos. `npm run check`: 252/252.

**Corrigido nesta sessão (achado no navegador):** conta do custo por porção não fechava; service worker escondia a lista de canceladas; versão nova sem aviso; painel de custo cobria o campo no celular; avisos empilhados no editor; logo invisível no tema escuro; taxa não preenchida aparecia como "conferida"; contraste do botão de apagar no escuro; alvos de toque pequenos; "30 unidade"; `--version` engolido pela CLI. Detalhes em D-039.

**Falta:**
1. Base de suporte (Customer Success) e demonstrações (capturas e vídeo com dados fictícios rotulados).
2. Auditoria independente (Auditor) do app, dos termos e da página.
3. `ETAPA_07_REPORT.md` (22 seções) e README/ROADMAP.
4. Pequenos: Enter não envia os formulários dos diálogos; o onboarding não foi auditado pelo axe (só as telas depois dele); o PDF foi testado só nos testes automáticos, não aberto no navegador.

**Decisões pendentes do Luis:** fase 0 (página, conta Hotmart, rede social, contato com pessoas), regime tributário, contador, seção 14 de `comercial.md`, os PENDENTES de `public/privacidade.html` e `public/termos.html` (responsável, hospedagem, suporte, prazo de atualização das taxas, aparelhos por licença) e o teto diário de IA.
