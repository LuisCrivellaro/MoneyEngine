# Etapa 07: primeiro produto (Calda, b01) e fábrica de produtos

Data: 2026-12-13. Estado: **produto funcional, aprovado tecnicamente com ressalvas, preparado para
comercialização e NÃO validado comercialmente.** Não houve venda, publicação, conta criada, anúncio
nem mensagem a cliente. Checkout, pagamento real, entrega automática e hospedagem continuam
pendentes, então a operação **não está em produção**.

FATO = medido ou lido em fonte com data. HIPÓTESE = não testado.

## 1. Produto selecionado

**Calda** (identificador `b01-confeitaria`): app de precificação e ficha técnica para quem vende
doces e salgados. Escolhido pelo Luis (D-038) entre os finalistas da Etapa 06, como experimento de
validação de baixo custo. A b04 (documentos para beleza e saúde) fica como segunda opção.

## 2. Justificativa comercial

- Testar a hipótese que mais ameaça o produto ("a confeiteira paga ou fica no grátis?") custa perto
  de zero e responde em cerca de 3 semanas, sem dado sensível nem revisão jurídica paga.
- Proposta de valor: custo de cada receita e preço mínimo em cada canal, com a taxa **dividindo** e
  não somando, sem mensalidade e sem entregar os dados a ninguém.
- Diferenciais reais: vários canais na mesma tela, taxas com data e fonte, pagamento único, dados no
  aparelho, orçamento em PDF, backup cifrado. **Não** é diferencial: a fórmula (o iFood ensina e dá
  planilha grátis).

## 3. Evidências de demanda

Da Etapa 06 ([ETAPA_06_REPORT.md](ETAPA_06_REPORT.md), `docs/etapa06/fase-c/b01.json`), todas FATO
lidas em 2026-12-13: planilha PreçoFácil a R$ 97 com 146 avaliações de compradores (a mais recente
visível de jan/2025); apps pagos (Apreço R$ 39,90/mês; Lucro na Confeitaria R$ 20,90/mês, com
queixas de perda de dados); cerca de 580 anúncios ativos na Meta para "precificação confeitaria".
**Contra:** calculadora, planilha de precificação e ficha técnica grátis do iFood; 17 apps no Google
Play; planilhas a R$ 8,99. Diferenciação avaliada em 2/5 pela auditoria.

## 4. Status da validação comercial

**Não validado.** Zero pré-vendas, zero entrevistas, zero visitas. O critério continua: escalar ou
investir em aquisição só com **≥ 5 pré-vendas pagas** no orgânico. A fase 0 (página, conta na
plataforma, rede social, contato com pessoas) depende de aprovação do Luis. O app pronto serve de
demonstração real para essa fase.

## 5. Identidade visual

Marca própria, sem rosto ([products/b01-confeitaria/design/brand.md](products/b01-confeitaria/design/brand.md)):
nome "Calda" (gota como símbolo), paleta papel de receita (`#fbf6ee`), cacau (`#3b2418`) e framboesa
(`#a3213f`, 6,9:1 de contraste), serifa clássica nos títulos e fonte do sistema no texto, números
tabulares, cartões de preço com "picote". Tema claro e escuro, ambos medidos. INPI **não**
verificado (a busca exige sessão): HIPÓTESE de marca até a checagem.

## 6. Arquitetura utilizada

PWA local-first, sem servidor de dados:
- TypeScript estrito, sem framework e sem dependência de produção; o build (`me products build`)
  remove os tipos com `stripTypeScriptTypes` do Node 24 e copia módulos `.js`, sem bundler.
- Dados no IndexedDB do aparelho (`LocalStore` com migrações); backup em arquivo cifrado.
- Service worker: cache primeiro para o app, rede primeiro para pedidos `no-store` (lista de
  cancelamentos), aviso de versão nova.
- Licença offline: código assinado com Ed25519, verificado no aparelho; cancelamento por lista
  pública `revoked.json` (sem enviar dado da cliente).
- Camadas: `domain/` (cálculo puro, testado), `services.ts` (regras e armazenamento), `ui/` (telas,
  texto sempre por `textContent`), `config.ts` (só a chave pública).

## 7. Funcionalidades implementadas

Insumos com conversão de unidade (kg, g, L, ml, unidade, dúzia); ficha técnica com perda, mão de
obra, custos fixos rateados e embalagem, com o custo por unidade igual à soma das quatro partes;
custos fixos e valor da hora; preço por canal com taxa %, taxa fixa **por pedido**, imposto e margem,
com a conta visível; canais editáveis (marketplace desligado por padrão, com fonte e data);
orçamento e cardápio em PDF; backup cifrado (PBKDF2 600 mil + AES-GCM) e restauração com resumo;
lembrete de backup; licença com modo demonstração (3 receitas, PDF marcado); instalação guiada;
tema; apagar tudo com confirmação; funciona sem internet; aviso de versão nova; termos e política de
privacidade **preliminares**.

