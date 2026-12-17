# b01 Confeitaria e food: estrutura comercial preliminar (Etapa 07)

Autor: copywriter. Data: 2026-12-13. Status: RASCUNHO, tudo HIPÓTESE de mensagem. Nada publicado, enviado nem gravado no cofre ou na fila. Publicar, abrir checkout, enviar e-mail e gastar dependem do Luis e da auditoria.

Base: `docs/etapa06/funil-finalistas.json` (b01 e correcoesAuditoria), `auditoria.json` (A01, A03, A06 a A10, A14), `trafego-validacao.json` (validationPlan) e skill `moneyengine-compliance`. Datas de fonte: 2026-12-13.

Convenção: **FATO** tem fonte; **HIPÓTESE** não foi testada; **DECISÃO DO LUIS** precisa de aprovação antes de valer.

## 0. O que o MVP tem (única base para benefícios)

Só estas funções podem aparecer como benefício. O que não está aqui não entra em página, anúncio, e-mail nem tela.

1. Cadastro de insumos com preço e conversão de unidades (kg, g, litro, ml, unidade).
2. Ficha técnica de receita: ingredientes, rendimento, perda, custo total e custo por porção.
3. Custos fixos com rateio.
4. Preço por canal (balcão, WhatsApp, iFood, cartão, Pix) pela fórmula preço = custo / (1 - taxas - imposto - margem), com margem sobre o preço (não markup) e taxas editáveis, datadas e com fonte.
5. PDF de orçamento e de cardápio, com o nome do negócio e o contato da usuária (sem logotipo: o gerador de PDF não leva imagem; achado A01 da auditoria).
6. Backup cifrado por arquivo (exportar e importar).
7. PWA instalável, sem login, dados no aparelho, funciona sem internet depois de instalado.

Fora do MVP, e dito como tal: estoque, nota fiscal, pedidos, sincronização entre aparelhos, integração com iFood, conta na nuvem, recuperação de dados sem o arquivo de backup.

## 1. Preço do produto principal

**Mantenho R$ 49, pagamento único, como hipótese.** (HIPÓTESE; decisão do Luis.)

- Faixa lida na Fase C: planilhas R$ 8,99 a R$ 97 únicos; apps R$ 14,90 a R$ 39,90 por mês (anual R$ 99,90 a R$ 299,90); CalcFood Pro R$ 99,99 por mês (fonte: b01 e Fase C, 2026-12-13). R$ 49 fica abaixo de um ano de qualquer app lido e abaixo da PreçoFácil (R$ 97).
- Líquido estimado após Hotmart (9,9% + R$ 2,49): cerca de R$ 41,66, antes de imposto (FATO das premissas; conta conferida pela auditoria).
- Teto de CAC: equilíbrio R$ 32,79; com 20% de margem R$ 22,99 (CLI, hipóteses de imposto 6% e reembolso 7%). O preço baixo é o que mais limita tráfego pago; por isso orgânico primeiro.
- Na pré-venda, o preço é o mesmo R$ 49. Sem "de R$ X por R$ Y" riscado e sem contador. Se o Luis decidir subir depois do lançamento (R$ 59 a R$ 69), a página só diz o preço vigente; "preço de lançamento" só se houver data real de fim escrita na página e respeitada.
- Teste de preço (R$ 39 contra R$ 59) só com tráfego real e aprovação; com pouco volume, é indício, não prova.
- Parcelamento do checkout: se ativado, mostrar número e valor das parcelas, total e juros (CDC art. 52).

## 2. Proposta de valor

Para confeiteira, doceira e pequena cozinha que vende por WhatsApp, balcão e às vezes iFood, o app calcula o custo de cada receita e o preço de cada canal descontando taxas, imposto e margem pela divisão (custo / (1 - taxas - imposto - margem)), com pagamento único e os dados no seu aparelho, em vez de planilha que você mesma monta e mensalidade.

Versão curta para a página: "Descubra o preço que cobre custo e taxa em cada canal. Pagamento único, dados no seu aparelho."

Não promete lucro, venda nem economia. Entrega: o preço mínimo que cobre custo, taxa e a hora que a usuária informar.

### Headlines candidatas (sem iFood como eixo, A08)

1. Preço certo por canal: a taxa se divide, não se soma.
2. Ficha técnica, custo por porção e preço por canal em um app, com pagamento único.
3. Quanto custa uma fatia, de verdade? Calcule com os seus preços.

