# Calda: base de conhecimento de suporte

Fonte única das respostas do atendimento (Customer Success). Cada resposta corresponde a uma função
que existe no app hoje; a coluna "onde no código" permite conferir. Itens marcados **PENDENTE**
dependem de decisão do Luis e não podem ser prometidos à cliente.

Versão do app coberta: 1.0.0 (ambiente de TESTE). Atualizada em 2026-12-13.

## 1. O que o Calda é (e o que não é)

- Calculadora de custo e preço para quem vende doces e salgados: insumos, ficha técnica, custo por
  unidade, preço mínimo por canal (balcão, WhatsApp, marketplace), orçamento e cardápio em PDF.
- Funciona no navegador do celular ou do computador e pode ser instalado na tela inicial.
- Os dados ficam **só no aparelho**. Não existe conta, login nem nuvem. Não enviamos receitas,
  preços nem clientes para servidor algum.
- **Não é:** emissor de nota fiscal, calculadora de imposto, consultoria de preço, sistema de
  pedidos ou estoque. Não é afiliado ao iFood.

## 2. Guia de uso (primeiros 10 minutos)

1. **Abrir o link** recebido no e-mail da compra, no navegador do celular. **PENDENTE:** link e e-mail de entrega.
2. **Onboarding em 3 passos:** nome do negócio; quanto quer ganhar por hora e custos fixos do mês
   (pode preencher depois); cadastrar o primeiro insumo.
3. **Instalar na tela inicial** (Ajustes > Instalar no aparelho):
   - iPhone (Safari): Compartilhar > Adicionar à Tela de Início > Adicionar.
   - Android (Chrome): menu (três pontos) > Instalar app ou Adicionar à tela inicial.
   - Por que importa: no iPhone, o navegador pode apagar dados de sites não instalados.
4. **Cadastrar insumos** (aba Insumos): nome, unidade da embalagem (kg, g, L, ml, unidade, dúzia),
   quantidade e preço da embalagem. O app mostra o custo por kg, litro ou unidade.
5. **Montar a ficha técnica** (Receitas > Nova receita): rendimento, ingredientes com quantidade,
   perda, tempo de preparo e embalagem por unidade. O custo por unidade aparece na hora, com as
   quatro partes (ingredientes, mão de obra, custos fixos rateados, embalagem), que somam o total.
6. **Ver o preço por canal** (aba Preços): margem desejada e imposto sobre a venda; cada canal
   ligado mostra o preço mínimo e a conta completa.
7. **Guardar um backup** (Ajustes > Backup): arquivo `.calda` cifrado com senha de pelo menos 10
   caracteres. Guardar fora do aparelho (e-mail para si mesma, Drive, computador).
8. **Ativar a licença** (Ajustes > Licença): colar o código recebido no e-mail. Sem licença, o app
   funciona em demonstração: até 3 receitas e PDF com a marca "DEMONSTRAÇÃO".

## 3. Funções e onde ficam

| Função | Onde no app | Onde no código |
|---|---|---|
| Insumos com conversão de unidade | Insumos | `src/ui/ingredients.ts`, `src/domain/units.ts` |
| Ficha técnica, perda, mão de obra, custos fixos, embalagem | Receitas | `src/ui/recipes.ts`, `src/domain/calc.ts` (`recipeCost`) |
| Custos fixos do mês e valor da hora | Custos | `src/ui/costs.ts` |
| Preço por canal com taxa %, taxa fixa, imposto e margem | Preços | `src/ui/prices.ts`, `calc.ts` (`channelPrices`) |
| Editar ou ligar canais (marketplace vem desligado) | Preços > Editar taxa | `src/ui/prices.ts` |
| Orçamento em PDF (itens, quantidades, cliente, validade) | Preços > Orçamento em PDF | `src/services.ts` (`quotePdf`) |
| Cardápio em PDF | Preços > Cardápio em PDF | `src/services.ts` |
| Backup cifrado e restauração | Ajustes > Backup | `packages/factory/src/backup.ts` |
| Lembrete de backup (a cada 30 dias com dados) | aviso no topo das listas | `calc.ts` (`backupDue`) |
| Licença offline (assinatura Ed25519) | Ajustes > Licença | `packages/factory/src/license.ts` |
| Tema claro, escuro ou automático | Ajustes | `src/ui/settings.ts` |
| Apagar todos os dados (digitar APAGAR) | Ajustes | `src/ui/settings.ts` |
| Funciona sem internet | sempre, depois do primeiro acesso | `packages/factory/src/pwa.ts` |
| Aviso de versão nova ("Atualizar agora") | faixa no topo | `src/ui/app.ts` (`offerUpdate`) |

## 4. Perguntas frequentes

**Preciso de internet?** Só no primeiro acesso, para ativar a licença e para receber atualizações.
No dia a dia funciona sem internet.

