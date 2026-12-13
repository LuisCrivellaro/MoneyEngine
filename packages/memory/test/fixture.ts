import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tpl = (tipo: string, status: string) => `---
tipo: ${tipo}
status: ${status}
agente: ""
criado: {{date}}
atualizado: {{date}}
fonte: ""
evidencia: hipotese
confianca: baixa
alerta: false
relacionados: []
tags:
  - moneyengine/${tipo}
---

# {{title}}

## Contexto

## Evidências e fontes
`;

/** Cofre mínimo e descartável, com a mesma estrutura do MoneyEngine Brain. */
export function makeVault(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'me-vault-'));
  const w = (rel: string, content: string) => {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  };
  w(
    '00 - Command Center/MASTER_CONTEXT.md',
    '---\ntipo: contexto\n---\n# MASTER\n\n## Fase atual\n\n| Etapa | 02 |\n\n## Outro\n',
  );
  w('00 - Command Center/MASTER_RULES.md', '# Regras\n');
  w(
    '00 - Command Center/CHECKPOINT.md',
    '---\ntipo: checkpoint-mestre\natualizado: 2026-01-01\n---\n# CHECKPOINT\n\n## Estado atual\n\n- Etapa: teste\n\n## Histórico\n\n| Data | Ferramenta | Agente | Resumo | Detalhe |\n|---|---|---|---|---|\n| 2026-01-01 | x | y | antigo | — |\n',
  );
  w('16 - Templates/TPL - Registro de Aprendizado.md', tpl('aprendizado', 'ativo'));
  w('16 - Templates/TPL - Decisao Estrategica.md', tpl('decisao', 'proposta'));
  w('16 - Templates/TPL - Mineracao de Oferta.md', tpl('oferta', 'minerada'));
  w('16 - Templates/TPL - Registro de Erro.md', tpl('erro', 'aberto'));
  w('16 - Templates/TPL - Relatorio Diario.md', tpl('relatorio-diario', 'rascunho'));
  w(
    '13 - Collective Memory/Aprendizados/2026-01-02 - Hooks curtos convertem melhor.md',
    '---\ntipo: aprendizado\nstatus: ativo\nevidencia: indicio\n---\n# Hooks curtos\n\nHooks curtos em anúncios de planilhas tiveram CTR maior.\n',
  );
  w(
    '13 - Collective Memory/Aprendizados/2026-01-01 - Hooks longos.md',
    '---\ntipo: aprendizado\nstatus: desatualizado\nevidencia: hipotese\n---\n# Hooks longos\n\nHooks longos em anúncios.\n',
  );
  w(
    '13 - Collective Memory/Estrategias Vencedoras/Upsell de templates.md',
    '---\ntipo: estrategia\n---\n# Upsell\n\nUpsell de templates de anúncios aumentou ticket.\n',
  );
  fs.mkdirSync(path.join(root, '.obsidian'), { recursive: true });
  return root;
}