Subheadline sugerida: "Cadastre insumos, monte a ficha técnica e veja o preço mínimo para balcão, WhatsApp, iFood, cartão e Pix. Seus dados ficam no seu aparelho. Não afiliado ao iFood."

## 3. Posicionamento

- **Categoria:** calculadora de preço e ficha técnica para quem vende comida, de uso único, sem conta.
- **Frente a quem:** (a) planilha própria ou comprada, (b) planilhas e calculadora grátis do iFood Parceiros, (c) apps por mensalidade com plano grátis limitado.
- **Escolha de público:** a usuária que vende em mais de um canal e quer conta pronta e PDF. Quem vende só no iFood e a planilha grátis resolve não é o público, e a página diz isso.
- **Tom:** direto, demonstração antes de adjetivo. Diferenciação é 2/5 na avaliação; a página se apoia em demonstração gravada, não em "o melhor".
- **Marca sem rosto;** voz de IA identificada quando houver; todo número de tela rotulado "exemplo".
- **iFood:** citado só como canal e como fonte, sem logo nem identidade visual, com "não afiliado ao iFood" na página, nos criativos e no rodapé do app.

## 4. Benefícios (todos verificáveis no MVP)

| Benefício | Função que o sustenta |
|---|---|
| Sabe quanto custa uma porção, com perda e rendimento | Ficha técnica (item 2) |
| Digita 200 g de um insumo cadastrado em kg sem fazer conta | Conversão de unidades (item 1) |
| Divide o custo fixo entre os produtos | Rateio (item 3) |
| Vê o preço mínimo para cada canal com a fórmula visível | Preço por canal (item 4) |
| Atualiza a taxa quando ela muda, vendo data e fonte | Taxas editáveis e datadas (item 4) |
| Envia orçamento e cardápio em PDF com o nome do negócio e o contato | PDF (item 5) |
| Guarda tudo no aparelho e leva para outro aparelho por arquivo | Backup cifrado (item 6) |
| Paga uma vez | Modelo de venda |

Não listar como benefício: "mais lucro", "nunca mais perde dinheiro", "mais seguro que a nuvem", "controle de estoque", "nota fiscal", "tempo de cálculo em X minutos" (A10, sem medição no protótipo).

## 5. Diferenciais reais (e limites)

1. **Vários canais na mesma tela** (balcão, WhatsApp, iFood, cartão, Pix). A planilha de precificação do iFood Parceiros cobre taxa de venda no iFood; a página dela não cita taxa de cartão nem vários canais (auditoria, 2026-12-13). Dizer "nas páginas que li", não "o iFood não faz".
2. **Ficha técnica e preço no mesmo lugar**, com PDF de orçamento e cardápio.
3. **Pagamento único**, contra apps de R$ 14,90 a R$ 39,90 por mês.
4. **Sem login e dados no aparelho**: sem conta, sem servidor com receitas. O servidor só tem o e-mail de compra e o estado da licença.
5. **Taxas com data e fonte**, editáveis.

Limites ditos de frente: sem sincronização entre aparelhos; sem estoque nem nota fiscal; dados se perdem se o aparelho for perdido e não houver backup; concorrentes salvam na nuvem já no plano grátis. Não alegar "único", "melhor" nem "mais seguro".

## 6. Objeções e respostas

