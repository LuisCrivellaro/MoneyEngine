# Calda: especificação de interface (b01)

Data: 2026-12-13. Base: `brand.md`, `tokens.css`, `docs/factory.md`, auditoria A01, A03, A08. HTML/CSS puro; o app é TypeScript sem dependências. Telas em 360 px primeiro, depois tablet e desktop. Tudo que aparece existe: nenhum botão decorativo.

## 1. Princípios

1. **Ferramenta de conta, não vitrine.** Poucos elementos por tela, número sempre com unidade, resultado em destaque, conta mostrada.
2. **A conta é visível.** O preço vem com a fórmula e as parcelas ("custo R$ 4,80 ÷ (1 − 23% − 30%) = R$ 10,21"). A usuária confere, não confia às cegas.
3. **Taxa é dado dela.** Toda taxa tem valor editável, data da conferência e fonte; o app não afirma qual é a taxa certa do plano dela.
4. **Dados no aparelho.** Sem login, sem nuvem. O app diz isso uma vez, com clareza, e lembra do backup.
5. **Sem promessa.** Nenhum texto promete lucro, venda ou economia. O app mostra o preço mínimo que cobre custo, taxa e hora de trabalho.

## 2. Navegação e estrutura

**Mobile (< 768 px): barra inferior com 5 destinos**, 64 px de altura, rótulo sempre visível (ícone + texto), destino atual com sublinhado e `aria-current="page"`:

| Destino | Conteúdo |
|---|---|
| Receitas | lista e editor de ficha técnica (tela inicial depois do onboarding) |
| Insumos | lista de insumos |
| Preços | preço por canal da receita escolhida e tabela de taxas |
| Custos | custos fixos mensais e mão de obra |
| Ajustes | negócio, backup, instalação, licença, sobre |

PDF e backup não são destinos: PDF abre da receita e da tela Preços; backup mora em Ajustes e no lembrete.

**Tablet/desktop (>= 768 px):** a barra vira coluna lateral de 220 px à esquerda; conteúdo com `max-width: var(--content-max)` (640 px) centrado, ou duas colunas (lista + editor) a partir de 1024 px. Mesma ordem, mesmos rótulos.

Estrutura de tela: cabeçalho (título em serifa 24 px + ação principal à direita, quando houver), conteúdo rolável, barra inferior fixa. Ação principal flutuante não é usada: o botão principal fica no fluxo, no fim do formulário, ou no cabeçalho como "Salvar".

## 3. Telas e fluxos

### 3.1 Onboarding (3 passos, pulável a partir do 2)

Aparece só na primeira abertura. Barra de progresso "Passo 1 de 3". Não há conta nem tela de planos.

1. **O seu negócio.** Campo "Nome do negócio" (aparece nos PDFs). Texto de apoio: "Os seus dados ficam só neste aparelho. Não precisa de login." Botão "Continuar".
2. **Quanto vale a sua hora e o que você paga por mês.** Campo "Quanto você quer ganhar por hora de trabalho" (R$) e "Custos fixos do mês (aluguel, gás, internet...)" (R$ total, detalhável depois). Link "Preencher depois". Botão "Continuar".
3. **Instalar e guardar.** Explica em 2 frases por que instalar (ver 3.8) e mostra o passo a passo do aparelho detectado. Botões "Instalar na tela inicial" (quando o navegador permitir) e "Agora não". Termina em "Cadastrar o primeiro insumo" (vai a Insumos, estado vazio).

Licença não é pedida no onboarding. O app tem teste liberado até o limite definido no produto (a regra de limite vem do Product Developer; este documento só define a tela de ativação, 3.7).

### 3.2 Insumos (lista e cadastro)

