# Calda: procedimentos de atendimento

Para o Customer Success e para o Luis. Base de respostas: [base-de-conhecimento.md](base-de-conhecimento.md).
Regras gerais da operação: skills `moneyengine-support` e `moneyengine-compliance`.

**Estado:** nada aqui está ativo. Não existe canal de suporte, conta na plataforma nem cliente.
Nenhuma mensagem é enviada sem aprovação do Luis (canal humano da Etapa 05).

## 1. Canal e prazo

| Item | Valor |
|---|---|
| Canal | e-mail **PENDENTE** (decisão do Luis; `SUPPORT_EMAIL` em `src/config.ts` está vazio) |
| Prazo de resposta | proposta: até 2 dias úteis, horário de Brasília (**PENDENTE**) |
| Idioma | português do Brasil |
| Fora do escopo | consultoria de preço, contabilidade, imposto, nota fiscal, recuperar dados sem backup |

## 2. Triagem (cada mensagem recebe uma categoria)

| Categoria | Exemplo | Quem resolve | Prazo-alvo |
|---|---|---|---|
| `duvida` | "como instalo?" | Customer Success, pela base | 1 resposta |
| `licenca` | código não ativa, aparelho novo | Customer Success; reemissão com o Luis | 1 dia útil |
| `bug` | conta errada, tela travada | Product Developer (tarefa `product.maintain`) | confirmar em 2 dias úteis |
| `reembolso` | "quero meu dinheiro de volta" | Luis (plataforma) | dentro do prazo legal |
| `dados` | perdeu dados, esqueceu senha do backup | Customer Success, pela base | 1 resposta |
| `privacidade` | pedido LGPD (acesso, exclusão) | Luis | 15 dias (LGPD art. 19) |
| `sensivel` | ameaça, chargeback, imprensa, órgão público | Luis, imediatamente | mesmo dia |

## 3. Escalonamento

1. **Customer Success responde** quando a resposta está na base de conhecimento e não envolve
   dinheiro, licença nova ou dado pessoal. O rascunho vai para aprovação do Luis enquanto o nível
   de autonomia for o atual (Etapa 05): nenhum agente envia mensagem a cliente sozinho.
2. **Product Developer** recebe `bug` com: passos para reproduzir, aparelho e navegador, versão do
   app (Ajustes > Sobre), print. Sem dado pessoal na tarefa.
3. **Luis** decide: reembolso, reemissão ou cancelamento de licença, exceções, pedidos LGPD e tudo
   da categoria `sensivel`.
4. Pergunta que se repete três vezes vira item da base e sugestão de melhoria no app.

## 4. Reembolso

- **Prazo legal:** 7 dias a partir da compra ou do recebimento (CDC, art. 49, compra fora do
  estabelecimento). O prazo de garantia oferecido na plataforma é **PENDENTE** (decisão do Luis;
  não pode ser menor que o legal).
- **Regra:** pedido dentro do prazo é atendido **sem pedir justificativa**. Pode-se perguntar o
  motivo, de forma opcional, só para melhorar o produto.
- **Como:** a cliente pede pela plataforma ou pelo e-mail de suporte; o Luis processa na plataforma.
  Nenhum agente movimenta dinheiro.
- **Licença:** o webhook de reembolso da plataforma gera o cancelamento
  (`packages/commerce/src/fulfillment.ts`); o cancelamento é publicado na lista `revoked.json` e
  chega ao app na próxima abertura com internet. Comando manual equivalente (TESTE):
  `npm run me -- products license revoke b01-confeitaria --lic <id> --out products/b01-confeitaria/public/revoked.json`.
- **Dados da cliente:** continuam no aparelho dela; o app volta ao modo demonstração e o backup
  continua funcionando. Não prometer que "o app para de abrir".
- **Texto modelo:** "Seu reembolso foi solicitado na plataforma. O acesso completo é encerrado na
  próxima vez que o app abrir com internet. Seus dados continuam no seu aparelho e você pode
  exportar o backup quando quiser."

## 5. Licença

| Situação | Procedimento |
|---|---|
| Código não ativa ("não parece completo") | pedir que copie de novo, inteiro, do e-mail |
| Código válido, mas cancelado por engano | Luis confere na plataforma; se for engano, emitir licença nova (não "descancelar" a antiga) |
| Perdeu o e-mail com o código | Luis reenvia pelo histórico da plataforma; não emitir licença nova sem conferir a compra |
| Aparelho novo | mesmo código; limite de aparelhos **PENDENTE** |

Emissão manual (somente TESTE): `npm run me -- products license issue b01-confeitaria --buyer <e-mail> --order <pedido>`.
O comando não grava o e-mail: guarda só a referência derivada.

## 6. Registro e privacidade

- Ticket registra: categoria, data, resumo sem dado pessoal, solução, se virou melhoria.
- **Nunca** copiar e-mail, nome, telefone, código de licença ou print com dados da cliente para o
  cofre (MoneyEngine Brain) nem para tarefas da fila. O cofre guarda padrões ("5 dúvidas sobre
  instalação no iPhone em dezembro"), não pessoas.
- Feedback que vira melhoria: tarefa `support.feedback` com o padrão observado e a contagem.

## 7. Indicadores (quando houver clientes)

Tempo até a primeira resposta, taxa de resolução sem escalonamento, motivos de reembolso
(agregados), as 5 perguntas mais frequentes. Nenhum desses números existe hoje; não apresentar
valores inventados.

Procedimento detalhado de troca, perda ou substituição de celular (rascunho, aguarda aprovação): [troca-de-celular.md](troca-de-celular.md).