## 8. Tecnologias utilizadas

Node 24 (TypeScript direto), `node:test`, Biome, tsc; no navegador: IndexedDB, Service Worker, Web
Crypto (Ed25519, PBKDF2, AES-GCM), Web App Manifest; PDF gerado pela fábrica (sem biblioteca);
testes de navegador com playwright-core 1.66.0 e Edge instalado; axe-core 4.14.1 para
acessibilidade. Tudo gratuito e open source.

## 9. Custos estimados

- Desenvolvimento: teto de IA de US$ 5/dia (`configs/operation.json`); é limite, não gasto medido.
  Investimento-base estimado de cerca de **R$ 430** (HIPÓTESE de câmbio R$ 6,00, mais R$ 40 de domínio).
- Operação: hospedagem estática gratuita é possível (não contratada); domínio cerca de R$ 40/ano.
- **Não cotados:** contador (referência R$ 159/mês), revisão jurídica dos termos.

## 10. Preço recomendado

**R$ 49, pagamento único** (HIPÓTESE do analista). R$ 69 como teste A/B se o Luis decidir. Sem
assinatura, sem upsell (não existe versão maior real). Order bump de modelos de ficha técnica só
se o conteúdo existir e for original.

## 11. Projeções financeiras

Do analista ([financeiro.md](products/b01-confeitaria/financeiro.md)), FATO só as taxas da Hotmart
(9,9% + R$ 2,49) e as faixas do Simples; o resto é HIPÓTESE:

| Cenário a R$ 49 | Contribuição por venda | Lucro com anúncio |
|---|---|---|
| Pessimista (15,5% imposto, CAC R$ 60) | R$ 24,16 | −R$ 35,84 |
| Intermediário (6%, CAC R$ 35) | R$ 32,79 | −R$ 2,21 |
| Otimista (6%, CAC R$ 15) | R$ 36,25 | R$ 21,25 |

Sem anúncio, o investimento-base volta em cerca de 14 vendas a R$ 49. **Não escalar nem anunciar a
R$ 49**; anúncio só com política financeira aprovada e CPA real abaixo de R$ 32,79.

## 12. Margem potencial

Contribuição de 49% a 74% do preço sem anúncio (R$ 24,16 a R$ 36,25 de R$ 49). Com anúncio, negativa
nos cenários pessimista e intermediário. O enquadramento tributário do Luis muda 9,5 pontos do
preço (6% contra 15,5%).

## 13. Componentes reutilizáveis

`packages/factory` (usado pela Calda e pelo template):
`money.ts` (centavos, `priceFor`, `marginAt`), `rates.ts` (taxas com data e fonte), `store.ts`
(armazenamento com migrações e snapshot), `backup.ts` (cifrado, com teto contra arquivo adulterado),
`license.ts` (Ed25519, base64url canônico, revogação), `pdf.ts`, `i18n.ts`, `pwa.ts` (manifesto,
service worker, ícones), `build-static.ts`, `serve-static.ts`, `browser/dom.ts` (DOM sem
`innerHTML`, atualização avisada), `browser/idb.ts`. `packages/commerce`: webhook Hotmart 2.0.0 e
`fulfillment.ts` (compra aprovada gera licença; reembolso e chargeback cancelam), só em teste.

## 14. Estrutura da fábrica de produtos

- `npm run me -- products new <slug> --name "Nome"` copia `products/_template`, que agora já é um
  PWA mínimo da fábrica (coleção de exemplo, validação, estado vazio, aviso de versão, faixa de teste).
- `me products icons <slug>` gera os PNG a partir do SVG; `me products build <slug>` gera `dist/`
  (recusa manifesto com ícone ausente); `me products serve <slug>` serve só em 127.0.0.1.
- `me products license keygen|issue|revoke` (TESTE; chave privada em `data/keys`, fora do git).
- Guia: [docs/factory.md](docs/factory.md). Teste automático de `new` seguido de `build`.

## 15. Resultados dos testes

- `npm run check`: lint (Biome), typecheck (Node e navegador), **258/258 testes** e build, todos
  passando em 2026-12-13.
- **E2E no navegador** (`npm run e2e:calda`, Edge sem janela): **14/14 passos**. Onboarding, 3
  insumos (R$ 7,49 / 395 g = R$ 18,96 por kg), ficha técnica (custo igual à soma das partes),
  preço por canal com a conta, backup cifrado sem texto legível, restauração com senha errada
  recusada, licença adulterada recusada e válida ativa, uso sem internet com o servidor desligado,
  cancelamento chegando ao app instalado, endereços malformados, nenhum erro de JavaScript, desktop.
  Resultado gravado em `products/b01-confeitaria/demo/e2e-resultado.json`.
- **Acessibilidade:** axe-core 4.14.1, WCAG 2.2 AA, 11 telas em tema claro e escuro e os 2
  documentos: **0 violações em 25 verificações** (inclui o onboarding).

## 16. Resultados da auditoria

