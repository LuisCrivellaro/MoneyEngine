---
tipo: procedimento
origem: reconstruida
fonte: "docs/agent-protocol.md e configs/operation.json"
criado: 2026-12-15
atualizado: 2026-12-15
---

# Protocolo dos Agentes

O Orchestrator consulta a matriz e as permissões antes de delegar. Só a fila registra tarefas, mensagens, revisão, pausa e retomada. Nunca criar execução paga sem autorização.

Para receber trabalho, reservar a tarefa compatível. Para concluir, entregar resumo, resultado, evidências, hipóteses e bloqueios com o identificador do trabalhador. Revisão precisa de outro papel habilitado. Falha transitória respeita a espera e o limite de tentativas. Sem executor, não declarar trabalho concluído.
