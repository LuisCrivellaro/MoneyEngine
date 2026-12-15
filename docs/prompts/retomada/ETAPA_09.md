# MONEYENGINE — ETAPA 09: CONTAS E INTEGRAÇÕES EXTERNAS

## 1. Missão

Repositório:
https://github.com/LuisCrivellaro/MoneyEngine

Conecte toda a infraestrutura comercial do MoneyEngine às plataformas externas necessárias para comercializar nosso primeiro produto digital.

Recupere o contexto através do CLAUDE.md, AI_HANDOFF.md, CHECKPOINT.md, ETAPA_08_REPORT.md, INTEGRATION_SETUP.md e MoneyEngine Brain.

Verifique se as etapas anteriores estão efetivamente concluídas.

Utilize Claude Code, OpenBot, agentes especializados, skills e MCPs existentes.

## 2. Planejamento das integrações

Analise quais plataformas são realmente necessárias ao primeiro produto.

Para cada plataforma, apresente:

- Finalidade.
- Link oficial.
- Plano recomendado.
- Custo.
- Necessidade de autenticação.
- Permissões necessárias.
- Dependências.
- Configurações.
- Status.
- Procedimento de teste.

Priorize ferramentas gratuitas e aproveite as contas existentes.

Não crie contas desnecessárias.

## 3. Hotmart

Configure a integração comercial com a Hotmart, desde que o produto seja compatível com suas regras atuais.

Prepare:

- Cadastro do produtor.
- Cadastro do produto.
- Descrição comercial.
- Identificação do fornecedor.
- Configuração de preço.
- Ofertas.
- Checkout.
- Meios de pagamento.
- Entrega digital.
- Order bumps, quando aplicáveis.
- Upsells, quando aplicáveis.
- Webhooks.
- Pagamentos aprovados.
- Pagamentos pendentes.
- Reembolsos.
- Cancelamentos.
- Chargebacks.
- Assinaturas, quando aplicáveis.
- Reconciliação financeira.

Consulte a documentação oficial atual e utilize apenas mecanismos suportados.

Solicite ao proprietário que realize diretamente as verificações cadastrais, fiscais, bancárias e de identidade.

Não solicite senhas ou códigos de autenticação pelo chat.

Não publique o produto comercialmente nesta etapa.

## 4. Cloudflare e hospedagem

Avalie a infraestrutura mais econômica para hospedar o produto e suas páginas comerciais.

Configure, conforme necessário:

- Cloudflare Pages ou Workers.
- Cloudflare R2.
- DNS.
- HTTPS.
- Domínio ou subdomínio.
- CDN.
- Cache.
- Proteções de segurança.
- Variáveis de ambiente.
- Logs.
- Ambiente de homologação.
- Ambiente de produção.
- Estratégia de rollback.

Priorize o plano gratuito.

Não compre domínios ou contrate planos pagos sem aprovação.

Não publique recursos comerciais em produção sem autorização.

## 5. Supabase e banco de dados

Caso o produto necessite de infraestrutura de banco de dados, configure:

- PostgreSQL.
- Autenticação.
- Migrações.
- Row Level Security.
- Controle de acesso.
- Armazenamento de arquivos.
- Cadastro de clientes.
- Registro de compras.
- Liberação de produtos.
- Licenças.
- Reembolsos.
- Logs.
- Backup.
- Recuperação de dados.

Teste o isolamento entre usuários.

Nunca exponha chaves administrativas no frontend.

Não utilize o Obsidian como banco de dados transacional.

## 6. Meta Business e Meta Ads

Prepare a estrutura de publicidade:

- Portfólio empresarial.
- Conta de anúncios.
- Página comercial.
- Instagram comercial, quando necessário.
- Pixel ou conjunto de dados.
- Gerenciador de eventos.
- Conversions API, quando aplicável.
- Verificação de domínio, quando exigida.
- Eventos de conversão.
- UTMs.
- Permissões de acesso.
- Integração com o Traffic Manager.

Solicite a participação do proprietário nas verificações e autorizações necessárias.

Não crie identidades falsas.

Não tente contornar restrições de contas.

Não publique anúncios.

Não gaste dinheiro.

## 7. E-mails e atendimento

Configure um serviço de comunicação adequado, priorizando alternativas gratuitas.

Prepare:

- Confirmação de compra.
- Liberação de acesso.
- Recuperação de senha.
- Onboarding.
- Suporte.
- Atualizações.
- Recuperação de carrinhos autorizada.
- Solicitações de reembolso.

Configure SPF, DKIM e DMARC, conforme a infraestrutura utilizada.

Teste o envio exclusivamente para destinatários autorizados.

Respeite privacidade, consentimento e descadastramento.

Não integre WhatsApp ou outros canais sem necessidade comercial demonstrada.

## 8. Analytics e automações

Configure:

- Eventos de navegação.
- Origem de tráfego.
- Visualizações.
- Início de checkout.
- Compras aprovadas.
- Reembolsos.
- Conversões.
- Identificadores de campanhas.
- Deduplicação de eventos.

Integre os serviços ao OpenBot e aos workflows existentes.

Utilize n8n somente quando trouxer benefício real.

Não crie sistemas redundantes de automação.

## 9. Segurança das credenciais

Todas as credenciais deverão ser armazenadas em mecanismos seguros.

Utilize:

- Variáveis de ambiente.
- Arquivos locais ignorados pelo Git.
- Gerenciadores de segredos.
- Tokens com permissões mínimas.
- Separação entre teste e produção.

Atualize o .env.example apenas com nomes de variáveis e exemplos não sensíveis.

Nunca registre senhas, tokens ou chaves reais no GitHub, Obsidian, relatórios ou logs.

Não reutilize sessões ou credenciais pessoais de terceiros.

## 10. Testes obrigatórios

Teste:

- Conectividade das integrações.
- Autenticação.
- Banco de dados.
- Hospedagem de homologação.
- Certificado HTTPS.
- Webhooks.
- Autenticidade dos eventos.
- Processamento duplicado.
- Liberação de acesso.
- Revogação de acesso.
- E-mails.
- Tracking.
- Permissões.
- Comunicação com os agentes.

Utilize sandbox, eventos oficiais de teste ou simulações locais claramente identificadas.

Não realize compras reais sem autorização.

Não declare integrações simuladas como integrações reais.

## 11. Execução

Execute autonomamente todas as atividades técnicas que não dependam de autorização externa.

Quando precisar de uma ação humana, informe:

- Plataforma.
- Link oficial.
- Ação exata.
- Motivo.
- Permissão necessária.
- Próxima atividade.

Continue executando as tarefas independentes.

Não dependa do Cowork.

Não contrate serviços pagos.

Não modifique outros projetos.

## 12. Entrega final

Crie ETAPA_09_REPORT.md contendo:

- Plataformas configuradas.
- Integrações funcionais.
- Integrações pendentes.
- Testes executados.
- Evidências.
- Custos atuais.
- Limites dos planos.
- Configurações necessárias.
- Ações humanas pendentes.
- Riscos.
- Próximos passos.

Atualize INTEGRATION_SETUP.md, CHECKPOINT.md, ROADMAP.md e AI_HANDOFF.md.

Registre os aprendizados no MoneyEngine Brain.

O objetivo é deixar a infraestrutura comercial conectada às plataformas reais, com os recursos necessários testados e preparada para a criação das campanhas.

Não ative vendas ou campanhas sem autorização do proprietário.