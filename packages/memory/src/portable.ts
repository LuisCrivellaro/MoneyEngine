import fs from 'node:fs';
import path from 'node:path';
import { ConflictError, findSecrets, sha256, ValidationError, withLock } from '../../shared/src/index.ts';
import { parseNote } from './frontmatter.ts';
import {
  CHECKPOINT_FILE,
  MASTER_CONTEXT_FILE,
  NOTE_TYPE_NAMES,
  NOTE_TYPES,
  TEMPLATES_DIR,
} from './note-types.ts';
import { Vault } from './vault.ts';

const format = 'moneyengine-brain/1';
const sizeLimit = 8 * 1024 * 1024;
export type Notes = Map<string, string>;
const reject = (reason: string): never => {
  throw new ValidationError(reason);
};
const normalize = (s: string) => s.normalize('NFC').toLowerCase();
const immutable = (name: string) =>
  name.startsWith('01 - Agents/') ||
  name.startsWith('16 - Templates/') ||
  name === '00 - Command Center/MASTER_RULES.md';
const topics: Record<(typeof NOTE_TYPE_NAMES)[number], string> = {
  oferta: 'Problema, público e alternativas',
  validacao: 'Critério de decisão e amostra',
  pesquisa: 'Método e validade das fontes',
  concorrente: 'Oferta pública, data e diferenciação',
  produto: 'Escopo, requisitos e testes',
  funil: 'Entrada, evento e saída',
  anuncio: 'Gancho, demonstração, formato e direitos de uso',
  campanha: 'Público, rastreamento e bloqueios',
  'teste-ab': 'Variável isolada, controle e critério de parada',
  'relatorio-financeiro': 'Período, moeda e referência ao livro privado',
  lucratividade: 'Premissas, margem e riscos',
  aprendizado: 'Observação reutilizável e limite da evidência',
  erro: 'Impacto, causa, correção e reteste',
  decisao: 'Alternativas, decisão e responsável',
  experimento: 'Hipótese, métrica e critério de refutação',
  handoff: 'Origem, destino e próxima ação',
  checkpoint: 'Estado, resultados e pendências',
  'relatorio-diario': 'Entregas, alertas e dependências',
  auditoria: 'Critério, evidência, gravidade e reteste',
};

/** Um único catálogo de tipos alimenta a CLI e os modelos do Obsidian. */
export function templateNotes(): Notes {
  const files: Notes = new Map();
  for (const type of NOTE_TYPE_NAMES) {
    const spec = NOTE_TYPES[type];
    files.set(
      `${TEMPLATES_DIR}/${spec.template}.md`,
      `---
tipo: ${type}
status: ${spec.statuses[0]}
agente: ""
criado: {{date}}
atualizado: {{date}}
fonte: ""
evidencia: hipotese
confianca: baixa
relacionados: []
tags: [moneyengine/${type}]
---

# {{title}}

## Contexto

## ${topics[type]}

## Evidências e fontes

## Pendências e próxima ação
`,
    );
  }
  return files;
}

function checkPath(name: string) {
  const parts = name.split('/');
  if (
    name.length > 215 ||
    !/^(?:0\d|1[0-8]|99) - [^/]+\//.test(name) ||
    !name.endsWith('.md') ||
    parts.some(
      (p) =>
        !p ||
        p.startsWith('.') ||
        p.trim() !== p ||
        p.endsWith('.') ||
        /[\\<>:"|?*]/.test(p) ||
        /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p) ||
        [...p].some((c) => c.charCodeAt(0) < 32),
    )
  )
    reject('Nome de nota não portátil');
}