Auditor independente (subagente, só leitura): **aprovado com ressalvas, 0 críticos, 0 altos**,
6 médios, 8 baixos. Dependências: 0 vulnerabilidades. Varredura de código: 7 avisos, todos falsos
positivos. Chave privada nunca entrou no histórico do git. Detalhe e estado de cada achado:
[docs/etapa07/auditoria.json](docs/etapa07/auditoria.json).

## 17. Problemas corrigidos

Da auditoria: A01 (promessa de logotipo no PDF), A02 (exemplo didático injusto), A03 (taxa fixa
cobrada em cada porção; agora uma vez por pedido), A04 (aviso de não afiliação e nome neutro do
marketplace), A06 (teto de iterações e validação de salt/iv no backup), A07 (cópia velha da lista
desfazia cancelamento), A09 (textos da privacidade), A10 ("Taxa conferida" sem conferência), A11
(roteador), A12 (teste citado que não existia); A05 parcial (texto corrigido, HMAC na Etapa 08).
Do teste no navegador: cancelamento que nunca chegava ao app instalado, versão nova sem aviso, conta
das partes que não fechava, painel que cobria o campo e o botão no celular, avisos empilhados, logo
invisível no escuro, contraste do botão de apagar, alvos de toque pequenos, plural errado, código
de licença não canônico aceito, itens de lista com nome acessível diferente do texto.

## 18. Limitações

- Dados só no aparelho: sem backup, perder o aparelho é perder os dados (avisado no app e nos termos).
- Licença verificada no aparelho: quem tem o backup e a senha de uma compradora fica licenciado (A08);
  cancelamento só chega quando o app abre com internet.
- PDF sem logotipo nem imagem; texto em Helvetica com codificação WinAnsi (acentos do português cobertos; emojis e outros alfabetos não).
- Taxas do marketplace são exemplo com fonte e data; a cliente confere as do contrato.
- Enter dentro de diálogos não envia o formulário (menor).
- Termos e privacidade marcados PRELIMINAR, sem validade jurídica, com itens PENDENTE.

## 19. Integrações pendentes

Marcadas `pending` em `packages/integrations/src/registry.ts` (hotmart, email, analytics, social, cloudflare e outras): conta e oferta na Hotmart, webhook real,
servidor de licenças com chave de produção, e-mail de entrega e de suporte, hospedagem e domínio,
página de vendas publicada, analytics (nenhum hoje; se houver, sem rastreamento pessoal), redes
sociais. Escopo da Etapa 08.

## 20. Instruções para executar o produto

```powershell
npm run me -- products build b01-confeitaria
```

```powershell
npm run me -- products serve b01-confeitaria
```

Abrir `http://localhost:4173/` (no Claude Code, a configuração `calda` de `.claude/launch.json`
faz o mesmo). Para ativar uma licença de TESTE:

```powershell
npm run me -- products license keygen b01-confeitaria
```

```powershell
npm run me -- products license issue b01-confeitaria --buyer teste@example.com --order T1
```

Para repetir o teste completo no navegador (gera capturas e vídeo em `demo/`):

```powershell
npm run e2e:calda
```

Guia de avaliação: [products/b01-confeitaria/HANDOFF.md](products/b01-confeitaria/HANDOFF.md).

## 21. Capturas de tela reais

Geradas pelo E2E em 2026-12-13 com dados fictícios ("Doceria Exemplo (dados fictícios)"):

| Tela | Arquivo |
|---|---|
| Onboarding (celular) | [01-onboarding.png](products/b01-confeitaria/demo/01-onboarding.png) |
| Insumos | [02-insumos.png](products/b01-confeitaria/demo/02-insumos.png) |
| Ficha técnica com a barra de total | [03-ficha-tecnica.png](products/b01-confeitaria/demo/03-ficha-tecnica.png) |
| Preço por canal com a conta | [04-precos.png](products/b01-confeitaria/demo/04-precos.png) |
| Licença de TESTE ativa | [05-licenca.png](products/b01-confeitaria/demo/05-licenca.png) |
| Desktop | [06-desktop-onboarding.png](products/b01-confeitaria/demo/06-desktop-onboarding.png) |
| Vídeo do fluxo (sem rosto, sem voz) | [calda-demo.webm](products/b01-confeitaria/demo/calda-demo.webm) |

## 22. Próximos passos

1. **Etapa 08** (na fila, começa agora): infraestrutura comercial, com Hotmart preparada sem conexão
   real, servidor de licenças, entrega automática, e-mails, atendimento e Command Center.
2. **Decisões do Luis** (deixadas para o fim, a pedido dele): fase 0 de validação; regime tributário
   e contador; seção 14 do `comercial.md`; os PENDENTE de termos e privacidade (responsável, CNPJ,
   suporte, reembolso, aparelhos por licença); A08 (licença no backup); teto diário de IA.
3. Antes de qualquer venda: chave de produção, `ENVIRONMENT = 'producao'`, revisão profissional dos
   textos e nova auditoria.