**Meus dados ficam onde?** Só no aparelho em que você usa o app. Por isso o backup é importante.
Ninguém, nem o suporte, consegue ver ou recuperar seus dados.

**Troquei de celular. Como levo meus dados?** No aparelho antigo: Ajustes > Backup > Salvar backup
agora. No novo: abrir o app, Ajustes > Backup > Restaurar de um arquivo, escolher o `.calda` e
digitar a senha. A restauração substitui o que estiver no aparelho novo (o app mostra o resumo
antes de confirmar). A licença ativa viaja dentro do backup; confira em Ajustes > Licença e, só se pedir, cole o mesmo código do e-mail.

**Esqueci a senha do backup.** Não há como abrir o arquivo sem a senha: ele é cifrado de propósito
e não guardamos cópia da senha. Se o aparelho antigo ainda tem os dados, faça um backup novo.

**Perdi o celular e não tinha backup.** Os dados não podem ser recuperados. Esta limitação está
avisada no app e nos termos.

**Em quantos aparelhos posso usar?** **PENDENTE** (decisão do Luis; proposta: 2). Não responder
um número até a decisão.

**O canal tem taxa fixa por pedido. Como entra?** Uma vez por pedido, não por unidade. A tela de
Preços mostra "Mais R$ X por pedido" e o orçamento em PDF traz a linha "Taxa por pedido".

**Por que o preço do marketplace é tão maior?** Porque a taxa é um percentual do preço de venda: o
app divide pelo que sobra depois das taxas, do imposto e da margem, em vez de somar. A conta aparece
embaixo de cada preço. A taxa do marketplace é exemplo, com fonte e data; confira a do seu plano e
edite em Preços > Editar taxa.

**O app diz quanto devo cobrar?** Mostra o preço **mínimo** para cobrir custo, taxas e a margem que
você escolheu. A decisão do preço final é sua; não damos consultoria de preço.

**O app calcula imposto ou emite nota?** Não. Você informa a alíquota (Simples) ou deixa 0 e lança o
DAS do MEI em Custos. Para imposto e nota, procure um contador.

**O PDF saiu com "DEMONSTRAÇÃO".** A licença não está ativa neste aparelho. Ajustes > Licença.

**Apareceu "Este código não parece completo".** O código foi colado pela metade ou com caractere a
mais. Copie de novo do e-mail, inteiro, e cole.

**Apareceu "Este código foi cancelado".** A licença foi cancelada por reembolso ou contestação da
compra. Seus dados continuam no aparelho e você pode exportar o backup. Se acha que é engano,
escreva para o suporte com a referência da compra mostrada em Ajustes > Licença.

**Apareceu "Nova versão do Calda pronta".** Toque em "Atualizar agora". Seus dados são mantidos. Se
houver algo sem salvar, o app pergunta antes.

**Posso usar no computador?** Sim, em qualquer navegador atual (Chrome, Edge, Safari, Firefox). Os
dados do computador e do celular são separados; use o backup para levar de um para o outro.

## 5. Problemas conhecidos e limitações

| Problema | Situação | O que responder |
|---|---|---|
| Dados apagados pelo navegador no iPhone quando o app não está instalado | limitação do Safari | Instalar na tela inicial e fazer backup. |
| Limpar dados do navegador apaga os dados do Calda | limitação do armazenamento local | Restaurar do último backup. |
| Cancelamento de licença só chega quando o app abre com internet | por desenho (offline) | Não há ação; é esperado. |
| Enter dentro de diálogos não envia o formulário | menor, em avaliação | Tocar no botão do diálogo. |
| Logotipo no PDF | não existe; o PDF leva nome e contato em texto | Não prometer logotipo. |

## 6. Dados que o suporte pode e não pode pedir

- **Pode:** referência da compra (12 caracteres, mostrada em Ajustes > Licença), modelo do
  aparelho e navegador, print da tela com a mensagem.
- **Não pede:** senha do backup, arquivo de backup, receitas, CPF, dados de cartão.
- O código de licença identifica a compra; só pedir quando for preciso reemitir.

## Pendências internas antes de abrir o suporte

- O titular precisa definir o canal oficial e o endereço. `SUPPORT_EMAIL` está vazio em `src/config.ts`. O guia deixou de indicar um formulário inexistente. Se o titular escolher formulário, implementar e testar antes de divulgá-lo.
- Após confirmar a revogação online, a versão atual volta ao modo demonstração, preservando os dados locais. A verificação está em `src/services.ts`, funções `licenseState` e `updateRevocations`. A descrição anterior de acesso somente para leitura divergia da implementação. Cabe ao titular aprovar a política definitiva.
- O limite de aparelhos por licença está em aberto. Não prometer um número de ativações nem acesso ilimitado.
