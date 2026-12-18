# Prontidão e homologação do lançamento orgânico da Calda

18/12/2026. Estado real, conferido no código e nos arquivos, não em relatórios antigos. Nenhuma compra, reembolso, e-mail real ou publicação foi feito.

## 1. Prontidão (o que o comprador vê e o que sustenta a venda)

| Item | Estado | Falta |
|---|---|---|
| Página de vendas | Pronta (`sales/page.json`, sem PENDENTE); e2e com axe sem violação | Revisão final do Luis |
| Descrição e preço | R$ 49 em `commerce.json`, oferta em rascunho | Luis aprovar o preço e ativar a oferta |
| Checkout | Fluxo de teste completo; Hotmart real não cadastrada | Produto, oferta e link na Hotmart |
| Termos de uso | `public/termos.html` com PENDENTE (preço, reembolso, fornecedor) | Dados do fornecedor + revisão profissional |
| Privacidade | `public/privacidade.html` com PENDENTE (responsável, CNPJ, hospedagem e retenção) | Idem, mais o nome da hospedagem escolhida |
| Fornecedor | `configs/brands.json` sem razão social, documento nem e-mail | Decisão do Luis (CPF ou CNPJ) |
| Suporte | Base de conhecimento pronta; e-mail de suporte vazio; prazo de resposta PENDENTE | E-mail de suporte e prazo (proposta: 2 dias úteis) |
| Garantia e reembolso | 7 dias pelo CDC; reembolso revoga a licença (testado) | Texto da pré-venda: proposta de não fazer pré-venda |
| Entrega | Licença assinada, e-mail e área do cliente; app servido em `/apps/b01-confeitaria/` | Chave de licença de produção (Luis) |
| Experiência do comprador | Compra, e-mail de acesso, área do cliente, ativação e troca de celular testadas em teste | Compra real do passo 8 |
| Compatibilidade | Testado no Edge (Chromium) em 360 px e 1280 px | Safari/iPhone e um Android real não testados: são o passo 8 |
| Monitoramento de erros | `/saude` para monitor externo; logs do servidor no painel da hospedagem; alerta por e-mail opcional | Escolher um monitor grátis (exige conta) |
| Divulgação orgânica | Rascunhos de criativos e calendário (Etapa 10); nada publicado | Aprovação de cada peça (A9) |

`npm run me -- sales check` lista os 7 bloqueios de código que impedem a publicação. Os mesmos aparecem como `AINDA NÃO VENDE` quando o servidor sobe em produção.

## 2. Plano de homologação em 12 passos

Passos 1 a 3 são decisões e contas. Os passos 4 a 11 testam no ambiente real. O passo 12 libera a venda. Cada passo só começa com o anterior concluído e a evidência guardada (print ou saída do comando, sem dado de cliente).

| # | Passo | Quem | Custo ou risco | Evidência |
|---|---|---|---|---|
| 1 | Decidir preço, garantia, fornecedor (CPF/CNPJ), e-mail e prazo de suporte; aprovar a [política financeira](politica-financeira.md) | Luis | nenhum | `brands.json`, `commerce.json` e `finance-policy.json` preenchidos; `sales check` sem "fornecedor" nem "PENDENTE" |
| 2 | Confirmar o enquadramento fiscal e a nota fiscal com o contador | Luis + contador | honorário | resposta às 6 perguntas da política |
| 3 | Registrar o domínio e criar a conta na hospedagem (com 2FA) | Luis | R$ 40/ano + cerca de R$ 31/mês | domínio ativo; projeto criado |
| 4 | Gerar a chave de licença de produção, preencher `config.producao.ts` e fazer o deploy com `SALES_PRODUCTION_APPROVED=sim` | Luis (chave e segredos); código pronto | baixo: ainda não vende | `/saude` com `environment: producao`; HTTPS; app abre em `/apps/b01-confeitaria/`; logs com `AINDA NÃO VENDE` |
| 5 | Resend: domínio com SPF, DKIM e DMARC verificados; `integrations check email`; ligar `email.enabled` | Luis (conta e DNS) | baixo (plano grátis) | check "Validado"; e-mail de teste recebido sem cair no spam |
| 6 | Hotmart: produto privado, oferta, checkout, webhook com os 10 eventos e "evento de teste" do painel | Luis | nenhum | central mostra "Validado em produção" para a Hotmart |
| 7 | Revisar termos, privacidade e página com os dados reais; conferir no celular | Luis (+ revisão profissional) | nenhum | `sales check` sem bloqueios, salvo "oferta não ativa" |
| 8 | **Compra real** de baixo valor pelo próprio Luis, num Android e num iPhone: e-mail, área do cliente, ativação do app | Luis (**autorização expressa**) | taxa da Hotmart sobre a compra | pedido aprovado, licença ativa nos dois aparelhos |
| 9 | **Reembolso real** dessa compra: licença revogada no app na próxima abertura com internet | Luis (**autorização expressa**) | a taxa pode não voltar (conferir) | `revoked.json` com a licença; app mostra acesso encerrado |
| 10 | Conciliar taxa, imposto e repasse com o relatório da Hotmart (`me sales reconcile --file`) | Luis + Financial Analyst | nenhum | diferença zero ou explicada |
| 11 | Backup e volta: restaurar o backup do disco num serviço separado e voltar uma versão do app | Luis (painel) | poucos minutos de serviço extra | banco restaurado abre com o pedido do passo 8 |
| 12 | Liberação: novo parecer de auditoria, aprovação escrita do Luis, oferta ativa e produto público na Hotmart, divulgação orgânica | Luis | nenhum anúncio | decisão em DECISIONS.md e no cofre |

Casos que a Hotmart não deixa provocar de propósito (chargeback, protesto, boleto vencido) continuam cobertos só pelo simulador e pelos testes automatizados. Se algum acontecer de verdade, o tratamento é conferido e registrado no primeiro caso.