| Objeção | Resposta (texto de página/FAQ) |
|---|---|
| **"O iFood dá planilha grátis."** [A01] | Dá, e é boa para quem vende só no iFood. O iFood Parceiros oferece calculadora, planilha de precificação e ficha técnica gerencial grátis, pedindo nome e e-mail (blog-parceiros.ifood.com.br/planilhas, lido em 2026-12-13). Se uma delas resolve o seu caso, use. Este app serve a quem quer, num lugar só, o custo por porção e o preço de balcão, WhatsApp, iFood, cartão e Pix, com PDF de orçamento e dados no aparelho, sem montar fórmula. Não é afiliado ao iFood. Na pergunta das entrevistas: "por que não a planilha ou a calculadora grátis do iFood?" (A06). |
| "Já tenho minha planilha." | Se funciona, não troque. O app serve a quem cansou de manter fórmula de conversão, perda e rateio. A demonstração mostra a diferença; a página não diz que é melhor para todos. |
| "E se eu perder meus dados?" [A03] | Os dados ficam só no seu aparelho, sem servidor e sem login. Por isso o app mostra o lembrete de backup e exporta um arquivo cifrado que você guarda onde quiser. No iPhone, o navegador pode apagar dados de sites que não foram instalados: instale na tela inicial. Sem o arquivo de backup não há como recuperar (limite dito). Não alegar que é mais seguro que nuvem. |
| "As taxas do iFood mudam." | Mudam, e as fontes divergem (3,2% contra 3,5% de pagamento online, 23% de exemplo no blog). Por isso a taxa é editável, mostra data e fonte, e a conta final usa a do seu plano. A página declara por quanto tempo atualizamos as taxas padrão (seção 11). |
| "Vou pagar e não vender mais." | O app não vende por você. Ele mostra o preço mínimo que cobre custo, taxa e a hora que você informar. Sem promessa de lucro. Você tem o direito de arrependimento de 7 dias, e na pré-venda a garantia cobre a entrega mais 7 dias (seção 7). |
| "Não confio em pagar por algo que ainda não existe." | Pré-venda declarada como tal: data de entrega escrita, reembolso total até 7 dias depois de você receber o acesso, demonstração gravada da tela. Se a entrega atrasar, você pode pedir o reembolso (seção 7). |
| "Funciona no meu celular?" | Em navegador atual de Android e iPhone, instalável na tela inicial. Lista de aparelhos testados só depois do teste real (HIPÓTESE até lá). |
| "É nota fiscal?" | Não. Não emite nota fiscal nem calcula imposto. |

## 7. Oferta de lançamento honesta (pré-venda)

- **O que é:** pré-venda do app em desenvolvimento, com R$ 49 único, acesso na data de entrega.
- **Data de entrega:** `[DATA DE ENTREGA: DECISÃO DO LUIS, depois da estimativa do Product Developer]`. A página e o checkout escrevem a mesma data. Atraso é avisado por e-mail aos compradores, com opção de reembolso total.
- **Garantia:** reembolso total, sem perguntas, até **7 dias depois do acesso liberado**, ou seja, a janela cobre da compra até a data de entrega + 7 dias (A07). Texto: "Direito de arrependimento de 7 dias, contados do dia em que você recebe o acesso, e a pré-venda é reembolsável até lá." Não chamar de "garantia incondicional" nem de bônus: o piso de 7 dias é lei (CDC art. 49).
- **Bloqueio antes de publicar:** conferir a política da Hotmart para vender produto ainda não entregue e como configurar a garantia para cobrir entrega + 7 dias; se a Hotmart não permitir, compromisso de reembolso manual por escrito, igual na página e no checkout. Sem isso, não publicar (A07).
- **Sem escassez:** sem contador, sem "últimas vagas", sem "só hoje", sem preço riscado. Se houver limite real (ex.: "as 30 primeiras compradoras recebem X"), só se o limite existir, estiver escrito e for cumprido; hoje, não há.
- **Sem depoimento nem número de compradoras.** Prova disponível: demonstração gravada com dados fictícios e rotulados, fórmula visível, fontes datadas.
- **Bônus:** nenhum prometido. Modelos de ficha (seção 8) só se existirem.
- **Lista de espera:** opt-in explícito, política de privacidade, descadastro em um clique (A14).

Texto-base da caixa de preço (pré-venda):

> Acesso ao app, pagamento único de R$ 49. Em desenvolvimento: entrega prevista em [data]. Reembolso total até 7 dias depois de você receber o acesso. Taxas padrão atualizadas por 12 meses (veja como). Não emite nota fiscal. Não afiliado ao iFood.

## 8. Funil de pedido

