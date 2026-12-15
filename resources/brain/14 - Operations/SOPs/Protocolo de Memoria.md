---
tipo: procedimento
origem: reconstruida
fonte: "docs/memory-integration.md e docs/agent-protocol.md"
criado: 2026-12-15
atualizado: 2026-12-15
---

# Protocolo de Memoria

## Antes de trabalhar

Conferir `npm run me -- status`, `npm run me -- brain context` e `npm run me -- brain recall Calda`. Pesquisar somente o necessário. Verificar status e validade da fonte antes de reaproveitá-la.

## Registros

Um resultado pertence à tarefa. Uma observação reutilizável pode virar uma nota pela CLI com tipo, autor, fonte, data e confiança. As áreas de escrita vêm de cada definição. A pasta de modelos e as regras são protegidas. Não habilitar plugins que escrevam no lugar da CLI durante execuções concorrentes.

## Transferência

Usar ENVIRONMENT_SETUP.md. Há uma única pasta ativa. Não copiar bancos, arquivos de sessão ou segredos para o pacote de memória pública. Reconstituir a partir da base publicada não recupera conteúdo pessoal ou ausente.