- Lista: nome, "R$ 24,00 por 5 kg", e à direita o custo por unidade-base ("R$ 4,80 por kg"). Ordem alfabética; busca por nome no topo (campo com rótulo "Buscar insumo").
- Cadastro/edição (folha de baixo no mobile, painel no desktop): **Nome**, **Unidade da embalagem** (kg, g, L, ml, un, dúzia), **Quantidade da embalagem**, **Preço da embalagem (R$)**, **Data do preço** (preenchida com hoje, editável), **Observação** (opcional). Abaixo, em cartão discreto: "Custo por unidade: R$ 4,80 por kg" calculado ao vivo.
- Conversão de unidades: o insumo guarda a unidade da embalagem; na receita a usuária escolhe outra unidade compatível (g de um insumo em kg; ml de um em L) e o app converte. Incompatíveis (kg para L) mostram o erro "Esta unidade não converte para kg. Para usar litros, informe quanto pesa 1 L." com campo opcional de densidade (g por ml).
- Ações por item: Editar, Duplicar, Excluir (diálogo de confirmação; se estiver em receitas, o diálogo lista quais).
- Aviso de preço antigo: data do preço > 60 dias mostra etiqueta "preço de 14/09/2026" com ícone de relógio (não bloqueia).

### 3.3 Receitas (ficha técnica) e editor

- Lista: nome, rendimento ("20 porções"), custo por porção. Botão principal "Nova receita".
- Editor, de cima para baixo, uma coluna:
  1. **Nome da receita** e **Rendimento** (quantidade + unidade: porções, fatias, unidades, g, ml).
  2. **Ingredientes:** linhas com Insumo (seleção com busca), Quantidade, Unidade, Custo da linha (calculado, somente leitura). Botão "Adicionar ingrediente". Remover linha com botão "Remover" de 48 px.
  3. **Perda (%):** campo com ajuda: "Parte do que você compra que não vira produto (casca, aparas, sobra no forno). Ex.: 10%." O custo total é dividido pelo aproveitamento (custo ÷ (1 − perda)). Pode ser por receita (padrão) ou por ingrediente (opcional, "Perda por ingrediente").
  4. **Tempo de preparo (min)** e **Embalagem por porção (R$)**.
  5. **Cartão de resultado** (fixo no fim em mobile, sticky): "Custo por porção" em 40 px serifa + decomposição (ingredientes, perda, embalagem, mão de obra, custo fixo rateado) em lista de 5 linhas com valor e percentual. Link "Ver preço por canal" leva a Preços já com esta receita.
- Rateio do custo fixo: custo fixo mensal ÷ horas produtivas do mês × horas da receita (regra do app, descrita na tela Custos e em "Como calculamos" de 3 linhas). Se não há custos fixos cadastrados, o decomposto mostra "Custos fixos: R$ 0,00" com link "Cadastrar custos fixos".
- Salvar: botão "Salvar receita" no cabeçalho; salvamento só ao tocar nele; saída com alteração pendente abre diálogo "Sair sem salvar?".

### 3.4 Preços por canal

Escolher receita (seletor no topo) e **margem desejada (%)** sobre o preço. Abaixo, uma linha por canal ativo:

| Canal | Taxas padrão iniciais (todas editáveis) |
|---|---|
| Balcão | 0% |
| WhatsApp / Pix | 0% (a usuária pode somar taxa de maquininha ou do Pix, se houver) |
| Cartão de crédito/débito | campo, sem valor padrão afirmado |
| Marketplace de delivery (ex.: iFood) | campo, sem valor padrão afirmado; a usuária informa o do plano dela |

Decisão: o app **não** vem com taxa embutida como se fosse verdade oficial. As fontes divergem (3,2% contra 3,5%; planos de 12% e 23%). Vem com campo vazio ou valor-exemplo marcado "exemplo, troque pelo seu", e o preço só é mostrado como definitivo quando a taxa foi confirmada pela usuária (checkbox "Conferi esta taxa").

