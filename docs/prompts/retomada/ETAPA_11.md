# MONEYENGINE — ETAPA 11: INTELIGÊNCIA FINANCEIRA E MAXIMIZAÇÃO DE LUCRO

## 1. Missão

Repositório:
https://github.com/LuisCrivellaro/MoneyEngine

Implemente o controle financeiro completo da operação, utilizando os agentes, integrações e infraestrutura existentes.

O objetivo principal do MoneyEngine é maximizar o lucro real, preservar capital e escalar somente produtos comercialmente sustentáveis.

Utilize o Financial Analyst como agente responsável, com supervisão do Orchestrator e auditoria independente.

Consulte todos os relatórios anteriores, especialmente ETAPA_07_REPORT.md, ETAPA_09_REPORT.md e ETAPA_10_REPORT.md.

## 2. Estrutura financeira

Implemente um sistema que registre:

- Receita bruta.
- Receita líquida.
- Valores recebidos.
- Valores a receber.
- Taxas de pagamento.
- Impostos e provisões.
- Reembolsos.
- Chargebacks.
- Custos de publicidade.
- Custos de inteligência artificial.
- Hospedagem.
- Domínios.
- Infraestrutura.
- Ferramentas.
- Suporte.
- Custos fixos.
- Custos variáveis.
- Margem de contribuição.
- Lucro operacional.
- Lucro líquido estimado.
- Fluxo de caixa.
- Capital de giro.
- Saldo disponível.

Diferencie regime de caixa e competência quando necessário.

Não contabilize vendas não liquidadas como dinheiro disponível.

Não trate faturamento como lucro.

## 3. Painel financeiro

Evolua o MoneyEngine Command Center para apresentar indicadores financeiros reais.

Disponibilize análises por:

- Produto.
- Marca.
- Campanha.
- Criativo.
- Canal de aquisição.
- Oferta.
- País.
- Moeda.
- Período.

Apresente:

- Receita.
- Despesas.
- Lucro.
- Margens.
- Evolução financeira.
- Produtos mais rentáveis.
- Produtos deficitários.
- Gastos publicitários.
- Projeções.
- Alertas.
- Fluxo de caixa.

Não exiba números fictícios como resultados reais.

Utilize estados vazios quando ainda não existirem dados.

## 4. Unit economics

Calcule para cada produto:

- Ticket médio.
- Custo variável por venda.
- Custo de entrega.
- Custo de IA por cliente.
- Taxas.
- Impostos estimados.
- Reserva para reembolsos.
- Margem antes de publicidade.
- Margem após publicidade.
- CAC realizado.
- CAC máximo de equilíbrio.
- CAC máximo para atingir a margem desejada.
- LTV, quando houver histórico suficiente.
- ROAS de equilíbrio.
- ROAS necessário para atingir a margem desejada.

Valide matematicamente todas as fórmulas.

O CAC máximo deverá considerar todos os custos variáveis e a margem desejada.

Não confunda ROAS positivo com operação lucrativa.

## 5. Cenários financeiros

Crie projeções pessimistas, intermediárias e otimistas.

Simule volumes de:

- 10 vendas.
- 50 vendas.
- 100 vendas.
- 500 vendas.
- 1.000 vendas.
- 10.000 vendas.

Considere custos proporcionais e custos que cresçam de maneira não linear.

Identifique necessidades de capital de giro, aumento de infraestrutura e suporte.

Deixe explícito quais números são observados, estimados ou hipotéticos.

Não apresente projeções como garantias de faturamento.

## 6. Orçamento e limites de risco

Crie configurações para:

- Orçamento diário.
- Orçamento semanal.
- Orçamento mensal.
- Orçamento por produto.
- Orçamento por campanha.
- Limite de gastos com IA.
- Limite de prejuízo diário.
- Limite de prejuízo acumulado.
- Capital mínimo de segurança.
- Margem mínima desejada.
- Reserva para reembolsos.

Apresente uma proposta inicial de orçamento para aprovação dos proprietários.

Não assuma que existe autorização para gastar.

