# Etapa 12 · Homologação em 15/12/2026

**NO-GO.** Os resultados abaixo são da cópia local na branch continuidade/homologacao-calda. O [parecer das 13 etapas](PRODUCTION_READINESS.md) identifica o ponto de retomada. Consultar [achados](AUDIT_REPORT.md) e [condições de liberação](GO_LIVE_CHECKLIST.md).

| Ensaio e expectativa | Resultado observado | Evidência |
|---|---|---|
| npm run check deve passar sem ignorar testes | 409/409 em 113 suítes, sem pulos. Lint, dois projetos TypeScript e build 0.4.0 passaram. | [Saída de validação](docs/etapa12/check.txt) |
| Npm audit deve identificar alertas conhecidos | 0 vulnerabilidades reportadas pelo registro nessa consulta. | npm audit --audit-level=high |
| Doctor deve localizar memória, banco, agentes e workflows | Falhou só na memória. 12 agentes, 15 workflows e SQLite disponíveis. | npm run me -- doctor --strict |
| Cada agente deve receber tarefa própria e ficar impedido de liberar despesa | 12/12 simulações em SQLite em memória. Sem inferência, entrega ou custo medido por agente. | [Matriz](docs/etapa12/agentes.md) e packages/core/test/queue.test.ts |
| Abrir, cadastrar, precificar, restaurar, ativar e revogar no navegador | 14/14. Servidor desligado no passo offline. Backup cifrado recusou senha errada. Axe sem violações nos cenários. | [Calda](docs/etapa12/calda.json) |
| Atravesar o funil e revogar acesso | 20/20. Edge local, axe em 28 telas. Sem erros JS registrados. | [Vendas](docs/etapa12/vendas.json) |
| Separar resultados, caixa, estornos e limites | Competência em dezembro, caixa em janeiro no teste. Divergência abortou o lote. Câmbio e reinvestimento simulados. | packages/sales/test/statement.test.ts e packages/finance/test |
| Impedir liberação externa | sales check exibiu ambiente de teste, checkout e cadastro ausentes, fornecedor e canal de atendimento incompletos, texto pendente e oferta inativa. | npm run me -- sales check |

O fluxo começou na página com UTM de teste, sem veiculação real. O checkout enviou evento simulado autenticado. A área do cliente usou link único. A licença entregue ativou o AppService em memória, onde foi cadastrado um insumo. A cópia restaurada do banco preservou a referência do cliente, a licença, o pedido e o relatório. Houve atendimento, repetição, falha de entrega e recuperação. O estorno fechou a área e o guia. A lista pública local coincidiu com a do banco e a licença foi rejeitada mesmo em reativação sem rede. Os e-mails ficaram na fila. O teste da interface da Calda usou uma chave efêmera separada. Não houve navegação contínua entre serviços externos.

Testes de pedidos, chargebacks, atrasos, credenciais inválidas, deduplicação e reprocessamento são locais. Não tomar cancelamento como prova de recusa real do emissor. A CLI do OpenBot não está configurada. As rotinas locais exigem máquina e processo disponíveis. Persistência da fila não garante agendamento com a máquina desligada. Conexão dos MCPs remotos, recuperação após interrupção do executor real, custo por agente, qualidade de entregas e envio para Discord não verificados. O teste anterior de orquestração não foi retomado nesta base.

O ensaio inicial deu 383/384 no ambiente restrito por falta de permissão de junção. O mesmo teste passou fora dele. Outro ciclo detectou um falso positivo em variável aleatória do teste de restauração. Renomeada e verificada sem mudar o scanner. O resultado de 409 corresponde à suíte final.