- **Cartão de canal** (cartão de resultado com picote): nome do canal; **preço sugerido** (32 px serifa, framboesa); "Sobra por unidade: R$ 3,10" (valor líquido depois de taxas e custo); linha da conta em texto pequeno: `R$ 4,80 ÷ (1 − 23% − 30%) = R$ 10,21`.
- **Editar taxa** (toque no cartão abre folha): campos Taxa (%), Taxa fixa por pedido (R$, opcional), **Data da conferência**, **Fonte** (texto livre ou "Meu contrato", "Site do iFood Parceiros", "Maquininha"). A tela mostra "Taxa conferida em 13/12/2026 por: Meu contrato".
- **Idade da taxa:** conferida há mais de 90 dias: aviso mel "Esta taxa foi conferida há 4 meses. Confirme se continua valendo." (o prazo de 90 dias é HIPÓTESE de projeto).
- **Fórmula:** `preço = custo ÷ (1 − taxas − margem)`. Se `taxas + margem >= 100%` o resultado não é mostrado; aparece erro: "Taxas e margem somam 100% ou mais. Não existe preço que cubra isso. Reduza a margem ou confira as taxas."
- Texto de ajuda sempre visível sob o título: "A taxa se divide, não se soma: somar 23% ao preço deixa a conta errada." Com o exemplo numérico (valores de exemplo, marcados).
- Botões: "Gerar PDF de orçamento", "Gerar PDF de cardápio" (3.6).
- Aviso de não afiliação (rodapé da tela, 13 px): "iFood é marca de terceiros e aparece aqui só para identificar o canal. Este app não é do iFood nem tem relação com ele."

### 3.5 Custos fixos e mão de obra

- Lista de custos fixos mensais (nome + valor): aluguel, gás, luz, internet, MEI/DAS, embalagem avulsa, outros. Botão "Adicionar custo". Total no fim.
- **Horas produtivas por mês** (campo; ajuda: "Quantas horas por mês você realmente produz. Ex.: 20 dias × 5 h = 100 h"). Mostra "Custo fixo por hora: R$ 6,50".
- **Mão de obra:** valor da hora (R$/h). Mostra "Seu tempo vale R$ 25,00 por hora".
- Cartão de resumo: "Cada hora de produção carrega R$ 31,50 (sua hora + custos fixos)". A conta aparece, sem promessa.

### 3.6 PDF de orçamento e de cardápio

- Gerado no aparelho (`packages/factory` pdf.ts), sem enviar nada a servidor. Limites do gerador: Helvetica, sem imagem e sem fonte embutida: **o logo não vai no PDF**; vale o **nome do negócio** da cliente em texto, grande, no topo, e sem a marca Calda (rodapé opcional "feito no Calda", desligável em Ajustes).
- **Orçamento:** escolher itens (receitas), quantidades, canal de preço, nome do cliente (campo livre, não salvo), data, validade em dias (padrão 7), observação. Tabela: item, quantidade, preço unitário, total. Total geral. Rodapé com nome do negócio e contato da cliente (opcional, digitado por ela).
- **Cardápio:** escolher receitas e canal; tabela nome, descrição curta (opcional), preço. Título "Cardápio".
- Pré-visualização: lista simples do que vai para o PDF (não renderização do PDF) e botão "Gerar PDF". Depois: "PDF pronto. Salvar ou compartilhar" usando o menu do aparelho.
- Estado de erro: "Não foi possível gerar o PDF. Tente de novo; seus dados não foram alterados."
- Texto do PDF: sem frases de venda. Números com "R$" e duas casas.

### 3.7 Ajustes: negócio, backup, instalação, licença

Seções em lista (cada uma abre uma subtela), nesta ordem:

1. **Meu negócio:** nome (para PDF), contato opcional, tema (Automático, Claro, Escuro).
2. **Backup** (3.8 abaixo).
3. **Instalar no aparelho** (3.9).
4. **Licença** (3.10).
5. **Sobre e privacidade:** versão, "Seus dados ficam neste aparelho", como apagar tudo (diálogo com confirmação digitando "APAGAR").