Enquanto os limites não forem aprovados, mantenha orçamento publicitário executável igual a zero.

## 7. Regras de otimização de campanhas

Integre o Financial Analyst ao Traffic Manager.

Prepare regras para identificar:

- CAC acima do limite.
- Campanhas deficitárias.
- Criativos com desempenho insuficiente.
- Queda de conversão.
- Aumento de custos.
- Reembolsos elevados.
- Problemas de atribuição.
- Redução de margem.

Utilize quantidade suficiente de dados e considere atrasos de atribuição antes de tomar decisões.

Prepare mecanismos de alerta e pausa automática, quando autorizados.

Não aumente orçamento automaticamente sem política financeira expressamente aprovada.

## 8. Estratégia de reinvestimento

Crie uma política configurável de distribuição do lucro.

Considere:

- Reinvestimento em publicidade.
- Desenvolvimento de novos produtos.
- Reserva de caixa.
- Infraestrutura.
- Distribuição aos proprietários.

Apresente alternativas com diferentes níveis de risco.

Não imponha percentuais arbitrários como regra definitiva.

Priorize capital de giro, obrigações tributárias e sustentabilidade operacional.

Nenhum agente deverá movimentar dinheiro ou realizar retiradas autonomamente.

## 9. Reconciliação financeira

Implemente processos para comparar:

- Vendas registradas.
- Eventos de pagamento.
- Extratos da plataforma comercial.
- Taxas.
- Reembolsos.
- Chargebacks.
- Valores liquidados.
- Gastos publicitários.
- Custos de ferramentas.

Evite lançamentos duplicados.

Identifique divergências.

Mantenha histórico de ajustes.

Não realize alterações financeiras irreversíveis sem autorização.

## 10. Controle de custos da IA

Registre, quando disponível:

- Modelo utilizado.
- Agente responsável.
- Workflow.
- Quantidade de chamadas.
- Consumo de tokens.
- Custo estimado.
- Custo efetivo.
- Resultado produzido.

Diferencie custos de assinatura de custos de API.

Não assuma que uma assinatura do Claude cobre chamadas realizadas por integrações externas.

Priorize modelos e ferramentas econômicas quando adequados.

Evite loops, chamadas redundantes e execução permanente desnecessária dos 12 agentes.

## 11. Relatórios automáticos

Prepare relatórios:

Diários:
- Vendas.
- Gastos.
- Lucro.
- Campanhas.
- Alertas.

Semanais:
- Lucratividade por produto.
- Desempenho comercial.
- Custos.
- Recomendações.

Mensais:
- Resultado consolidado.
- Fluxo de caixa.
- Margens.
- Crescimento.
- Reinvestimento.
- Produtos a escalar ou descontinuar.

Integre os relatórios ao OpenBot e, quando autorizado, à central de projetos do Discord.

Não envie informações financeiras sensíveis a canais públicos ou não autorizados.

## 12. Auditoria financeira

Teste:

- Fórmulas.
- Conversão de moedas.
- Taxas.
- Impostos estimados.
- Reembolsos.
- Chargebacks.
- Duplicidades.
- Reconciliação.
- Margens.
- Limites de orçamento.
- Limites de prejuízo.
- Bloqueio de gastos não autorizados.

Utilize cenários simulados claramente identificados.

Documente pontos que necessitem de validação contábil ou tributária profissional.

## 13. Entrega final

Crie ETAPA_11_REPORT.md contendo:

- Estrutura financeira.
- Painel implementado.
- Fórmulas.
- Projeções.
- Unit economics.
- CAC máximo.
- ROAS de equilíbrio.
- Orçamento recomendado.
- Limites financeiros.
- Estratégias de reinvestimento.
- Resultados dos testes.
- Riscos.
- Aprovações pendentes.

Atualize CHECKPOINT.md, ROADMAP.md, AI_HANDOFF.md e MoneyEngine Brain.

Não realize gastos, transferências, retiradas ou publicações.

O resultado esperado é uma operação com controle financeiro funcional, limites de risco, capacidade de medir lucratividade e proteção contra gastos não autorizados.