| Peça | Decisão | Motivo |
|---|---|---|
| **Order bump** | **Condicional.** Pacote de modelos de ficha técnica já preenchidos (bolo, brigadeiro, salgado, marmita), R$ 12, desmarcado por padrão (cerca de 24% de R$ 49). Só entra se o conteúdo for original, testado no app e existir na data de entrega; se não, sem bump. | Benefício real: pula o cadastro inicial de receitas comuns. Os valores dos modelos são exemplos editáveis, não preço de mercado: rotular. Não está na pré-venda, a menos que já esteja pronto. |
| **Upsell** | **Não.** | Não há versão maior real no MVP. "Plano Pro" sem função seria enfeite. Reavaliar quando existir estoque ou pedidos. |
| **Downsell** | **Não.** | Sem upsell não há recusa a amortecer; o preço já é baixo. Parcelamento do checkout, se o Luis ativar, com número, valor e total. |
| **Cross-sell** | **Não agora.** | Não existe outro produto. Só para quem comprou, e só quando existir (b02 ou módulo de documentos). Não oferecer o que não existe. |
| **Assinatura opcional** | **Não.** | Contradiz a mensagem de pagamento único. O custo recorrente de manter as taxas é coberto pela política da seção 11, não por mensalidade. Se um dia houver serviço com custo real (ex.: sincronização na nuvem), avaliar à parte, com preço e cancelamento claros. |

## 9. Política de suporte

- **Canal único:** e-mail de suporte `[ENDEREÇO: DECISÃO DO LUIS]` (WhatsApp só se o Luis decidir e conseguir atender). O canal e o endereço aparecem na página, no e-mail de entrega e dentro do app.
- **Prazo de resposta proposto:** até 2 dias úteis (HIPÓTESE; proponho 2 em vez do 1 do plano anterior para só prometer o que dá para cumprir; o Luis confirma). Dias úteis, horário de Brasília, sem plantão.
- **O que cobre:** instalar o PWA (Android e iPhone), ativar a licença, exportar e importar backup, cadastrar insumos e conversões, editar taxas e canais, gerar PDF, erro do app, pedido de reembolso.
- **O que não cobre:** consultoria de preço ("quanto devo cobrar"), contabilidade e imposto, nota fiscal, recuperação de dados sem arquivo de backup, aparelhos ou navegadores sem suporte a PWA, uso das planilhas do iFood.
- **Reembolso:** pedido por e-mail ou pelo painel da Hotmart dentro do prazo, tratado sem justificativa.
- **Registro:** dúvidas recorrentes viram melhoria do app e do FAQ (Customer Success).

## 10. Condições de entrega

1. **Compra** pela Hotmart (conta e oferta dependem do Luis).
2. **E-mail da Hotmart** com o link do app e o **código de licença** (ou, se a licença só puder sair por mensagem do próprio sistema, por e-mail do serviço de licença, descrito no checkout). Na pré-venda, o e-mail de confirmação diz a data de entrega e o que acontece até lá; o acesso chega quando o app estiver pronto.
3. **Instalação:** abrir o link no navegador do celular, escolher "Instalar app" ou "Adicionar à tela inicial" (no iPhone, pelo Safari, "Compartilhar > Adicionar à Tela de Início"), colocar o código. A licença é checada online na ativação e em conferências periódicas; no dia a dia, o app funciona sem internet. Quantidade de aparelhos por código: `[DECISÃO DO LUIS]` (proposta: 2, para celular e computador; HIPÓTESE).
4. **Dados:** ficam só no aparelho. O servidor guarda o e-mail de compra e o estado da licença; não recebe receitas, preços nem clientes.
5. **Reembolso:** a licença é revogada na **próxima conferência online**. Os dados continuam no aparelho dela, e o backup continua legível. Se o app abrir sem internet antes da conferência, ainda abre; após confirmar a revogação, a versão atual volta ao modo demonstração. O titular ainda deve definir se esse comportamento será mantido. Texto honesto: "Se você pedir reembolso, o acesso é encerrado na próxima vez que o app conferir a licença pela internet. Seus dados continuam no seu aparelho."
6. **Atualizações do app:** chegam sozinhas pelo navegador quando há internet.

## 11. Prazo de atualização das taxas padrão (A14)

Proposta (DECISÃO DO LUIS): **as taxas padrão (iFood, cartão, Pix) são conferidas contra as fontes públicas a cada 3 meses e atualizadas, por 12 meses a partir da compra** (para a pré-venda: a partir da data de entrega). Cada taxa mostra a data da última conferência e o link da fonte. Depois dos 12 meses, o app continua funcionando e as taxas continuam editáveis por você; não se promete mais atualização automática. Texto na página e no checkout: "Atualizamos as taxas padrão por 12 meses. Depois disso, você edita as suas." Só declarar um prazo que o Luis consiga cumprir; o prazo é custo real sem receita recorrente.

## 12. Textos de interface

Curtos, sem promessa de lucro, sem iFood como parceiro.