### 3.8 Backup cifrado e lembrete

- Tela: estado ("Último backup: 02/12/2026" ou "Você ainda não fez backup"), botão principal "Salvar backup agora", botão secundário "Restaurar de um arquivo".
- **Salvar:** pede **senha** (mínimo 10 caracteres) e confirmação. Texto honesto, visível: "O arquivo é cifrado com a sua senha. **Se você perder a senha, ninguém consegue abrir o arquivo, nem nós.** Anote em lugar seguro." Medidor de força simples (texto: "fraca", "razoável", "boa", com ícone). Gera `calda-backup-AAAA-MM-DD.calda` pelo menu do aparelho.
- **Restaurar:** escolher arquivo, digitar senha, mostrar o resumo do que será restaurado ("12 insumos, 5 receitas") **antes** de substituir; diálogo "Isto substitui os dados atuais. Continuar?". Erros: senha errada ("A senha não abriu o arquivo. Confira maiúsculas e minúsculas."), arquivo de outro produto ("Este arquivo não é um backup do Calda."), arquivo corrompido ("O arquivo está incompleto ou foi alterado. Os dados atuais não mudaram.").
- **Lembrete:** faixa mel no topo de Receitas e de Ajustes quando o último backup tem mais de 30 dias ou nunca houve e há dados: "Faz 31 dias desde o último backup. Salvar agora". Dispensável por 7 dias ("Lembrar depois"). Não é pop-up nem modal. (30 dias é HIPÓTESE de projeto.) Também lembra após cada 20 alterações (opcional).

### 3.9 Instalação na tela inicial

Motivo (texto na tela): "No iPhone, o navegador pode apagar os dados de sites que não foram instalados. Instalando o Calda na tela inicial, os dados ficam mais protegidos. Mesmo assim, faça backup." (Não dizer "seguro": é redução de risco, não garantia; HIPÓTESE de que baste, ver b01.)

- Detecção de plataforma por capacidade, não por marca: se o navegador oferece instalação (evento `beforeinstallprompt`), botão "Instalar". Caso contrário, passo a passo ilustrado em texto numerado: iPhone/Safari: "1. Toque em Compartilhar. 2. Toque em Adicionar à Tela de Início. 3. Toque em Adicionar."; Android/Chrome: menu "Instalar app".
- Estado "Já instalado" (modo `display-mode: standalone`): marca de verificação + "Instalado. Continue fazendo backup."
- Faixa de pedido de instalação no topo de Receitas até instalar ou ser dispensada 3 vezes; depois só em Ajustes.
- Pedido de armazenamento persistente (`navigator.storage.persist()`) quando disponível; resultado mostrado em Ajustes ("O navegador prometeu manter os dados" / "O navegador pode apagar os dados se faltar espaço"), sem dramatizar.

### 3.10 Licença

- Estados: **Sem licença** (modo de teste com os limites do produto), **Ativa** ("Licença ativa neste aparelho"), **Inválida**, **Revogada**, **Navegador incompatível**.
- **Ativar:** campo multilinha "Código de licença", botão "Ativar". Texto: "Você recebeu este código por e-mail depois da compra. Cole aqui. Funciona sem internet." Nada de e-mail ou nome pedido. Mostra o `buyerRef` (código de referência de compra, sem dado pessoal) após ativar.
- Erros: "Este código não parece completo. Confira se copiou tudo.", "Este código não é válido para o Calda.", "Este código foi cancelado (reembolso ou contestação). Fale com o suporte do site onde comprou." Navegador antigo (sem Ed25519): "Este navegador não consegue conferir o código. Atualize o navegador ou tente em outro; seus dados continuam intactos." Em nenhum caso o app apaga dados por licença.
- Nunca mostrar contagem de usuários, selo falso ou urgência. Link "Preciso de ajuda" abre mailto do suporte (endereço do produto, a definir pelo Luis).

