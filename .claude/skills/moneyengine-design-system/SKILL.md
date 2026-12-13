---
name: moneyengine-design-system
description: Direção de design do MoneyEngine para produtos e páginas de vendas — UI/UX, design system, responsividade, acessibilidade, tipografia, landing pages, SaaS, dashboards, microinterações, animação, conversão, identidade visual e componentes reutilizáveis, com biblioteca de referências e regras de licença. Use em tarefas design.ui, design.brand, design.sales_page e design.dashboard.
---

# Design do MoneyEngine

Meta: parecer produto profissional e vender, sem cara de template genérico e sem risco de licença.

## Processo

1. **Brief:** público, promessa, sensação desejada (3 adjetivos), plataforma, restrições. Leia a copy aprovada antes de desenhar a página.
2. **Direção:** escolha 1 direção visual clara (skill `frontend-design`); para paleta, tipografia e estilo por tipo de produto, consulte `ui-ux-pro-max` (busca local: `python .claude/skills/ui-ux-pro-max/scripts/search.py "<consulta>" --domain style|color|typography|ux`).
3. **Tokens primeiro:** cores (com contraste AA), escala tipográfica, espaçamentos (múltiplos de 4/8), raios, sombras, movimento. Componentes só usam tokens.
4. **Componentes:** shadcn/ui como base (MIT, código no projeto). Um sistema por produto; não misture bibliotecas de estilos diferentes na mesma tela.
5. **Revisão:** skill `web-design-guidelines`, `npm run me -- audit a11y --html <arquivo>` (zero violações sérias ou críticas) e captura em 375 px e 1440 px (`npm run me -- browse <url> --screenshot ...`).

## Página de vendas (foco em conversão)

Acima da dobra: promessa + prova + CTA visível em 375 px. Um CTA principal repetido, hierarquia de leitura em F/Z, seções com respiro, preço claro, garantia perto do CTA, FAQ, rodapé com dados legais. Skill `cro` para diagnóstico.

## SaaS e dashboards

Estado vazio que ensina, carregamento com esqueleto, erros que dizem o que fazer, números com unidade e período, gráficos simples (barra/linha), densidade adequada, navegação previsível, teclado e foco visíveis.

## Movimento

Microinterações de 150–250 ms com propósito (feedback, continuidade); respeite `prefers-reduced-motion`; nada de animação que atrasa o conteúdo. Motion (núcleo MIT) quando CSS não bastar.

## Biblioteca de referências e licenças

| Fonte | Uso | Licença | Regra |
|---|---|---|---|
| ui.shadcn.com | base de componentes | MIT | padrão do projeto |
| uiverse.io | elementos CSS/Tailwind | MIT | crédito opcional |
| 21st.dev | componentes React | por componente (maioria MIT) | conferir a página do componente; sem licença explícita, não usar |
| reactbits.dev | componentes animados | MIT + Commons Clause | ok em produto; **proibido** vender/redistribuir o componente (nada de kit ou template vendido com ele) |
| framer.com/marketplace | inspiração | termos da comunidade Framer | tratar como restrito ao Framer; não portar para código |
| motion.dev | animação | MIT (núcleo); Motion+ pago | Motion+ só com aprovação |
| fonts.google.com | fontes | OFL/Apache | **hospedar no próprio servidor** (CDN do Google envia IP do visitante) |
| fontshare.com | fontes | ITF FFL (algumas OFL) | uso comercial ok e self-host; proibido modificar/subset, redistribuir em template vendido ou oferecer como opção em editor SaaS |
| Lucide / Heroicons | ícones | ISC / MIT | manter aviso de licença |
| microkit.design | — | domínio inexistente em 2026-12-13 | não usar até o Luis confirmar a URL |

Registre em cada entrega: ativo, URL, licença e data da consulta. Ativo sem licença explícita não entra.

## Evitar

Gradiente roxo genérico em tudo, cartões idênticos em grade infinita, ícone decorativo sem função, texto cinza-claro sem contraste, carrossel automático, pop-up imediato, animação em tudo, mistura de 3 famílias tipográficas.

Biblioteca no cofre: nota "Referencias de Design" (`12 - AI Library`).
