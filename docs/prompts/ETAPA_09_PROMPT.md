# Prompt original da Etapa 09 (texto do Luis, sem edição)

Recebido em 2026-12-13, logo depois do fechamento da Etapa 08 e da resposta "Decido depois" sobre a hospedagem.

---

ETAPA 09 — CONEXÃO DE CONTAS E INTEGRAÇÕES EXTERNAS
PROJETO MONEY IN THE BANK
Atue como engenheiro de software sênior, especialista em integrações, automações, APIs, infraestrutura, segurança e operações de negócios digitais.
Sua missão é executar integralmente a etapa 09 do projeto Money in the Bank, preparando o sistema para operar com serviços externos reais.
1. ANÁLISE DO ESTADO ATUAL
Antes de implementar qualquer alteração:

* Analise integralmente o repositório.
* Leia os arquivos README, CLAUDE.md, AI_HANDOFF.md e CONTINUATION_PROMPT.md, caso existam.
* Analise todas as etapas anteriores, especialmente as etapas 07 e 08.
* Identifique as tecnologias, plataformas e ferramentas já escolhidas.
* Identifique o produto selecionado, a estratégia comercial e o funil de vendas construído.
* Identifique integrações existentes, incompletas e ausentes.
* Utilize todas as skills instaladas que sejam relevantes.

Não refaça etapas já concluídas nem substitua ferramentas funcionais sem justificativa técnica.
2. MAPEAR E CONECTAR AS INTEGRAÇÕES
Identifique quais integrações são efetivamente necessárias para o modelo de negócio desenvolvido.
Considere as seguintes categorias, conforme aplicável ao projeto:
Plataformas de vendas e pagamentos

* Plataforma de comercialização do produto.
* Gateway de pagamento.
* Checkout.
* Webhooks de confirmação de pagamento.
* Registro de vendas.
* Entrega automática do produto.
* Tratamento de cancelamentos, reembolsos e pagamentos recusados.

Plataformas de anúncios

* Meta Ads.
* Google Ads.
* TikTok Ads.
* Outras plataformas identificadas como relevantes nas etapas anteriores.

Prepare a infraestrutura de autenticação, comunicação com APIs e coleta de dados.
Não publique campanhas, não adicione saldo e não realize gastos financeiros nesta etapa.
Rastreamento e análise de resultados

* Google Analytics.
* Meta Pixel.
* Conversion API.
* Eventos de conversão.
* UTMs.
* Rastreamento de origem das vendas.
* Registro de visitantes, leads e compradores.
* Métricas de desempenho comercial.

Comunicação e relacionamento

* Serviços de envio de e-mails.
* WhatsApp, quando aplicável.
* Automações de atendimento.
* Confirmação de compra.
* Entrega de produtos.
* Recuperação de carrinhos abandonados.
* Notificações operacionais.

Inteligência artificial e automações

* Provedores de inteligência artificial definidos anteriormente.
* Agentes responsáveis pelas operações do projeto.
* APIs externas.
* Ferramentas de pesquisa.
* Ferramentas de automação.
* OpenBot, caso faça parte da arquitetura existente.
* Serviços de execução de tarefas automatizadas.

Não introduza ferramentas pagas desnecessárias. Priorize serviços gratuitos, integrações existentes e alternativas de baixo custo.
3. CENTRAL DE INTEGRAÇÕES
Implemente ou aperfeiçoe uma central de integrações dentro do sistema, respeitando integralmente a arquitetura, identidade visual e design existentes.
Cada integração deverá apresentar:

* Nome da plataforma.
* Finalidade.
* Status da conexão.
* Status da autenticação.
* Última sincronização.
* Teste de conexão.
* Configuração necessária.
* Erros identificados.
* Possibilidade de reconexão.
* Permissões necessárias.
* Dependências operacionais.

Utilize os seguintes status:

* Conectado.
* Não conectado.
* Configuração pendente.
* Autenticação expirada.
* Erro de conexão.
* Disponível para teste.
* Validado em ambiente de testes.
* Validado em produção.

Nunca exiba uma integração como conectada sem comprovação real.
4. AUTOMAÇÃO E RESILIÊNCIA
O sistema deverá ser preparado para operar com o mínimo possível de intervenção humana.
Implemente, conforme necessário:

* Renovação automática de tokens, quando suportada.
* Tratamento de erros.
* Retry com limites seguros.
* Controle de rate limits.
* Filas de processamento.
* Webhooks autenticados.
* Logs de execução.
* Alertas de falhas.
* Prevenção de operações duplicadas.
* Monitoramento de disponibilidade.
* Mecanismos de recuperação.
* Controle de custos.
* Bloqueio de operações financeiras não autorizadas.

