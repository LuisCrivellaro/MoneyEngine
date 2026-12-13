# Calda (b01): estado no fim da Etapa 07 (2026-12-13)

Relatório completo: [ETAPA_07_REPORT.md](../../ETAPA_07_REPORT.md). Produto funcional e aprovado
tecnicamente com ressalvas. **Não validado comercialmente** e nada publicado.

## Como avaliar

```powershell
npm run me -- products build b01-confeitaria
```

```powershell
npm run me -- products serve b01-confeitaria
```

Abrir http://localhost:4173 (no Claude Code, a configuração `calda` em `.claude/launch.json` faz o
mesmo no painel do navegador). Licença de TESTE:
`npm run me -- products license issue b01-confeitaria --buyer teste@example.com --order T1`.

Teste completo no navegador, com capturas, vídeo e axe: `npm run e2e:calda` (Edge instalado).

## Feito e testado

- App (`src/`), página, estilos, ícones, privacidade e termos PRELIMINARES (`public/`).
- Entrega por licença em teste (`packages/commerce/src/fulfillment.ts`) e
  `me products license keygen|issue|revoke`. Chave pública de teste em `src/config.ts`, privada em
  `data/keys/` (fora do git).
- `npm run check`: 258/258. E2E: 14/14 (fluxo completo, backup e restauração, licença adulterada e
  válida, offline, cancelamento, endereços malformados, desktop). axe-core: 0 violações em 25
  verificações (11 telas em claro e escuro, onboarding, termos, privacidade).
- Auditoria independente: aprovado com ressalvas, 0 críticos, 0 altos
  ([docs/etapa07/auditoria.json](../../docs/etapa07/auditoria.json)).
- Demos reais com dados fictícios em [demo/](demo/); base de suporte em [suporte/](suporte/).

## Corrigido na Etapa 07

No navegador: conta do custo por porção que não fechava; lista de canceladas escondida pelo cache;
versão nova sem aviso; painel que cobria campo e botão no celular (agora barra fixa de total);
avisos empilhados; logo invisível no escuro; taxa vazia como "conferida"; contrastes e alvos de
toque; plural; código não canônico; nomes acessíveis diferentes do texto. Da auditoria: A01 a A04,
A06, A07, A09 a A12; A05 parcial. Detalhes em D-039 e D-040.

## Falta (técnico, pequeno)

- Enter dentro dos diálogos não envia o formulário.
- PDF testado só nos testes automáticos (estrutura e texto), não aberto num leitor de PDF.
- A05: trocar o hash do e-mail por HMAC com segredo do servidor de licenças (Etapa 08).

## Decisões do Luis (deixadas para o fim, a pedido dele)

Fase 0 de validação (página, conta na plataforma, rede social, contato com pessoas); regime
tributário e contador; seção 14 de `comercial.md`; os PENDENTE de `public/privacidade.html` e
`public/termos.html` (responsável, CNPJ, hospedagem, suporte, prazo de atualização das taxas,
aparelhos por licença, reembolso, foro, aviso de mudança da política); A08 (licença viaja no
backup); critério de parada da validação (A14); teto diário de IA.