## 4. Estados

Todo conjunto de dados tem os três estados. Padrão: ícone de 32 px de traço + título curto + 1 frase de ajuda + 1 botão.

| Tela | Vazio | Carregando | Erro |
|---|---|---|---|
| Insumos | "Nenhum insumo ainda. Cadastre o primeiro: o preço da embalagem e a quantidade bastam." [Cadastrar insumo] | linhas-esqueleto de 56 px (3), sem animação se `prefers-reduced-motion` | "Não consegui abrir os dados deste aparelho. Feche outras abas do Calda e tente de novo. [Tentar de novo]" |
| Receitas | "Nenhuma receita. Monte a primeira com os insumos que você já cadastrou." [Nova receita] (se não há insumos, o botão leva a Insumos) | esqueleto de cartão | igual acima |
| Preços | "Escolha uma receita para ver o preço por canal." [Escolher receita] | esqueleto dos cartões de canal | "Não consegui calcular: taxas e margem somam 100% ou mais." (erro de conta, com campo em foco) |
| Custos | "Cadastre os custos fixos do mês para ratear nas receitas." [Adicionar custo] | esqueleto | igual acima |
| Backup | "Você ainda não fez backup." [Salvar backup agora] | "Cifrando..." (indicador + texto; PBKDF2 pode levar alguns segundos) | mensagens da seção 3.8 |

Carregamento: dados locais abrem em milissegundos; esqueleto só aparece depois de 200 ms. Cifrar/decifrar mostra progresso textual.

Validação de campo: erro embaixo do campo, ícone + texto ("Informe um valor maior que zero."), `aria-invalid="true"` e `aria-describedby`. Nunca só cor vermelha. Primeiro campo com erro recebe foco ao tentar salvar. Resumo de erros no topo do formulário só quando há mais de 2.

## 5. Componentes

Todos usam apenas variáveis de `tokens.css`.

**Botão.** Altura mínima 48 px, raio 12 px, texto 16 px bold, largura mínima 96 px. Variantes: *principal* (fundo framboesa, texto branco, 7,4:1), *secundário* (fundo superfície, borda `--c-line-strong` 1,5 px, texto framboesa), *texto* (sem borda, texto framboesa, 48 px de alvo apesar do visual leve), *perigo* (fundo tomate, texto branco, só em diálogo de exclusão). Estados: hover (accent-hover), foco (anel 3 px petróleo, offset 2 px), pressionado (afunda 1 px, sem sombra), desabilitado (texto cacau suave, borda tracejada, `aria-disabled` e explicação perto), carregando (rótulo muda para "Salvando...", botão continua com largura fixa). Um botão principal por tela.

**Campo numérico em R$.** Rótulo sempre visível acima ("Preço da embalagem"), nunca só placeholder. Prefixo "R$" fixo à esquerda dentro do campo (não faz parte do valor), `inputmode="decimal"`, aceita vírgula e ponto, mostra formatado ao sair do campo ("1.234,50"), alinhado à direita, `tabular-nums`, altura 48 px, borda `--c-line-strong`. Percentual: mesmo campo com sufixo "%". Quantidade: sufixo com a unidade. Ajuda embaixo (15 px, cacau suave). Erro substitui a ajuda. Leitura de entrada usa o parser do `packages/factory` (`R$ 1.234,56`); entrada ambígua ("1.234") pede confirmação ("Você quis dizer 1.234,00?").

**Lista.** Linhas de 56 px mínimo, divisor `--c-line`, nome à esquerda (16 px) e valor à direita (tabular), segunda linha de apoio em 15 px cacau suave. A linha inteira é botão (alvo >= 48 px) com `aria-label` completo ("Farinha de trigo, R$ 24,00 por 5 kg, editar"). Ações secundárias (duplicar, excluir) em menu "Mais" de 48 px, não deslizar-para-apagar.

