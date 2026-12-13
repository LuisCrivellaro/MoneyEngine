---
name: moneyengine-brain
description: Memória coletiva da operação MoneyEngine no cofre Obsidian "MoneyEngine Brain" (caminho em MONEYENGINE_BRAIN_PATH no .env). Use em qualquer tarefa do MoneyEngine para recuperar contexto, decisões, ofertas, produtos, aprendizados e checkpoints antes de agir, e para registrar resultados, aprendizados, erros, decisões, transferências entre agentes e checkpoints ao terminar. Também quando o usuário pedir para "registrar no MoneyEngine Brain", "salvar na memória da operação" ou retomar uma operação interrompida.
---

# MoneyEngine Brain

O cofre é a memória **só** desta operação. Não use o AI Brain pessoal para nada do MoneyEngine.
O caminho vem de `MONEYENGINE_BRAIN_PATH` no `.env` local (modelo em `.env.example`). Nunca escreva caminhos pessoais em arquivos versionados.

Ferramenta principal: a CLI do repositório, `npm run me -- brain <comando>`. Ela grava com lock por nota e escrita atômica, então vários agentes podem escrever ao mesmo tempo sem perder dados. O script do cofre (`.brain/me-brain.mjs`) segue o mesmo protocolo e continua válido para uso dentro do Obsidian ou sem o repositório.

## Início (barato em tokens)

1. O hook de início já mostrou o "Estado atual". Se não mostrou: `npm run me -- status`. Se o cofre estiver inacessível, diga isso ao usuário.
2. `npm run me -- brain context` (estado e fase) quando precisar de mais.
3. Antes de pesquisar na web ou criar algo: `npm run me -- brain recall "tema"` (decisões, aprendizados, erros, experimentos e estratégias vencedoras/fracassadas válidos) e `npm run me -- brain search "2-3 termos" [--type oferta]`.
4. Leia só as notas relevantes: `npm run me -- brain read "<nota>"`.

## Durante

- Nada de ler o cofre inteiro ou listar pastas inteiras.
- Respeite a área de escrita do agente (`permissions.vaultWrite` em `agents/<id>/agent.json`). A CLI recusa escrita fora dela quando `--agent` é informado.
- GitHub guarda código, configuração e documentação técnica; o cofre guarda conhecimento operacional; vendas e custos vão para o banco (ledger). Não duplique.

## Fim

1. Criar nota pelo template: `npm run me -- brain new <tipo> "Título" --agent <id>` (tipos: oferta, validacao, pesquisa, concorrente, produto, funil, anuncio, campanha, teste-ab, relatorio-financeiro, lucratividade, aprendizado, erro, decisao, experimento, handoff, checkpoint, relatorio-diario, auditoria). Depois preencha o corpo com Edit.
2. Atualizar propriedades: `npm run me -- brain set "<nota>" status=validada evidencia=indicio --agent <id>`.
3. Todo aprendizado tem fonte, data, contexto, evidência (`hipotese|indicio|comprovado`) e confiança. Hipótese nunca vira resultado.
4. Checkpoint: `npm run me -- brain checkpoint --summary "..." --agent <id> [--detail "[[nota]]"]` (linha nova no histórico do CHECKPOINT).
5. Próximos passos em `ROADMAP.md#Próximas ações` ou numa transferência (`brain new handoff`).
6. Validação do cofre: `node "<cofre>/.brain/me-brain.mjs" validar`.

## Proibido

Gravar segredos (a CLI bloqueia), inventar números ou depoimentos, gastar, publicar ou contatar terceiros sem aprovação do Luis, apagar notas (arquive em `99 - Archive`).

Protocolo completo no cofre: `14 - Operations/SOPs/Protocolo dos Agentes.md` e `Protocolo de Memoria.md`. No repositório: `docs/memory-integration.md`.
