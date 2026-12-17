# Calda: troca de celular (rascunho, aguarda aprovação do Luis)

Origem: tarefa tsk_0mxrt53jd0bf356cc233f (Customer Success, rodada homologacao-12-2, 17/12/2026, executor Claude Code headless). Gravado no repositório pelo Claude Code porque o papel não tem escrita. Os números de linha valem para o código daquela data.

> **Atualização de 17/12/2026 (depois da tarefa):** a restauração agora une a lista de revogação do aparelho com a do backup e mantém a licença ativa quando o backup não tem licença (`restoreSnapshot` em src/services.ts; testes em test/services.test.ts, bloco "restauração e licença"). O apontamento D7 não procede: o botão principal se chama "Salvar backup agora" (src/ui/settings.ts:165). D8 corrigido no PRD (30 dias).

Sem canal ativo (src/config.ts:9 SUPPORT_EMAIL vazio). Nada enviado.

Legenda: KB = suporte/base-de-conhecimento.md; PROC = suporte/procedimentos.md; SVC = src/services.ts; UI = src/ui/settings.ts; MAIN = src/main.ts; CALC = src/domain/calc.ts; HO = HANDOFF.md; PRD = PRD.md (todos em products/b01-confeitaria/). STORE = packages/factory/src/store.ts; CRY = packages/factory/src/backup.ts.

## Fatos
- F1. Dados só no aparelho, sem conta nem nuvem (KB:14-15). O backup é a única forma de migrar.
- F2. Backup exige senha de 10+ caracteres (SVC:256-261) e cifra com PBKDF2 de 600 mil iterações e AES-GCM (CRY:11-12, 54-60).
- F3. O backup leva todas as coleções, inclusive a licença (STORE:118-127; SVC:57-64). Decisão A08 (HO:54-55).
- F4. Restaurar substitui tudo e valida o arquivo antes de apagar (STORE:147-168; UI:274-280). Se falhar: Nada foi apagado (UI:288-291).
- F5. Sem a senha o arquivo não abre (KB:72-73).
- F6. Ativação confere o código offline (SVC:217-237). Código revogado é recusado (SVC:222, 234).
- F7. A lista de revogação só é baixada com licença ativa e internet (MAIN:65-70; UI:368). Na ativação, usa a lista se houver rede (UI:414).
- F8. A lista de revogação só cresce (SVC:244-249). Cancelamento por engano se resolve com licença nova (PROC:65).
- F9. Não há vínculo da licença com aparelho: a verificação (SVC:198-214) não usa identificador; busca em packages/factory/src/license.ts sem resultado.
- F10. Apagar tudo remove a licença local (SVC:313-325).
- F11. No iPhone, sem instalar na tela inicial, o Safari pode apagar dados do site (KB:27, 114).
- F12. Lembrete de backup a cada 30 dias (CALC:272; KB:52). PRD:32 diz 7 dias: corrigir o PRD.

## Respostas (rascunhos)
- R1 Tenho backup: no aparelho antigo, Ajustes > Backup > Salvar backup, com senha de 10+. No novo: instale na tela inicial, abra o app, Ajustes > Backup > Restaurar de um arquivo, escolha o .calda e digite a senha. Confira o resumo antes de confirmar. Depois veja Ajustes > Licença; se pedir, cole o código do e-mail. (KB:67-70; UI:228, 274-280)
- R2 Sem backup: se o antigo ainda funciona, faça o backup agora. Se não, os dados que estavam só nele não podem ser recuperados (KB:75-76). Com o código do e-mail você ativa o app no novo, mas sem os dados.
- R3 Senha esquecida: não há como abrir o arquivo (KB:72-73). Se o antigo tem dados, faça um backup novo.
- R4 Celular perdido: não há apagamento remoto, porque não há nuvem (KB:14-15). Com backup e senha, siga R1 no novo.
- R5 Código não ativa ou diz que está incompleto: copie de novo, inteiro, do e-mail (KB:97-98).
- R6 Código cancelado: foi cancelado por reembolso ou contestação (KB:100-102). Não reativo. Vou verificar a compra com o titular. Envie a referência de 12 caracteres de Ajustes > Licença (KB:122).
- R7 Perdi o e-mail: vou verificar a compra com o titular; o reenvio depende disso (PROC:66).
- R8 Uso em mais de um celular: o limite ainda está em definição. Não informo número (KB:78, 131).
- R9 Apagar o celular antigo: não temos acesso aos dados (KB:64-65). Se tiver acesso, use Ajustes > Apagar todos os dados e digite APAGAR.
- R10 Erro de arquivo incompleto ou alterado: nada foi apagado (UI:288-291). Confira arquivo e senha. Se repetir, abro bug sem dados pessoais (PROC:24, 35-36).

## Escalonamento
- Reemissão, cancelamento por engano, reenvio de código, exceção de aparelhos: Luis (PROC:37, 65-67).
- Bug de backup ou restauração: Product Developer, sem dado pessoal (PROC:35-36).
- Reembolso: Luis, pela plataforma (PROC:41-49). LGPD: Luis, 15 dias (PROC:27).
- Customer Success não reemite, não mexe em dados e não promete recuperação sem backup.

## Decisões pendentes do titular
- D1 Limite de aparelhos (KB:78; HO:54; PROC:67).
- D2 A08: a licença deve viajar no backup? KB:70 depende disso.
- D3 Canal e endereço de suporte (config.ts:9; PROC:11-13).
- D4 Prazo de resposta (PROC:14).
- D5 Reemissão de licença na troca de aparelho (PROC:67).
- D6 Ativação offline sem conferir revogação (F7). Confirmar se é o desenho aceito (KB:116).
- D7 Rótulo: KB:67 diz Salvar backup agora; o botão é Salvar backup (UI:228).
- D8 PRD:32 (7 dias) contradiz o código e a KB (30 dias).

## Limites
Não gravado em products/b01-confeitaria/suporte/: sem escrita no repositório. Afirmações são de leitura de código, não de teste no navegador.