### Onboarding (3 passos)

1. **Instale no celular.** "Adicione o app à tela inicial. Assim o navegador não apaga seus dados." Botão: "Como instalar".
2. **Cadastre o primeiro insumo.** "Informe nome, quantidade comprada e preço. Você pode usar kg, g, litro, ml ou unidade." Botão: "Cadastrar insumo". Link: "Usar receita de exemplo".
3. **Guarde um backup.** "Seus dados ficam só neste aparelho. Exporte um arquivo de backup de vez em quando." Botão: "Exportar backup". Link: "Fazer depois".

Rodapé do onboarding: "Valores de exemplo não são recomendação de preço."

### Telas vazias

- **Insumos:** "Nenhum insumo ainda. Comece pelo que você mais usa: farinha, açúcar, chocolate. [Cadastrar insumo]"
- **Receitas:** "Nenhuma receita. Monte a ficha técnica com os insumos, o rendimento e a perda. [Nova receita]"
- **Receita sem ingredientes:** "Adicione os ingredientes para ver o custo por porção."
- **Custos fixos:** "Sem custos fixos. Aluguel, gás, internet e embalagem fixa entram aqui para ratear entre os produtos. Pode deixar vazio. [Adicionar custo]"
- **Canais e taxas:** "Informe a taxa de cada canal. Use a do seu plano ou maquininha. As taxas padrão são de exemplo, têm data e fonte, e você pode editar. [Editar taxas]"
- **Preço por canal (sem receita):** "Escolha uma receita para ver o preço mínimo em cada canal."
- **Aviso na tela de taxas:** "Taxa de [canal]: [valor]%, conferida em [data]. Fonte: [link]. Confira a do seu plano. Não afiliado ao iFood."
- **PDF (sem itens):** "Selecione receitas para montar o cardápio ou o orçamento. [Selecionar]"
- **PDF, antes de gerar:** "Este PDF mostra os preços que você definiu. Não é nota fiscal."
- **Backup (nunca exportado):** "Você ainda não fez backup. Se perder o aparelho, os dados não podem ser recuperados. [Exportar agora]"
- **Backup (depois de exportar):** "Último backup: [data]. Guarde o arquivo fora do aparelho."
- **Licença expirada/revogada:** "A licença não está mais ativa. Seus dados continuam neste aparelho e você pode exportar o backup. Dúvidas: [e-mail de suporte]."
- **Rodapé fixo (Sobre):** "Calcula com os dados que você informa. Não emite nota fiscal nem calcula imposto. Não afiliado ao iFood."

## 13. Promessas feitas e como o produto as cumpre

| Promessa | Cumprimento |
|---|---|
| Custo por porção com perda e rendimento | Ficha técnica (MVP 2) |
| Preço por canal pela fórmula de divisão | MVP 4; teste de unidade `exemplo do comercial: 60 / 0,77 = R$ 77,93` (77,922… arredondado para cima) em `test/domain.test.ts` |
| Taxas editáveis, datadas, com fonte | MVP 4 |
| PDF de orçamento e cardápio | MVP 5 |
| Dados no aparelho, backup cifrado | MVP 6 e 7 |
| Pagamento único | Oferta; sem cobrança recorrente |
| Entrega na data e reembolso | Decisão e processo do Luis; depende de Hotmart |
| Atualização de taxas por 12 meses | Compromisso operacional do Luis |

## 14. Pendências e pontos que dependem do Luis

1. Data de entrega da pré-venda e política da Hotmart para produto não entregue (A07, bloqueia publicação).
2. Prazo de atualização das taxas (12 meses proposto) e canal de suporte, prazo e endereço.
3. Número de aparelhos por licença e comportamento de licença revogada.
4. Order bump: só se o pacote de modelos existir e for original.
5. Política de privacidade e opt-in da lista de espera (A14).
6. Conferir as políticas de PI e de atributos pessoais da Meta e da Hotmart (A08, A09) e assinatura do checklist pelo Auditor antes de publicar.
7. Testar R$ 49 contra R$ 39 e R$ 59 apenas com tráfego real e aprovação.
8. Aparelhos e navegadores compatíveis: só listar depois de teste real.
9. Revisar com o Auditor: nenhuma afirmação sem fonte, nenhum depoimento, nenhum número de cliente, nenhuma escassez.