**Cartão de resultado (etiqueta de preço).** Fundo `--c-accent-soft`, raio 12 px, canto superior direito com furo (círculo de 10 px com a cor do fundo da página) e borda inferior picotada (`radial-gradient` repetido, tamanho `--notch`). Conteúdo: rótulo 15 px, valor 32 a 40 px serifa framboesa, linha da conta 13 px com `font-variant-numeric: tabular-nums`. Região `aria-live="polite"` para o valor, para leitor de tela anunciar mudança sem tirar o foco. Não é clicável por padrão; o toque para editar taxa fica num botão de texto dentro dele ("Editar taxa").

**Aviso (banner).** Barra com borda lateral de 6 px, ícone + título + texto + ação opcional; variantes ok (pistache), atenção (mel), erro (tomate), info (petróleo), ver pares em `tokens.css`. `role="status"` (ou `alert` só para erro bloqueante). Não some sozinho se tiver ação; confirmações simples ("Backup salvo.") somem em 6 s mas ficam acessíveis em Ajustes.

**Diálogo.** Elemento `<dialog>`, abre centralizado no desktop e como folha de baixo no mobile (raio 20 px em cima), fundo `--c-scrim`, foco preso, `Esc` fecha, foco volta ao elemento que abriu, título como `aria-labelledby`. Ações sempre com verbo explícito: "Excluir insumo" e "Manter", nunca "Sim/Não". Excluir tudo exige digitar "APAGAR". Rolagem do fundo travada.

**Barra inferior.** `<nav aria-label="Principal">` com 5 itens de largura igual (>= 72 px em 360 px), 64 px de altura mais área segura do iOS (`padding-bottom: env(safe-area-inset-bottom)`), ícone 24 px + rótulo 13 px, item atual com sublinhado framboesa de 3 px e cor cacau (não só cor). Some o teclado: a barra se esconde quando o teclado virtual está aberto.

**Outros:** etiqueta de data/fonte ("conferida em 13/12/2026 · Meu contrato", 13 px, cacau suave), seletor (`<select>` nativo estilizado, nunca roda custom), interruptor para "Canal ativo" (`role="switch"`, 48 x 28 px com rótulo "Ativado/Desativado" em texto), etiqueta de progresso do onboarding.

## 6. Acessibilidade

- **Alvo de toque:** >= 48 px (norma e checklist pedem 44 px); espaço de 8 px entre alvos vizinhos.
- **Foco visível:** anel 3 px petróleo (`--c-focus`), offset 2 px, em todo elemento focável; nunca `outline: none` sem substituto. Navegação por teclado completa: ordem de tabulação = ordem visual, `Esc` fecha diálogo e folha, `Enter` salva em formulário curto.
- **Rótulos:** todo campo tem `<label for>`; ícone sem texto não existe (todo ícone-botão tem rótulo visível ou `aria-label`); tabelas de PDF e de resultado usam `<th scope>` quando houver tabela real.
- **Contraste:** texto >= 4,5:1 (menor par de texto no modo claro: 5,4:1; no escuro: 6,0:1); bordas de campo e foco >= 3:1 (4,3:1 e 6,7:1). Calculado por script e registrado em `tokens.css`. `me audit a11y` sobre `tokens-preview.html`: 0 violações (a ferramenta não substitui teste de contraste em tela real; refazer sobre as telas implementadas).
- **Cor nunca sozinha:** estado = ícone + palavra. Gráficos não existem no MVP.
- **Zoom e texto:** funciona com texto a 200% e sem rolagem horizontal em 360 px; unidades `rem`; sem `maximum-scale`.
- **Movimento:** transições de 150 a 220 ms só em foco, abertura de folha e de diálogo; `prefers-reduced-motion` desliga.
- **Leitor de tela:** título de tela em `<h1>` único; mudança de valor calculado em `aria-live="polite"`; erros ligados ao campo com `aria-describedby`; barra inferior com `aria-current`.
- **Idioma:** `<html lang="pt-BR">`; números e datas com `Intl` pt-BR (R$ 1.234,56; 13/12/2026).
- **Responsivo:** 360 px (referência), 768 px (barra vira lateral), 1024 px (duas colunas), 1440 px (conteúdo centrado, nada esticado).
- **Desempenho:** sem fontes baixadas, ícones SVG inline, nenhum framework de CSS; o único JavaScript é o do app.