// A seleção é explícita. Estes filtros complementam a revisão, sem tentar classificar texto livre como seguro.
function checkContent(name: string, text: string) {
  checkPath(name);
  const both = `${name}\n${text}`;
  if (Buffer.byteLength(text) > 512 * 1024 || text.includes('\0') || !text.trim())
    reject('Nota vazia, binária ou grande demais');
  if (
    findSecrets(both).length ||
    /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(both) ||
    /(?:[a-z]:[\\/]users[\\/]|\/(?:home|Users)\/[a-z]|file:\/\/|https?:\/\/[^/\s]+@)/i.test(both) ||
    /\b(?:\d{3}\.?\d{3}\.?\d{3}[-.]?\d{2}|\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4})\b/.test(both) ||
    /(?:\+\d{1,3}\s*)?\(\d{2}\)\s*\d{4,5}[- ]?\d{4}/.test(both) ||
    /\b(?:bearer\s+\S{8,}|api[-_ ]?key\s*[:=]\s*\S+|(?:cliente|comprador|cpf|pix|saldo bancário|conta bancária|chave de licença|id do pedido)\s*[:=]\s*\S+)/i.test(
      both,
    ) ||
    /(?:!\[\[|!\[[^\]]*\]\(|<\s*(?:script|iframe|img)\b|\b(?:javascript|obsidian|data):\/\/)/i.test(both)
  )
    reject('Transferência bloqueada por conteúdo potencialmente sensível ou ativo. Revise localmente.');
}

/**
 * Notas da base versionada (`resources/brain`) que faltam no cofre. Comparação sem diferenciar
 * maiúsculas; nota que já existe no cofre nunca é tocada. Com `apply`, copia só as que faltam,
 * criando o arquivo com `wx` (falha se surgir no meio do caminho).
 */
export function mergeBaseInto(baseDir: string, vaultRoot: string, apply: boolean): string[] {
  const base = new Vault({ root: baseDir });
  const vault = new Vault({ root: vaultRoot });
  const existing = new Set(
    vault
      .walk()
      .filter((f) => f.endsWith('.md'))
      .map((f) => normalize(vault.relative(f))),
  );
  const missing: string[] = [];
  for (const file of base.walk()) {
    if (!file.endsWith('.md')) continue;
    const name = base.relative(file);
    if (existing.has(normalize(name))) continue;
    const text = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    checkContent(name, text);
    missing.push(name);
    if (apply) {
      const dest = vault.resolve(name);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, text, { flag: 'wx' });
    }
  }
  return missing;
}

function fileText(v: Vault, name: string) {
  checkPath(name);
  const file = v.resolve(name);
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.size > 512 * 1024)
    throw new ValidationError(`Nota obrigatória ausente ou inválida: ${name}`);
  return fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
}

/** Verifica só as notas do pacote e os caminhos explicitamente incluídos. */
export function validateNotes(notes: Notes, baseline: Notes) {
  const names = new Set<string>();
  for (const [name, body] of notes) {
    checkContent(name, body);
    if (names.has(normalize(name))) reject('Nota repetida ou ambígua');
    names.add(normalize(name));
    if (immutable(name) && baseline.get(name) !== body)
      reject('Regra, modelo ou perfil difere da revisão. Recupere com o mesmo código.');
  }
  for (const name of baseline.keys()) if (!notes.has(name)) reject(`Falta nota da base: ${name}`);
  if (
    !notes.get(MASTER_CONTEXT_FILE)?.includes('## Fase atual') ||
    !notes.get(MASTER_CONTEXT_FILE)?.includes('MoneyEngine') ||
    !notes.get(CHECKPOINT_FILE)?.includes('## Estado atual') ||
    !notes.get(CHECKPOINT_FILE)?.match(/## Histórico[\s\S]*?\n\|[-| ]+\|\r?\n/)
  )
    reject('Contexto ou checkpoint inválido');
  for (const type of NOTE_TYPE_NAMES) {
    const spec = NOTE_TYPES[type];
    const tpl = notes.get(`${TEMPLATES_DIR}/${spec.template}.md`);
    if (!tpl?.includes('{{title}}') || parseNote(tpl).frontmatter?.tipo !== type)
      reject(`Modelo inválido: ${type}`);
  }
}

export function collectNotes(v: Vault, baseline: Notes, include: string[] = []): Notes {
  const notes: Notes = new Map();
  for (const name of new Set([...baseline.keys(), ...include])) notes.set(name, fileText(v, name));
  validateNotes(notes, baseline);
  return notes;
}

/** Notas da base alteradas localmente. Só saem num pacote quando listadas em --include (revisão explícita). */
export function editedNotes(notes: Notes, baseline: Notes): string[] {
  return [...baseline.keys()].filter((name) => notes.has(name) && notes.get(name) !== baseline.get(name));
}

export function packNotes(notes: Notes, baseline: Notes) {
  validateNotes(notes, baseline);
  const files = [...notes].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const bundle = JSON.stringify({ format, sha256: sha256(JSON.stringify(files)), files }, null, 2);
  if (Buffer.byteLength(bundle) > sizeLimit || files.length > 1000)
    reject('Pacote excede o limite permitido');
  return bundle;
}

export function unpackNotes(raw: string, baseline: Notes): Notes {
  if (Buffer.byteLength(raw) > sizeLimit) reject('Pacote grande demais');
  let source: unknown;
  try {
    source = JSON.parse(raw);
  } catch {
    throw new ValidationError('Pacote ilegível');
  }
  const doc = source as { format?: string; sha256?: string; files?: unknown[] };
  if (
    doc?.format !== format ||
    !Array.isArray(doc.files) ||
    doc.files.length > 1000 ||
    doc.sha256 !== sha256(JSON.stringify(doc.files))
  )
    throw new ValidationError('Formato ou integridade do pacote inválido');
  const notes: Notes = new Map();
  for (const pair of doc.files) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      typeof pair[0] !== 'string' ||
      typeof pair[1] !== 'string' ||
      notes.has(pair[0])
    )
      throw new ValidationError('Entrada de nota inválida ou duplicada');
    notes.set(pair[0], pair[1]);
  }
  validateNotes(notes, baseline);
  return notes;
}