Garanta que falhas em uma integração não comprometam desnecessariamente todo o sistema.
5. SEGURANÇA
Todas as integrações deverão seguir boas práticas de segurança.
Obrigatoriamente:

* Armazene credenciais em variáveis de ambiente ou gerenciadores seguros de segredos.
* Nunca exponha tokens ou chaves de API no frontend.
* Nunca envie credenciais para o GitHub.
* Atualize o .env.example sem incluir valores secretos.
* Utilize permissões mínimas necessárias.
* Valide assinaturas de webhooks.
* Proteja endpoints sensíveis.
* Respeite as políticas e os termos das plataformas.
* Evite registrar dados pessoais ou financeiros sensíveis em logs.

Nenhuma integração deverá contornar mecanismos de autenticação, permissões ou restrições oficiais.
6. CONFIGURAÇÕES QUE DEPENDEM DE MIM
Implemente tudo que for tecnicamente possível sem minha intervenção.
Quando uma integração depender de uma conta pessoal, autorização OAuth, chave de API, verificação de identidade ou configuração financeira, prepare toda a infraestrutura antes de solicitar minha participação.
Crie o arquivo SETUP_INTEGRATIONS.md contendo:

* Plataformas nas quais preciso criar contas.
* Links oficiais.
* Planos gratuitos disponíveis, quando verificados.
* Custos obrigatórios e opcionais.
* Passo a passo de configuração.
* Credenciais necessárias.
* Permissões necessárias.
* Local seguro para configuração.
* Ordem recomendada de conexão.
* Como testar cada integração.

Classifique cada ação como obrigatória, opcional ou necessária somente em uma etapa futura.
Não interrompa o desenvolvimento por falta de credenciais. Utilize sandboxes, mocks ou ambientes de testes devidamente identificados, quando disponíveis.
Não simule uma conexão real para declarar uma integração concluída.
7. TESTES E VALIDAÇÕES
Execute todos os testes pertinentes à implementação, incluindo:

* Autenticação.
* Comunicação com APIs.
* Webhooks.
* Checkout em ambiente de testes.
* Confirmação de pagamento simulado.
* Entrega automática.
* Registro de conversões.
* Sincronização de dados.
* Tratamento de falhas.
* Segurança.
* Prevenção de duplicidades.
* Build, lint e typecheck.

Corrija os problemas encontrados.
Classifique os resultados como PASS, FAIL ou SKIP, explicando quais testes dependem de credenciais ou serviços externos.
8. CRITÉRIOS DE CONCLUSÃO
A etapa 09 será considerada tecnicamente concluída quando:

* Todas as integrações necessárias estiverem mapeadas.
* A infraestrutura das integrações estiver implementada.
* A central de integrações estiver funcional.
* As configurações de segurança estiverem implementadas.
* Os fluxos disponíveis estiverem testados.
* As dependências externas estiverem documentadas.
* As pendências de autenticação estiverem claramente identificadas.
* O sistema estiver preparado para avançar à etapa 10.

Diferencie conclusão técnica de conexão operacional real.
9. PROIBIÇÕES
Nesta etapa, não:

* Publique anúncios.
* Invista dinheiro.
* Contrate ferramentas pagas sem autorização.
* Realize cobranças reais.
* Lance o produto publicamente.
* Altere o modelo de negócio definido anteriormente.
* Remova funcionalidades existentes.
* Inicie automaticamente a etapa 10.

10. GITHUB E TRANSFERÊNCIA DE CONTEXTO
Ao concluir esta etapa ou atingir 90% do limite de utilização do Claude:

* Salve todas as alterações.
* Atualize o AI_HANDOFF.md.
* Atualize o CONTINUATION_PROMPT.md.
* Documente testes, decisões, implementações e pendências.
* Faça commit e push para o GitHub na branch atual.
* Confirme que o push foi realizado corretamente.
* Entregue um prompt completo para outra IA continuar exatamente de onde você parou.

Caso não consiga consultar seu limite de utilização, realize commits, pushes e atualizações periódicas desses documentos durante a execução.
11. RELATÓRIO FINAL
Ao finalizar, apresente:

* Percentual estimado de conclusão técnica da etapa 09.
* Integrações implementadas.
* Integrações efetivamente conectadas.
* Integrações que dependem de mim.
* Contas que preciso criar.
* Custos obrigatórios e opcionais.
* Resultados dos testes.
* Pendências.
* Status do GitHub.
* Preparação para a etapa 10.

Execute integralmente a etapa 09. Não se limite a apresentar um planejamento. Implemente, teste, valide e documente.
Comece imediatamente.