## 7. Microcopy (pt-BR, sem promessa de lucro)

Tom: frases curtas, voz ativa, "você". Sem "lucre", "garanta", "dispare", "milagre", "sempre". Sem número de usuários, sem depoimento, sem selo.

| Onde | Texto |
|---|---|
| Título do app | Calda (subtítulo: Preço e ficha técnica para quem vende comida) |
| Aviso de dados | Os seus dados ficam só neste aparelho. Não precisa de login. |
| Aviso de limite | O Calda calcula o preço mínimo que cobre custo, taxas e a sua hora. Não garante venda nem lucro. |
| Preço | Preço mínimo para cobrir custo, taxas e margem |
| Taxa | A taxa se divide, não se soma. Confira a do seu plano. |
| Taxa antiga | Esta taxa foi conferida há 4 meses. Confirme se continua valendo. |
| Perda | Parte do que você compra que não vira produto. Ex.: 10%. |
| Vazio | Nenhum insumo ainda. Cadastre o primeiro. |
| Salvo | Receita salva. |
| Erro de conta | Taxas e margem somam 100% ou mais. Reduza a margem ou confira as taxas. |
| Backup (aviso) | Se você perder a senha, ninguém consegue abrir o arquivo. |
| Backup (lembrete) | Faz 31 dias desde o último backup. |
| Instalação | No iPhone, o navegador pode apagar dados de sites que não foram instalados. |
| Licença | Cole o código que você recebeu por e-mail. Funciona sem internet. |
| iFood | iFood é marca de terceiros, citada só para identificar o canal. Este app não tem relação com ele. |
| Exclusão | Excluir "Farinha de trigo"? Ela está em 3 receitas. [Excluir insumo] [Manter] |

Palavras evitadas: "grátis" (o app não é), "ilimitado", "melhor", "o único", "automático" (a taxa não se atualiza sozinha), "seguro" (para dados), "profissional" como promessa.

## 8. Handoff

Para o Product Developer:
- Arquivos em `products/b01-confeitaria/design/`: `tokens.css` (importar primeiro), `icon.svg` (gerar 192, 512 e maskable 512 para o manifesto; fundo sólido já embutido), `logo.svg` (cabeçalho e onboarding), `tokens-preview.html` (referência de componentes).
- Cores do manifesto: `theme_color` e `background_color`: `#FBF6EE` (papel); ícone framboesa `#A3213F`.
- Cálculo e arredondamento (centavos, `priceFor`) ficam no `packages/factory`; este documento só define como mostrar.
- Para o Copywriter: a microcopy da seção 7 é rascunho; página de venda e PDF de cardápio usam as mesmas regras de honestidade.

Hipóteses de uso a testar (não são resultado):
1. Mostrar a conta `custo ÷ (1 − taxas − margem)` junto do preço aumenta a confiança no número (HIPÓTESE; teste com 5 usuárias em demonstração).
2. A faixa de instalação no topo faz mais pessoas instalarem do que um aviso só em Ajustes (HIPÓTESE).
3. Lembrete de backup aos 30 dias é suficiente para quem usa o app toda semana (HIPÓTESE; medir quantas restaurações precisam de backup velho).

Pendências: ícones de interface (a desenhar na implementação), escolha do limite do modo teste (Product Developer), e-mail de suporte (Luis), auditoria via Orchestrator antes de qualquer publicação.
