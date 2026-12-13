# Marca do produto b01: Calda

Data: 2026-12-13. Status: **HIPÓTESE de design** (decisão de identidade registrada como hipótese até haver teste). Nada publicado. Marca própria, sem rosto do fundador.

## 1. Nome comercial

Critérios: curto, em português, fácil de falar por WhatsApp, evoca o universo da confeitaria sem prometer resultado, não nomeia nem lembra o iFood (auditoria A08), não é cópia de concorrente.

| # | Nome | Ideia | Resultado da checagem leve (13/12/2026) | Veredito |
|---|---|---|---|---|
| 1 | **Calda** | A calda dá o "ponto" do doce; palavra curta, doce, de cozinha | Play Store (busca "calda precificação"): nenhum app com esse nome exato. Bing: só dicionários, receitas e `calda.com`, site em inglês de relógio, clima e calculadoras, sem dono identificado. Nada de loja, app ou software de food no Brasil com o nome. | **Escolhido** |
| 2 | Fatia | Custo e preço de cada fatia | Play Store: nenhum app "Fatia" exato. Bing: existem negócios de comida com nome parecido (Doce Fatia, delivery; Fatia's, rodízio). Palavra muito usada no próprio ramo. | Plausível, risco maior de confusão com marcas de comida |
| 3 | Colher de Conta | Colher de cozinha + conta de preço | Bing: nenhum negócio ou app com a expressão (a busca devolveu só a palavra "colher"; ausência de resultado fraca). Nome de 3 palavras, comprido no ícone e na loja. | Reserva |
| 4 | Pesa | Pesar o insumo | Bing: `pesa.com.br` (revenda de máquinas Caterpillar, empresa estabelecida) e `pesa.co` (app financeiro internacional). | Descartado |
| 5 | Ponto Certo | "Ponto" de brigadeiro e de preço | Play Store: ao menos 5 apps com "Ponto Certo" (bilhete único, cartões, supermercado, software) e vários "Preço Certo" de precificação. | Descartado: saturado |

### Escolhido: Calda

- **Por quê:** é a palavra do ofício (calda, ponto de calda), cabe em 5 letras, lê-se igual no WhatsApp e na tela inicial, e dá um símbolo simples (a gota). O sentido de "ponto certo do doce" ecoa "preço no ponto" sem prometer lucro.
- **Fraquezas assumidas:** (a) "calda" é palavra comum de dicionário: boa para lembrar, fraca como marca distintiva para registro e difícil de aparecer em busca ("calda de chocolate" domina). (b) A gota em framboesa pode lembrar sangue/doação; mitigação: sempre acompanhada da palavra "calda" e do furo de etiqueta. Testar a leitura do ícone com 5 pessoas do público antes de fixar. (c) O nome fala de doce; para marmitaria e salgado vale a mesma ideia, mas é HIPÓTESE.
- **Nome de exibição:** "Calda". Complemento descritivo (subtítulo): "preço e ficha técnica para quem vende comida". Nunca "Calda iFood" ou semelhante.
- **Assinatura de uso:** o nome da cliente aparece nos PDFs; "Calda" aparece só em rodapé discreto ("feito no Calda"), opcional e desligável.

### O que foi e o que não foi verificado (marca)

Verificado (leitura pública, 13/12/2026, só com WebFetch): Google Play (busca por termo, página de resultados), Bing (primeira página), `calda.com`.

**NÃO verificado:**
- **INPI.** `busca.inpi.gov.br` abre, mas a pesquisa de marca exige sessão e formulário (login anônimo por botão) e não responde a consulta por URL; não consegui rodar a busca. Ninguém olhou classes 9, 35, 41, 42 (software, serviços) nem 30 (doces). Falta a busca por radical e por semelhança fonética.
- Apple App Store (a busca por URL retornou 404), domínios (.com.br, .app), perfis em redes sociais, Registro.br, Google Play além da primeira página, bases de marca fora do Brasil.
- Busca em Bing devolve resultados filtrados ("alguns resultados removidos"): ausência de resultado não prova ausência de uso.

**Não declaramos "livre para registro".** Antes de pagar domínio, anúncio ou registro: busca no INPI por quem tem acesso (idealmente por radical "calda" nas classes 9, 35, 42 e 30), conferência dos domínios e das lojas de app, e, se o Luis quiser proteger o nome, avaliação de um agente de propriedade industrial (custo a aprovar). Se aparecer conflito, a reserva é Colher de Conta.

Regra de uso do iFood: o nome iFood só aparece como texto descritivo da taxa ("taxa do iFood: você informa"), com aviso de não afiliação onde a página falar do canal. Nunca em nome, logo, ícone, cor ou imagem. O app usa o rótulo neutro "Marketplace de delivery (ex.: iFood)" nas telas e a cliente pode renomear o canal.

## 2. Personalidade

Três adjetivos: **caseira, exata, calma.** Voz: uma amiga que faz conta bem, sem gritar. Frases curtas, número com unidade, sem "lucre", "dispare", "garanta". Segunda pessoa do singular ("você"), feminino não obrigatório ("quem vende").

Direção visual própria: **etiqueta de pote e caderno de receitas**, não painel financeiro genérico.
- Papel creme (`--c-paper`) em vez de branco puro, tinta cacau em vez de preto, framboesa como única cor de ação.
- **Etiqueta de preço** como forma recorrente: o cartão de resultado tem o canto picotado (serrilha) e o furo da etiqueta, ecoando o símbolo.
- Títulos em serifa do sistema (Palatino/Georgia), corpo em sans do sistema, números tabulares.
- Sem gradiente, sem roxo, sem ilustração de bolo genérica, sem emoji. Ícones: traço de 2 px, desenhados à mão em SVG inline (sem biblioteca), só quando carregam função.

## 3. Paleta

Contraste calculado por script (WCAG 2.x), 13/12/2026. Detalhe de todos os pares em `tokens.css`.

| Papel | Hex | Uso | Contraste principal |
|---|---|---|---|
| Papel | `#FBF6EE` | fundo da página | base |
| Superfície | `#FFFDF9` | cartões, campos | base |
| Superfície 2 | `#F3EADC` | faixas, cabeçalho de tabela | base |
| Cacau (tinta) | `#3B2418` | texto | 13,5:1 sobre papel |
| Cacau suave | `#6B5546` | texto de apoio | 6,5:1 sobre papel; 5,9:1 sobre superfície 2 |
| Framboesa | `#A3213F` | botão principal, link, preço-resultado | 6,9:1 sobre papel; 7,4:1 com texto branco |
| Framboesa suave | `#F8E1E5` | fundo do cartão de resultado | cacau 11,6:1; framboesa 5,9:1 |
| Pistache (ok) | `#2F6B3A` sobre `#E6F1E3` | confirmação | 5,5:1 |
| Mel (atenção) | borda `#B7791F`, fundo `#FCEFC7` | aviso | texto cacau 12,6:1; borda 3,4:1 |
| Tomate (erro) | `#B3261E` sobre `#FBE4E1` | erro | 5,4:1 |
| Petróleo (info e foco) | `#1F5F6B` sobre `#E1EFF1` | informação, anel de foco | 6,1:1; foco 6,7:1 sobre papel |
| Borda de campo | `#8A7560` | contorno de campo | 4,3:1 sobre superfície (mín. 3:1) |

Modo escuro opcional incluído (papel `#1F1612`, framboesa clara `#F28BA0`), todos os pares de texto >= 6:1.

Regra de cor: estado nunca só por cor (sempre ícone + palavra). Framboesa não é usada para erro; erro é tomate, com ícone.

## 4. Tipografia

Só pilhas do sistema, nada baixado (sem CDN, sem LGPD de fonte, desempenho offline):
- Títulos e preço-resultado: `"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif`.
- Corpo e interface: `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.
- Números: sans do sistema com `font-variant-numeric: tabular-nums`.
- Escala: 13, 15, 16 (base), 19, 24, 32, 40 px. Corpo nunca abaixo de 16 px em campo (evita zoom do iOS).
- Limite honesto: a serifa muda por sistema (Palatino no Apple, Georgia no Windows/Android); a identidade não depende de um desenho de letra específico.

## 5. Logo e ícone

- `logo.svg`: símbolo (gota com furo de etiqueta) + palavra "calda" em traço de linha única, tudo em formas e traços SVG (sem fonte). Versão sobre fundo claro. Para fundo escuro, trocar a palavra por `#F4E9DB` e a gota por `#F28BA0` (derivar quando o app precisar).
- `icon.svg`: 512x512, fundo sólido framboesa, gota creme. Conteúdo dentro dos 80% centrais (serve como ícone "maskable"). Conferido em 48 px e 32 px: o furo ainda aparece como ponto; em 16 px (favicon) vira só a gota, o que é aceitável.
- Área de respiro: metade da altura do símbolo. Tamanho mínimo do logo: 96 px de largura. Não esticar, não girar, não aplicar sombra ou gradiente, não trocar a framboesa por outra cor.
- Originais, desenhados à mão em SVG para este projeto. Nenhum ativo de terceiro, nenhuma fonte, nenhuma imagem de banco.

## 6. Ativos e licenças

| Ativo | Origem | Licença | Data |
|---|---|---|---|
| logo.svg, icon.svg | criados à mão para o MoneyEngine | próprios | 2026-12-13 |
| Pilhas de fontes do sistema | instaladas no aparelho da usuária | nada distribuído | 2026-12-13 |
| Ícones de interface | SVG inline desenhados à mão (a criar na implementação) | próprios | pendente |

## 7. Hipóteses de conversão e de uso (a testar, não são resultado)

1. A palavra "calda" e o ícone são entendidos como "confeitaria" por 4 de 5 pessoas do público em teste de 5 segundos (HIPÓTESE; sem teste ainda).
2. Mostrar o cálculo "dividir por (1 − taxas)" com número de exemplo na demonstração gera mais cliques no pedido de pré-venda do que o mesmo texto sem exemplo (HIPÓTESE).
3. Visual de caderno/etiqueta reduz a sensação de "app de banco" para esse público (HIPÓTESE de preferência; testar com 5 conversas).

## 8. Pendências

- Busca no INPI e nos domínios antes de qualquer gasto ou publicação (ver seção 1).
- Teste de leitura do ícone (gota vs. sangue) com 5 pessoas.
- Auditoria via Orchestrator antes de publicar qualquer página.
