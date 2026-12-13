# Prompt original da Etapa 08 (texto do Luis, sem edição)

Recebido em 2026-12-13, com a Etapa 07 em andamento, junto com a mesma regra de fila da Etapa 07 (ver [FILA_E_ETAPA_07_PROMPT.md](FILA_E_ETAPA_07_PROMPT.md)): executar depois de concluir a tarefa atual, sem nova autorização; encerrar só ao concluir tudo ou com 90% dos créditos; sem acesso ao consumo, fazer commits e atualizações periódicas do AI_HANDOFF.md.

---

MONEYENGINE — ETAPA 08: INFRAESTRUTURA COMERCIAL E AUTOMAÇÃO DE VENDAS
1. Missão
Repositório oficial:
https://github.com/LuisCrivellaro/MoneyEngine
Sua missão é construir toda a infraestrutura comercial do MoneyEngine, permitindo que os produtos digitais desenvolvidos pelos agentes sejam comercializados, entregues e administrados de maneira altamente automatizada.
Não quero construir um sistema de vendas diferente para cada produto.
Quero uma infraestrutura centralizada, modular, reutilizável e escalável, capaz de suportar diversos produtos, marcas, ofertas, funis e mercados.
O objetivo principal continua sendo maximizar o lucro real, reduzir custos operacionais e minimizar minha intervenção.
2. Recuperação do contexto
Antes de implementar:

* Analise integralmente o repositório MoneyEngine.
* Consulte README.md, CLAUDE.md, AGENTS.md, ARCHITECTURE.md e CHECKPOINT.md.
* Consulte todos os relatórios das etapas anteriores.
* Leia ETAPA_07_REPORT.md e PRIMEIRO_PRODUTO.md.
* Verifique o produto desenvolvido.
* Verifique a fábrica reutilizável de produtos.
* Consulte o MoneyEngine Brain no Obsidian.
* Verifique os 12 agentes especializados.
* Verifique skills, MCPs e ferramentas disponíveis.
* Verifique a integração com OpenBot.
* Identifique componentes e integrações existentes.

Não reinicie o projeto.
Não recrie funcionalidades já implementadas.
Caso o primeiro produto ainda esteja pendente, prepare a infraestrutura comercial genérica sem inventar informações sobre ele.
3. Ativação dos agentes
Utilize o OpenBot como orquestrador prioritário, conforme suas capacidades reais.
Acione:

* Orchestrator: coordenação geral.
* Product Developer: infraestrutura comercial.
* Designer: interfaces e experiência do usuário.
* Copywriter: comunicação comercial.
* Creative Producer: demonstrações e materiais.
* Market Researcher: posicionamento.
* Traffic Manager: rastreamento e conversão.
* Organic Growth: aquisição orgânica.
* Customer Success: atendimento e entrega.
* Financial Analyst: precificação e rentabilidade.
* Auditor: qualidade, segurança e conformidade.

Utilize Claude Code para desenvolvimento e manutenção.
4. Arquitetura comercial centralizada
Construa uma infraestrutura compartilhada capaz de administrar:

* Múltiplos produtos.
* Múltiplas marcas.
* Páginas de vendas independentes.
* Diferentes preços.
* Diferentes modelos de monetização.
* Funis personalizados.
* Checkouts.
* Clientes.
* Pedidos.
* Pagamentos.
* Licenças.
* Entregas.
* Ofertas complementares.
* Assinaturas.
* Reembolsos.
* Atendimento.
* Campanhas.
* Métricas comerciais e financeiras.

Cada produto deverá possuir identidade comercial própria, mas poderá utilizar os mesmos componentes técnicos de vendas, pagamentos, atendimento e analytics.
O cliente não precisa conhecer a estrutura interna do MoneyEngine.
Cada marca comercial deverá apresentar corretamente a identidade do fornecedor responsável, suas condições de venda e seus canais de atendimento.
5. Fábrica de páginas de vendas
Crie um mecanismo reutilizável de geração de páginas de vendas.
Para cada produto, os agentes deverão conseguir produzir uma página específica contendo:

* Identidade visual própria.
* Headline.
* Proposta de valor.
* Problema resolvido.
* Benefícios reais.
* Demonstração do produto.
* Capturas de tela.
* Vídeos demonstrativos, quando aplicável.
* Funcionalidades.
* Público-alvo.
* Preço.
* Oferta comercial.
* Chamadas para ação.
* Perguntas frequentes.
* Informações sobre suporte.
* Condições de compra.
* Garantias aplicáveis.
* Termos de utilização.
* Política de privacidade.
* Identificação do fornecedor.
* Link para checkout.

Utilize as skills de frontend, UI/UX, copywriting e conversão instaladas anteriormente.
Não utilize um único layout genérico para todos os produtos.
As páginas devem possuir identidade, comunicação e design adaptados ao público de cada oferta.
Priorize:

* Excelente experiência mobile.
* Carregamento rápido.
* Clareza comercial.
* Acessibilidade.
* SEO.
* Conversão.
* Credibilidade.
* Originalidade.

Não utilize depoimentos fictícios, números inventados ou falsas provas de resultados.
6. Biblioteca de funis de vendas
Prepare templates reutilizáveis para:

* Venda direta.
* Landing page com demonstração.
* Landing page com VSL.
* Quiz comercial.
* Produto gratuito com upgrade pago.
* Produto de pagamento único.
* Assinatura.
* Licenciamento empresarial.
* Pacote de produtos.
* Workshop gravado devidamente identificado.
* Oferta de implantação personalizada.

Cada funil deverá possuir critérios para determinar quando deve ser utilizado.
Não implemente complexidade desnecessária para produtos que possam ser vendidos por uma página simples.
7. Integração com Hotmart
Prepare a integração técnica com a Hotmart utilizando a documentação oficial atual.
A Hotmart será inicialmente nossa plataforma prioritária de checkout e pagamentos, desde que o produto e o modelo comercial sejam compatíveis com suas regras.
Prepare suporte para:

* Cadastro e identificação de produtos.
* Identificação de ofertas.
* Links de checkout.
* Pagamentos aprovados.
* Pagamentos pendentes.
* Pagamentos recusados.
* Cancelamentos.
* Reembolsos.
* Chargebacks.
* Assinaturas, quando aplicáveis.
* Webhooks.
* Liberação de acesso.
* Revogação de acesso.
* Reconciliação financeira.

Utilize interfaces e mecanismos oficialmente suportados pela plataforma.
Não implemente armazenamento próprio de dados de cartão.
Não solicite credenciais nesta etapa.
Não crie contas externas.
Não utilize tokens fictícios como se fossem credenciais funcionais.
A conexão real será realizada na Etapa 09.
8. Processamento seguro de pagamentos
Prepare mecanismos para:

* Validar a autenticidade dos eventos de pagamento.
* Verificar identificadores de produtos e pedidos.
* Evitar processamento duplicado.
* Registrar o histórico das transações.
* Tratar eventos fora de ordem.
* Reprocessar falhas de maneira segura.
* Registrar reembolsos.
* Atualizar o status do cliente.
* Conciliar pagamentos com vendas.

Nunca libere acesso a um produto apenas porque o cliente foi redirecionado para uma página de sucesso.
A liberação deverá depender de confirmação verificável do pagamento ou de uma autorização administrativa registrada.
9. Entrega automática de produtos
Implemente uma arquitetura de entrega compatível com diferentes formatos:

* Softwares web.
* Aplicativos.
* Templates.
* Arquivos digitais.
* Agentes de IA.
* Automações.
* Extensões.
* Pacotes de workflows.
* Licenças de software.

Após a confirmação legítima do pagamento, o sistema deverá poder:

1. Identificar o comprador.
2. Registrar a compra.
3. Criar ou localizar sua conta.
4. Liberar o produto adquirido.
5. Enviar instruções de acesso.
6. Disponibilizar documentação.
7. Registrar a entrega.
8. Atualizar métricas comerciais.

Caso ocorra reembolso ou cancelamento, aplique as regras de acesso compatíveis com o produto e as condições comerciais.
10. Área de membros centralizada
Construa uma área de membros reutilizável quando necessária ao modelo comercial.
O cliente deverá conseguir:

* Realizar login.
* Recuperar acesso.
* Visualizar seus produtos.
* Acessar produtos adquiridos.
* Baixar arquivos autorizados.
* Consultar tutoriais.
* Acompanhar atualizações.
* Solicitar suporte.
* Consultar informações de compra.
* Conhecer outros produtos disponíveis.