export const managedRoot = (dataDir: string) => path.join(dataDir, 'MoneyEngine Brain');
const marker = '.brain/portable.json';

function checkLocalDir(dir: string) {
  const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) reject('Use uma pasta local sem junções ou atalhos');
}

export function isManaged(v: Vault) {
  const file = v.resolve(marker);
  if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) return false;
  return fs.readFileSync(file, 'utf8').trim() === format;
}

/** Restauração somente em pasta nova. Marcador publicado junto com os arquivos ou nada. */
export async function installNotes(dataDir: string, notes: Notes, baseline: Notes) {
  validateNotes(notes, baseline);
  const target = managedRoot(dataDir);
  checkLocalDir(dataDir);
  fs.mkdirSync(dataDir, { recursive: true });
  return withLock(dataDir, 'moneyengine-brain-install', () => {
    if (fs.lstatSync(target, { throwIfNoEntry: false }))
      throw new ConflictError('Já existe um cofre ou pasta nesse destino. Nada será sobrescrito.');
    const stage = fs.mkdtempSync(path.join(dataDir, '.brain-install-'));
    try {
      for (const [name, text] of notes) {
        const dest = path.join(stage, name);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, text, { flag: 'wx', mode: 0o600 });
      }
      for (const t of NOTE_TYPE_NAMES)
        fs.mkdirSync(path.join(stage, NOTE_TYPES[t].folder), { recursive: true });
      fs.mkdirSync(path.join(stage, '.brain'));
      fs.writeFileSync(path.join(stage, marker), format, { flag: 'wx' });
      const v = new Vault({ root: stage });
      const ctx = v.context();
      if (!ctx.phase.length || !ctx.checkpointState.length) reject('Contexto incompleto');
      collectNotes(v, baseline, [...notes.keys()]);
      fs.renameSync(stage, target);
      return new Vault({ root: target });
    } catch (err) {
      // Só a pasta temporária criada nesta execução pertence ao instalador.
      if (path.dirname(stage) === dataDir && path.basename(stage).startsWith('.brain-install-'))
        fs.rmSync(stage, { recursive: true, force: true });
      throw err;
    }
  });
}

export function saveTransfer(dataDir: string, notes: Notes, baseline: Notes) {
  const bundle = packNotes(notes, baseline);
  const transfers = path.join(dataDir, 'transfers');
  checkLocalDir(dataDir);
  checkLocalDir(transfers);
  fs.mkdirSync(transfers, { recursive: true });
  const dest = path.join(transfers, `brain-${sha256(bundle).slice(0, 20)}.me-brain.json`);
  const stat = fs.lstatSync(dest, { throwIfNoEntry: false });
  if (!stat) fs.writeFileSync(dest, bundle, { flag: 'wx', mode: 0o600 });
  else if (
    !stat.isFile() ||
    stat.nlink > 1 ||
    stat.size !== Buffer.byteLength(bundle) ||
    fs.readFileSync(dest, 'utf8') !== bundle
  )
    throw new ConflictError('Arquivo de transferência existente não corresponde ao conteúdo');
  return dest;
}

export function loadTransfer(file: string, baseline: Notes) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!file.endsWith('.me-brain.json') || !stat?.isFile() || stat.nlink > 1 || stat.size > sizeLimit)
    throw new ValidationError('Informe um arquivo .me-brain.json válido');
  const raw = fs.readFileSync(file, 'utf8');
  const notes = unpackNotes(raw, baseline);
  if (path.basename(file) !== `brain-${sha256(raw).slice(0, 20)}.me-brain.json`)
    reject('O nome de transferência não corresponde ao conteúdo. Confira a origem.');
  return notes;
}
