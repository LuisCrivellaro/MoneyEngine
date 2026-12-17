# PRD: b01, precificação e ficha técnica para confeitaria e food

Versão 1, 2026-12-13. Decisão: D-038 (o Luis escolheu a b01). Base: [ETAPA_06_REPORT.md](../../ETAPA_06_REPORT.md), [docs/etapa06/fase-c/b01.json](../../docs/etapa06/fase-c/b01.json), [auditoria](../../docs/etapa06/auditoria.json). Nome comercial e identidade: [design/brand.md](design/brand.md). Estrutura comercial: [comercial.md](comercial.md).

FATO = lido em fonte com data. HIPÓTESE = não testado. Nada aqui é validação comercial: só vendas reais validam.

## 1. Nome do produto
Nome comercial definido pelo Designer em [design/brand.md](design/brand.md). Identificador interno: `b01-confeitaria`.

## 2. Descrição
App que funciona no navegador do celular ou do computador (PWA), instalável na tela inicial, sem login e sem servidor de dados. A cliente cadastra insumos e receitas e vê o custo por porção e o preço de venda em cada canal (balcão, WhatsApp, iFood, cartão, Pix), com as taxas que ela mesma informa. Gera PDF de orçamento ou cardápio. Os dados ficam no aparelho dela; o backup é um arquivo cifrado com senha.

## 3. Problema
Confeiteiras e pequenos negócios de comida precificam "no olho" ou somam a taxa do canal ao custo, o que dá preço errado (a calculadora oficial do iFood avisa isso; FATO, 2026-12-13). Planilhas exigem montar fórmulas; apps pagos cobram mensalidade. HIPÓTESE: parte desse público prefere pagar uma vez por uma ferramenta que faça a conta certa em todos os canais.

## 4. Público-alvo
Confeiteiras, doceiras, salgadeiras, marmitarias e pequenos delivery no Brasil, MEI ou informais, que vendem por WhatsApp, balcão e às vezes iFood. Usam principalmente o celular. ICP deduzido de preços e anúncios observados, sem entrevista (HIPÓTESE).

## 5. Proposta de valor
Saber o custo de cada receita e o preço certo em cada canal, com a conta de taxas feita do jeito certo (divisão, não soma), sem mensalidade e sem entregar os dados a ninguém. Sem promessa de lucro: a ferramenta calcula com os números que a cliente informa.

## 6. Diferenciais (e o que não é diferencial)
- **Reais:** preço por vários canais na mesma tela; taxas com data e fonte, editáveis; pagamento único; dados no aparelho, sem conta; PDF de orçamento; backup cifrado.
- **Não são diferenciais:** a fórmula (o iFood já ensina e dá planilha grátis de precificação e ficha técnica, auditoria A01); "mais seguro que nuvem" (concorrentes salvam na nuvem; local-first troca um risco por outro, auditoria A03). A comunicação não pode dizer o contrário.

## 7. Funcionalidades essenciais (obrigatórias no lançamento)
1. **Insumos:** nome, unidade de compra (kg, g, L, ml, unidade), quantidade da embalagem e preço pago. Conversão automática entre unidades da mesma grandeza.
2. **Receitas (ficha técnica):** itens com quantidade e unidade, rendimento (porções), perda em %, tempo de preparo e outros custos por receita (embalagem, gás). Resultado: custo total e custo por porção, com o detalhamento.
3. **Custos do negócio:** custos fixos mensais (lista), horas de produção por mês e valor da hora da cliente. O app rateia o fixo e a mão de obra pelo tempo de preparo de cada receita.
4. **Canais e preço:** canais com taxas percentuais e fixas, data da conferência e fonte; margem desejada e imposto sobre a venda configuráveis. Preço sugerido por porção em cada canal: preço = custo ÷ (1 − taxas − imposto − margem); a taxa fixa do canal entra uma vez por pedido: taxa fixa ÷ (mesmo divisor) (achado A03, Etapa 07). Aviso quando a taxa tem mais de 180 dias.
5. **PDF de orçamento ou cardápio:** receitas escolhidas, canal, nome do negócio e data. Gerado no aparelho.
6. **Backup e restauração:** arquivo cifrado com senha (PBKDF2 600 mil iterações + AES-GCM), lembrete quando o último backup tem mais de 30 dias (`BACKUP_REMINDER_DAYS` em src/domain/calc.ts), pedido de instalação na tela inicial e pedido de armazenamento persistente.
7. **Ativação:** código de licença assinado (Ed25519) conferido no aparelho, sem servidor. Sem código, **modo demonstração**: tudo funciona, limitado a 3 receitas e com "demonstração" no PDF. Lista pública de licenças revogadas conferida quando houver internet.
8. **Onboarding** de até 3 passos e estados vazios explicativos.

