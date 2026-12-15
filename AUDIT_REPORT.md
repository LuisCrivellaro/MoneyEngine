# Auditoria técnica · 15/12/2026

**NO-GO.** Revisão independente de código por outro revisor Codex, correções pela equipe de desenvolvimento e retestes locais. A revisão independente identificou riscos em pedidos, entrega, revogação e recuperação. O agente Auditor do OpenBot não foi invocado. Não houve nova certificação externa das correções.

| Gravidade | Evidência e impacto | Tratamento e reteste | Responsável |
|---|---|---|---|
| Crítica | Credenciamento, venda e entrega de produção sem homologação. O servidor da CLI só aceita teste. | Bloqueio preservado. Faltam pedido oficial, repasse, reembolso e evidência do provedor. | Titular e engenharia |
| Alta | sales/src/engine.ts aceitava contestação ou fim de garantia como origem de acesso. | Exigir aprovação positiva anterior. Conferir produto, moeda e cliente. Teste de evento fora de ordem passou. Evento rejeitado requer reprocessamento após aprovação. | Vendas |
| Alta | sales/src/deliveries.ts podia concluir entrega após cancelamento durante assinatura. | Gravação condicional com direito ativo e estado de entrega revisado. Reembolso concorrente não enviou licença. | Vendas |
| Alta | Calda src/services.ts perdia revogações ao reativar offline. | União persistente das listas e remoção do corte de 10 mil registros. Teste local e fluxo integrado passaram. Falta medir tamanho e distribuição em escala. | Produto |
| Alta | A lista de revogações não estava conectada ao produto hospedado. | Endpoint local /apps/b01-confeitaria/revoked.json testado. Falta rotear ./revoked.json no mesmo endereço público e validar cache, privacidade e revogação em aparelho real. Dispositivo desconectado só recebe nova revogação quando sincronizar. | Infraestrutura |
| Alta | Portal, fornecedor, termos, oferta, suporte, política de dados e checkout incompletos. | sales check mantém sete bloqueios. Preencher dados e revisar privacidade, retenção, bases de tratamento, regras de reembolso, licença e pagamentos antes da publicação. | Titular e jurídico |
| Alta | Mistura potencial de despesas reais com vendas simuladas e recomendação com perda após fixos ou CAC desconhecido. | Isolamento na CLI de vendas, validação de caixa, atribuição e custos. Testes de moeda, despesa, liquidação e recomendação passaram. Política de gastos segue em rascunho. | Finanças |
| Alta | Backup comercial sem prova de recuperação de compra e licença. | SQLite temporário restaurado com o mesmo segredo e consulta por referência pseudônima. Falta rotina externa cifrada, guarda separada das chaves e exercício de desastre em homologação. | Infraestrutura |
| Alta | Não há prova do funcionamento de executores e da memória operacional nesta máquina. | Fila validada em memória, sem evidência de inferência ou recuperação do executor. Não importar o cofre pessoal. | Operações |
| Média | server.ts registrava evidência do webhook antes de processar conteúdo. | Registro movido para depois da ingestão. Fluxo local rejeitou corpo, produto e autenticação inválidos. Falta evento real. | Integrações |
| Média | Teste da Calda contabilizava licença pulada como sucesso. | Par temporário por execução, cópia isolada do build e ativação obrigatória. 14 passos efetivamente exercitados. | Qualidade |
| Baixa | O rascunho arredondava R$ 112,43 para cima e excedia R$ 786,96 em cinco centavos. | Gerador e biblioteca ajustados para R$ 112,42. Teste limita a soma. | Marketing |

## Alcance da evidência

Os caminhos sales/src são relativos a packages. O banco atual é SQLite. RLS de Postgres, chaves administrativas de produção, autenticação de um ambiente público, provedor de envio, logs e proteção de uploads em infraestrutura publicada ficaram fora da validação. O scanner do projeto cobriu arquivos de texto locais versionados e novos elegíveis. Não inspecionou histórico completo do GitHub, mídias binárias nem o cofre ausente. O alerta gerado pelo nome de uma variável vinculada a crypto.randomBytes(32) foi verificado e resolvido sem ampliar exceções.

O teste de ferramentas validou rejeição de saída por junção de diretório. A suíte cobre fila, pausa, permissões, dependências, falhas, conteúdo externo e limites locais. A resistência a instruções maliciosas por modelos reais, o comportamento de todos os provedores indisponíveis e o custo de cada agente continuam sem medição. Não houve validação jurídica, fiscal ou de licenças de todos os recursos externos. Não é possível confirmar saldos, campanhas ou gastos de contas externas desconectadas.
