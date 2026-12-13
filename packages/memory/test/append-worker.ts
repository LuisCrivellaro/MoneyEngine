// Processo separado que acrescenta uma linha à mesma nota (teste de concorrência real entre processos).
import { Vault } from '../src/index.ts';

const [root, note, line] = process.argv.slice(2);
const v = new Vault({ root: root as string, lockTimeoutMs: 30_000 });
await v.updateNote(note as string, { appendToSection: { heading: 'Registro', text: `- ${line}` } });