## 8. Funcionalidades futuras (fora do lançamento)
Sincronização entre aparelhos, estoque, pedidos e agenda, versão em espanhol (taxas de Rappi e Uber Eats não pesquisadas), importação de planilha, vários negócios, modelos de receitas prontos (só se forem originais e testados).

## 9. Jornada do usuário
Compra na Hotmart → recebe e-mail com link do app e código → abre o link no celular → onboarding (nome do negócio, valor da hora, instalar) → cadastra 3 a 5 insumos → cria a primeira receita → vê o preço por canal → ajusta as taxas do seu plano → gera PDF de orçamento → faz o primeiro backup.

## 10. Requisitos técnicos
- TypeScript sem dependências, `packages/factory` (dinheiro, taxas, armazenamento, backup, licença, PDF, i18n, PWA) e build estático `me products build b01-confeitaria`.
- IndexedDB como armazenamento; funciona offline depois da primeira visita (service worker com cache versionado).
- Funciona em Chrome Android, Safari iOS 16+ e navegadores de desktop atuais. Mobile primeiro, de 360 px de largura em diante.
- Hospedagem estática (Cloudflare Pages ou similar): pendente de conta, decisão do Luis.
- Valores em centavos inteiros; percentuais em pontos-base; arredondamento só no fim.

## 11. Requisitos de segurança
- Nenhum dado da cliente sai do aparelho; sem analytics de terceiros no lançamento.
- Política de segurança de conteúdo (CSP) restrita: só recursos do próprio domínio, sem script inline.
- Toda entrada validada (números, tamanhos de texto, arquivos de backup com formato e tamanho máximo).
- Licença: só a chave pública vai no app; a privada nunca entra no repositório.
- Backup: senha nunca gravada; erro de senha não revela conteúdo.
- Sem `innerHTML` com dado do usuário.

## 12. Modelo de monetização
Pagamento único pela Hotmart (licença vitalícia da versão 1 e atualizações das taxas padrão por 12 meses, prazo a confirmar pelo Luis). Sem mensalidade. Order bump e upsell só se houver benefício real ([comercial.md](comercial.md)).

## 13. Preço recomendado
HIPÓTESE de teste: **R$ 49 único** na pré-venda. Sensibilidade e cenários: [financeiro.md](financeiro.md). Preço final só com dados da fase 0.

## 14. Custos operacionais
Infra e IA por cliente: R$ 0 (estático, sem servidor). Taxa Hotmart 9,9% + R$ 2,49 por venda (FATO, 2026-12-13). Imposto conforme enquadramento do Luis (pendente). Suporte por e-mail (HIPÓTESE de minutos por venda). Detalhes em [financeiro.md](financeiro.md).

## 15. Critérios de aceitação
- Custo por porção e preço por canal batem com cálculo manual em casos de teste (unidades diferentes, perda, rateio, taxa fixa).
- Os dados sobrevivem a recarregar a página e a ficar offline; backup exportado e restaurado em outro perfil do navegador devolve tudo igual.
- Senha errada no backup é recusada sem travar o app.
- Licença válida ativa; licença de outro produto, adulterada ou revogada é recusada com mensagem clara.
- Modo demonstração limita a 3 receitas e marca o PDF.
- Sem erro no console nas jornadas principais; acessibilidade sem violações graves (axe); funciona em 360 px.
- Lighthouse ou medição equivalente: app carrega em menos de 2 s numa conexão 4G simulada (meta, medir).

## 16. Dependências
- Conta Hotmart, domínio e hospedagem: Luis (pendente).
- Emissão automática da licença após a compra (webhook → assinatura): servidor pequeno ou Worker na Etapa 08; nesta etapa, emissão pela CLI em ambiente de teste.
- Confirmação das taxas padrão do iFood e de maquininhas na data do lançamento.

## 17. Riscos
Ver [ETAPA_06_REPORT.md](../../ETAPA_06_REPORT.md) seção 14. Principais: ninguém pagar porque o grátis basta; perda de dados no Safari iOS sem instalação; taxas desatualizadas; pagamento único sem receita para manter as taxas.

## 18. Plano de desenvolvimento
1. Domínio (cálculos e validação) com testes unitários.
2. Interface (telas, onboarding, estados) com o design system.
3. Armazenamento, backup, licença e PDF ligados à interface.
4. Build estático, PWA e testes ponta a ponta com Playwright (jornada, offline, backup, licença, responsivo, acessibilidade).
5. Auditoria independente, correções e documentação de suporte.
