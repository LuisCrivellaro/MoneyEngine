# Integração com o MoneyEngine Brain

Implementação: `packages/memory` (`vault.ts`, `frontmatter.ts`, `note-types.ts`). CLI: `npm run me -- brain …`.

## Configuração

`MONEYENGINE_BRAIN_PATH` no `.env` aponta para a raiz do cofre (pasta que contém `00 - Command Center`). Cada máquina tem o seu valor; o código não conhece caminhos pessoais. Obsidian não precisa estar aberto.

## Papéis

| Fonte       | Guarda                                                                                                                                           | Não guarda                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Cofre       | pesquisas, ofertas, validações, concorrentes, decisões, aprendizados, erros, experimentos, estratégias, handoffs, checkpoints, perfis de agentes | código, segredos, dados pessoais de clientes, lançamentos financeiros detalhados |
| Repositório | código, configs, definições de agentes e workflows, docs técnicas                                                                                | conhecimento operacional                                                         |
| Banco       | tarefas, eventos, aprovações, lançamentos financeiros                                                                                            | textos de pesquisa                                                               |

## Capacidades

| Capacidade                                          | API (`Vault`)                                                            | CLI                       |
| --------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------- |
| Ler informações                                     | `read(nota)`                                                             | `brain read`              |
| Consultar instruções e estado                       | `context()` (Estado atual do CHECKPOINT e fase do MASTER_CONTEXT)        | `brain context`, `status` |
| Buscar aprendizados                                 | `search(q, {type, status, folder})`                                      | `brain search`            |
| Recuperar estratégias vencedoras e erros anteriores | `recall(tema)` (exclui `desatualizado`/`substituido`)                    | `brain recall`            |
| Registrar decisões, experimentos, pesquisas         | `createNote(tipo, título, {fields, body})`                               | `brain new`               |
| Atualizar pesquisas e status                        | `updateNote(nota, {set, appendToSection, replaceSection, expectedHash})` | `brain set`               |
| Compartilhar contexto entre agentes                 | notas `handoff` + referência na tarefa                                   | `brain new handoff`       |
| Atualizar checkpoints                               | `recordCheckpoint({tool, agent, summary, detail, state})`                | `brain checkpoint`        |

Tipos de nota e pastas espelham o script do cofre: oferta, validacao, pesquisa, concorrente, produto, funil, anuncio, campanha, teste-ab, relatorio-financeiro, lucratividade, aprendizado, erro, decisao, experimento, handoff, checkpoint, relatorio-diario, auditoria. Notas de evento recebem a data no nome.

## Proteção contra corrupção, conflito e perda

1. **Lock por nota:** arquivo `.brain/locks/<sha1(caminho relativo em minúsculas)>.lock` criado com `wx` (atômico no sistema de arquivos). Espera até 10 s; lock com mais de 30 s é considerado abandonado e tomado.
2. **Escrita atômica:** conteúdo vai para um temporário oculto na mesma pasta e é renomeado por cima (com novas tentativas em `EPERM/EBUSY`, comuns no Windows com Obsidian ou antivírus).
3. **Leitura dentro do lock:** a atualização relê a nota já com o lock, então duas escritas seguidas não se sobrescrevem.
4. **Hash otimista:** quem leu antes pode passar `expectedHash`; se a nota mudou (inclusive por edição manual no Obsidian), a escrita falha com `ConflictError`.
5. **Sem sobrescrita:** `createNote` falha se a nota existe.
6. **Permissões:** agente só escreve na sua área (`vaultWrite`) e nas áreas comuns (memória coletiva, handoffs, checkpoints, inbox). Proibido: `.obsidian`, `.brain`, `.trash`, `.git`, templates e `MASTER_RULES.md` (só humano).
7. **Segredos:** escrita com padrão de segredo é recusada.
8. **Interoperabilidade:** `.brain/me-brain.mjs` usa o mesmo lock e escrita atômica. Teste: 6 escritas da CLI + 6 do script na mesma nota, ao mesmo tempo, sem perda.
9. **Backup:** zip diário do cofre.

## Regras de memória para agentes

Buscar antes de criar; registrar fonte, data, evidência (`hipotese|indicio|comprovado`) e confiança; hipótese não vira resultado; nunca apagar (arquivar em `99 - Archive`); um checkpoint por sessão relevante.
