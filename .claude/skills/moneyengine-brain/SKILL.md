---
name: moneyengine-brain
description: Memória coletiva da operação MoneyEngine no cofre Obsidian "MoneyEngine Brain" (C:\Users\Pichau\MoneyEngine Brain). Use em qualquer tarefa do MoneyEngine para recuperar contexto, decisões, ofertas, produtos, aprendizados e checkpoints antes de agir, e para registrar resultados, aprendizados, erros, decisões, transferências entre agentes e checkpoints ao terminar. Também quando o usuário pedir para "registrar no MoneyEngine Brain", "salvar na memória da operação" ou retomar uma operação interrompida.
---

# MoneyEngine Brain

Cofre: `C:\Users\Pichau\MoneyEngine Brain`. Ferramenta: `node "C:/Users/Pichau/MoneyEngine Brain/.brain/me-brain.mjs" <comando>`.
É a memória **só** desta operação. Não use o AI Brain pessoal para nada do MoneyEngine.

## Início (barato em tokens)
1. Ler `00 - Command Center/MASTER_CONTEXT.md` e `00 - Command Center/MEMORY_INDEX.md`.
2. O hook já mostrou o "Estado atual" do CHECKPOINT; se não mostrou, rode `status`.
3. `buscar "2-3 termos"` (aceita `--tipo oferta|decisao|aprendizado|erro|handoff|...` e `--limite N`). Leia só as notas relevantes.
4. Antes de pesquisar na web ou criar algo, confirme que não existe registro (decisões anteriores, pesquisas ainda válidas, ofertas já avaliadas, estratégias fracassadas).

## Durante
- Nada de ler o cofre inteiro ou listar pastas inteiras.
- Respeite a área de escrita do agente (`14 - Operations/SOPs/Permissoes dos Agentes.md`).

## Fim
1. Criar notas pelo template: `nova <tipo> "Título" --agente "Nome"` (tipos: oferta, validacao, pesquisa, concorrente, produto, funil, anuncio, campanha, teste-ab, relatorio-financeiro, lucratividade, aprendizado, erro, decisao, experimento, handoff, checkpoint, relatorio-diario, auditoria). A nota vai para a pasta certa; depois preencha o corpo com Edit.
2. Atualizar propriedades: `atualizar "caminho/nota.md" status=validada evidencia=indicio` (atualiza `atualizado` sozinho).
3. Todo aprendizado tem fonte, data, contexto, evidência (`hipotese|indicio|comprovado`) e confiança. Hipótese nunca vira resultado.
4. Atualizar `00 - Command Center/CHECKPOINT.md`: bloco "Estado atual" + uma linha no histórico.
5. Próximos passos em `ROADMAP.md#Próximas ações` ou numa transferência (`nova handoff`).
6. `validar` e corrigir os erros apontados.

## Proibido
Gravar segredos, inventar números ou depoimentos, gastar, publicar ou contatar terceiros sem aprovação do Luis, apagar notas (arquive em `99 - Archive`).

Protocolo completo: `14 - Operations/SOPs/Protocolo dos Agentes.md` e `Protocolo de Memoria.md`.