Produtos que possam ser entregues integralmente pela infraestrutura da Hotmart não precisam obrigatoriamente utilizar uma área de membros própria.
Priorize a solução mais simples, segura e econômica.
Garanta que cada cliente somente consiga acessar aquilo que estiver autorizado a utilizar.
11. Sistema de ofertas complementares
Prepare uma estrutura configurável para:

* Order bumps.
* Upsells.
* Downsells.
* Cross-sells.
* Pacotes promocionais.
* Assinaturas opcionais.
* Licenças premium.
* Serviços complementares.

Cada oferta deverá possuir:

* Produto relacionado.
* Preço.
* Benefício adicional.
* Público elegível.
* Condições.
* Momento de apresentação.
* Custo operacional.
* Margem estimada.
* Status.
* Resultados observados.

Utilize recursos nativos da plataforma de pagamentos quando disponíveis.
Não crie cobranças adicionais sem consentimento explícito do comprador.
Não utilize assinaturas ocultas ou ofertas enganosas.
12. Automação de e-mails
Prepare templates e workflows para:

* Confirmação de compra.
* Liberação de acesso.
* Instruções de utilização.
* Boas-vindas.
* Recuperação de senha.
* Pagamento pendente.
* Recuperação de carrinho, quando autorizada.
* Atualizações de produtos.
* Atendimento.
* Reembolso.
* Cancelamento.
* Ofertas complementares.
* Feedback pós-compra.

Avalie Resend e alternativas gratuitas compatíveis com a infraestrutura existente.
Não envie e-mails reais nesta etapa.
Prepare configurações de domínio, autenticação e entregabilidade para a próxima etapa.
Respeite consentimento, privacidade e opções de descadastramento aplicáveis.
13. Recuperação de carrinhos
Prepare um workflow capaz de:

* Identificar abandonos de checkout quando a plataforma disponibilizar legitimamente essa informação.
* Verificar se o cliente já comprou.
* Evitar mensagens duplicadas.
* Identificar possíveis objeções.
* Preparar mensagens personalizadas.
* Apresentar benefícios reais.
* Encaminhar novamente ao checkout.
* Interromper contatos após compra, recusa ou descadastramento.
* Registrar resultados.

Não utilize spam ou contatos não autorizados.
Não colete dados pessoais desnecessários.
14. Sistema de atendimento
Configure o Customer Success para utilizar a base de conhecimento de cada produto.
Prepare:

* Atendimento pré-venda.
* Atendimento pós-venda.
* Perguntas frequentes.
* Onboarding.
* Suporte técnico.
* Registro de tickets.
* Histórico de atendimento.
* Identificação de bugs.
* Solicitações de melhorias.
* Solicitações de reembolso.
* Escalonamento humano.

O agente deverá saber exatamente quais produtos cada cliente adquiriu, conforme suas permissões.
Não invente respostas, funcionalidades ou políticas comerciais.
Prepare integrações futuras com e-mail, chat e WhatsApp quando houver necessidade real.
15. Rastreamento e analytics
Prepare a infraestrutura de tracking utilizando mecanismos legítimos e compatíveis com a privacidade dos usuários.
Implemente, quando aplicável:

* UTMs.
* Identificadores de campanhas.
* Eventos de visualização.
* Cliques em chamadas para ação.
* Início de checkout.
* Compra aprovada.
* Valor da compra.
* Produto adquirido.
* Origem da venda.
* Conversões.
* Reembolsos.
* Deduplicação de eventos.
* Meta Pixel.
* Conversions API.
* Google Analytics.
* PostHog ou alternativa compatível.

Priorize ferramentas já disponíveis e evite duplicar serviços de analytics.
Prepare consentimento e gerenciamento de cookies quando necessários.
Não utilize técnicas invasivas de identificação ou rastreamento.
Não confunda atribuição publicitária com comprovação de causalidade.
16. MoneyEngine Command Center
Construa ou evolua a central administrativa existente.
Quero um painel privado, profissional, funcional e integrado aos agentes.
Módulos principais:
Dashboard:

* Visão geral da operação.
* Produtos ativos.
* Vendas.
* Receitas.
* Custos.
* Lucros.
* Alertas.

Produtos:

* Cadastro.
* Status.
* Preço.
* Marca.
* Oferta.
* Página de vendas.
* Checkout.
* Entrega.
* Rentabilidade.

Vendas:

* Pedidos.
* Pagamentos.
* Produtos vendidos.
* Reembolsos.
* Origem das vendas.
* Status das transações.

Clientes:

* Histórico de compras.
* Produtos adquiridos.
* Status de acesso.
* Atendimento.
* Solicitações.

Marketing:

* Funis.
* Criativos.
* Campanhas.
* Conversões.
* Experimentos.

Agentes:

* Agentes disponíveis.
* Tarefas.
* Status.
* Resultados.
* Logs.
* Custos.
* Bloqueios.

Financeiro:

* Receita bruta.
* Receita recebida.
* Taxas.
* Custos.
* Gastos publicitários.
* Margem.
* Lucro.
* Fluxo de caixa.

Configurações:

* Integrações.
* Permissões.
* Aprovações.
* Orçamentos.
* Limites de execução.
* Segurança.

Utilize a arquitetura e os componentes existentes.
Não implemente funcionalidades duplicadas que já sejam atendidas pela interface do OpenBot.
Não apresente números fictícios no dashboard de produção.
Enquanto não houver dados reais, utilize estados vazios ou identifique claramente o ambiente de teste.
17. Workflow de lançamento de novos produtos
Crie um fluxo reutilizável que permita:

1. Receber um produto aprovado.
2. Criar sua identidade comercial.
3. Gerar página de vendas.
4. Definir oferta.
5. Configurar preço.
6. Preparar checkout.
7. Configurar entrega.
8. Preparar documentação.
9. Configurar atendimento.
10. Preparar tracking.
11. Executar auditoria.
12. Solicitar aprovação humana.
13. Publicar mediante autorização.
14. Monitorar resultados.

O objetivo é reduzir progressivamente o esforço necessário para lançar cada novo produto.
Registre as decisões e resultados no MoneyEngine Brain.
18. Inteligência financeira
Prepare o registro estruturado de:

* Receita bruta.
* Taxas de pagamento.
* Impostos e provisões.
* Reembolsos.
* Chargebacks.
* Custos de publicidade.
* Custos de IA.
* Infraestrutura.
* Suporte.
* Custos variáveis.
* Custos fixos.
* Margem de contribuição.
* Lucro operacional.
* Fluxo de caixa.
* Saldo a receber.
* Saldo disponível.

Permita análises separadas por produto, oferta, campanha e período.
Não trate saldo a receber como dinheiro disponível.
Não trate faturamento como lucro.
O controle financeiro completo será aprofundado na Etapa 11.
19. Preparação para internacionalização
Prepare a arquitetura para suportar futuramente:

* Português.
* Espanhol.
* Inglês.
* Diferentes moedas.
* Preços regionais.
* Produtos localizados.
* Páginas de vendas traduzidas.
* Atendimento multilíngue.
* Condições comerciais específicas.

Não internacionalize produtos nesta etapa.
Apenas evite decisões arquiteturais que dificultem a expansão futura.
20. Segurança e privacidade
Implemente controles proporcionais à natureza da operação:

* Autenticação.
* Autorização.
* Proteção de rotas administrativas.
* Isolamento entre clientes.
* Proteção de credenciais.
* Validação de entradas.
* Proteção de webhooks.
* Controle de acesso aos produtos.
* Limitação de requisições.
* Logs seguros.
* Backup.
* Recuperação de falhas.
* Gerenciamento de segredos.
* Proteção de dados pessoais.
* Prevenção de vulnerabilidades comuns.

Prepare políticas e procedimentos compatíveis com a LGPD, legislação consumerista e regras das plataformas.
Documente pontos que necessitem de revisão jurídica ou contábil especializada.
Não armazene informações financeiras ou pessoais desnecessárias no Obsidian.
21. Integração com OpenBot e Obsidian
Conecte a infraestrutura comercial aos workflows existentes.
O OpenBot deverá conseguir, conforme suas capacidades reais:

* Acionar agentes.
* Preparar lançamentos.
* Consultar produtos.
* Consultar métricas.
* Identificar falhas.
* Encaminhar tarefas.
* Solicitar aprovações.
* Gerar relatórios.

Registre conhecimentos operacionais no MoneyEngine Brain.
Utilize o banco de dados para informações transacionais e financeiras.
Não transforme o Obsidian em banco de dados de clientes ou pagamentos.
Não modifique meu cofre pessoal.
22. Preparação das integrações externas
Crie um documento INTEGRATION_SETUP.md contendo exatamente o que precisarei configurar na próxima etapa.
Inclua:

* Plataforma.
* Finalidade.
* Link oficial.
* Necessidade de conta.
* Plano recomendado.
* Custo.
* Credenciais necessárias.
* Permissões mínimas.
* Procedimento de configuração.
* Procedimento de teste.
* Dependências.
* Possíveis verificações cadastrais.
* Status atual.

Considere Hotmart, Meta Business, Cloudflare, Supabase, serviços de e-mail e analytics.
Não solicite plataformas que não sejam necessárias ao primeiro produto.
Não crie contas nesta etapa.
23. Testes obrigatórios
Execute testes de ponta a ponta em ambiente controlado:

1. Acesso à página de vendas.
2. Navegação mobile e desktop.
3. Seleção do produto.
4. Redirecionamento para checkout de teste ou simulação local.
5. Recebimento de evento de pagamento simulado.
6. Validação do evento.
7. Criação do pedido.
8. Liberação de acesso.
9. Preparação do e-mail de confirmação.
10. Acesso ao produto.
11. Registro financeiro.
12. Atendimento ao cliente.
13. Processamento duplicado.
14. Falha na entrega.
15. Recuperação de falha.
16. Reembolso simulado.
17. Atualização do acesso.
18. Atualização do dashboard.
19. Registro de logs.
20. Bloqueio de acesso não autorizado.

Execute também build, lint, verificação de tipos, testes unitários, testes de integração e auditoria de segurança.
Utilize dados de teste claramente identificados.
Não realize cobranças reais.
Não declare uma integração externa funcional sem realizar seu teste efetivo após a conexão.
24. Execução autônoma
Utilize Claude Code, OpenBot, agentes especializados, skills, MCPs, scripts e ferramentas disponíveis.

* Não dependa do modo Cowork.
* Não interfira no meu mouse ou teclado.
* Não contrate novas inteligências artificiais.
* Não contrate serviços pagos.
* Não crie contas externas.
* Não execute gastos.
* Não publique páginas ou produtos.
* Não envie mensagens reais.
* Não realize cobranças.
* Não faça commits ou pushes sem autorização.
* Não modifique outros projetos.
* Não integre com AI-Ultimate.

Resolva problemas técnicos reversíveis autonomamente.
Registre dependências externas e continue executando atividades independentes.
Quero implementação funcional, não apenas planejamento.
25. Entrega final
Crie o arquivo ETAPA_08_REPORT.md contendo:

1. Arquitetura comercial implementada.
2. Páginas de vendas desenvolvidas.
3. Templates de funis.
4. Estrutura de checkout.
5. Sistema de entrega.
6. Área de membros, quando aplicável.
7. Ofertas complementares.
8. Automação de e-mails.
9. Atendimento.
10. Recuperação de carrinhos.
11. Tracking.
12. Command Center.
13. Integração com agentes.
14. Integração com Obsidian.
15. Resultados dos testes.
16. Auditoria de segurança.
17. Problemas corrigidos.
18. Custos previstos.
19. Integrações pendentes.
20. Instruções de execução.
21. Capturas de tela reais.
22. Próximos passos.

Atualize README.md, ARCHITECTURE.md, ROADMAP.md, CHECKPOINT.md e DECISIONS.md.
Disponibilize o sistema funcionando localmente para minha avaliação.
Antes de finalizar, revise novamente toda a implementação e corrija problemas críticos.
Não declare o MoneyEngine comercialmente operacional enquanto pagamentos, hospedagem, entrega e demais integrações externas não estiverem conectados e testados.
O resultado esperado é uma infraestrutura comercial funcional em ambiente local, reutilizável, segura e preparada para receber as integrações reais da Etapa 09.
