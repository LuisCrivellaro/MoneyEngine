import fs from 'node:fs';
import path from 'node:path';
import {
  atomicWriteFile,
  ConflictError,
  findSecrets,
  NotFoundError,
  PermissionDeniedError,
  SecretDetectedError,
  sha256,
  todayLocal,
  ValidationError,
  withLock,
} from '../../shared/src/index.ts';
import { type FmValue, type Frontmatter, parseNote, setFrontmatterKeys } from './frontmatter.ts';
import {
  CHECKPOINT_FILE,
  COMMON_WRITE_SCOPES,
  EVIDENCE,
  FAILED_DIR,
  FORBIDDEN_WRITE,
  HUMAN_ONLY,
  MASTER_CONTEXT_FILE,
  NOTE_TYPES,
  type NoteType,
  TEMPLATES_DIR,
  WINNING_DIR,
} from './note-types.ts';

const IGNORE_DIRS = new Set(['.obsidian', '.brain', '.trash', '.git', 'node_modules']);

export interface VaultActor {
  /** Quem escreve: id do agente (ex. "offer-hunter"), "luis" ou "system". */
  id: string;
  /** Nome do perfil no cofre (01 - Agents/<Nome>), usado no link `agente`. Padrão: o id. */
  name?: string;
  /** Pastas (relativas ao cofre) em que pode escrever, ou "all". */
  writeScopes: readonly string[] | 'all';
}

export interface VaultOptions {
  root: string;
  actor?: VaultActor;
  lockTimeoutMs?: number;
}

export interface NoteRecord {
  path: string;
  frontmatter: Frontmatter | null;
  body: string;
  raw: string;
  hash: string;
}

export interface SearchHit {
  path: string;
  type: string | undefined;
  status: string | undefined;
  evidence: string | undefined;
  snippet: string;
  score: number;
}

export interface SearchOptions {
  type?: string;
  status?: string;
  folder?: string;
  limit?: number;
  includeTemplates?: boolean;
}

export interface UpdateOptions {
  set?: Frontmatter;
  /** Acrescenta texto ao fim de uma seção "## Título" (cria a seção se não existir). */
  appendToSection?: { heading: string; text: string };
  /** Substitui o conteúdo de uma seção "## Título". */
  replaceSection?: { heading: string; text: string };
  /** Controle de concorrência otimista: falha se a nota mudou desde a leitura. */
  expectedHash?: string;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const toPosix = (p: string) => p.split(path.sep).join('/');
const safeName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|#^[\]]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

/**
 * Acesso ao MoneyEngine Brain por arquivos Markdown (sem depender do app Obsidian aberto).
 * Escritas: lock por arquivo + escrita atômica + checagem de segredos + permissão do ator.
 */
export class Vault {
  readonly root: string;
  readonly actor: VaultActor;
  private readonly lockDir: string;
  private readonly lockTimeoutMs: number;

  constructor(opts: VaultOptions) {
    if (!opts.root) throw new ValidationError('Caminho do cofre não configurado (MONEYENGINE_BRAIN_PATH).');
    this.root = path.resolve(opts.root);
    if (
      !fs.lstatSync(this.root, { throwIfNoEntry: false })?.isDirectory() ||
      !fs.lstatSync(this.resolve('00 - Command Center'), { throwIfNoEntry: false })?.isDirectory()
    )
      throw new NotFoundError(`Cofre MoneyEngine Brain não encontrado em ${this.root}`);
    this.actor = opts.actor ?? { id: 'system', writeScopes: 'all' };
    this.lockDir = this.resolve('.brain/locks');
    this.lockTimeoutMs = opts.lockTimeoutMs ?? 10_000;
  }

  /** Retorna uma cópia do cofre com outro ator (ex.: um agente com escopo restrito). */
  as(actor: VaultActor): Vault {
    return new Vault({ root: this.root, actor, lockTimeoutMs: this.lockTimeoutMs });
  }

  /** Converte caminho relativo em absoluto, recusando qualquer coisa fora do cofre. */
  resolve(rel: string): string {
    if (typeof rel !== 'string' || !rel.trim()) throw new ValidationError('Caminho vazio');
    const abs = path.resolve(this.root, rel);
    if (!this.isInside(abs)) throw new PermissionDeniedError(`Fora do cofre: ${rel}`);
    // Não seguir junções, atalhos ou arquivos vinculados ao material de outro cofre.
    let current = this.root;
    for (const part of path.relative(this.root, abs).split(path.sep)) {
      if (part.includes(':') || /[. ]$/.test(part))
        throw new PermissionDeniedError('Componente de caminho inválido');
      current = path.join(current, part);
      const stat = fs.lstatSync(current, { throwIfNoEntry: false });
      if (stat?.isSymbolicLink() || (stat?.isFile() && stat.nlink > 1))
        throw new PermissionDeniedError('Vínculo externo ou compartilhado recusado no cofre');
    }
    return abs;
  }

  relative(abs: string): string {
    return toPosix(path.relative(this.root, abs));
  }

  private isInside(abs: string): boolean {
    const r = path.relative(this.root, abs);
    return r !== '' && !r.startsWith('..') && !path.isAbsolute(r);
  }

  private resolveNote(relOrName: string): string {
    const withExt = relOrName.endsWith('.md') ? relOrName : `${relOrName}.md`;
    const direct = this.resolve(withExt);
    if (
      this.relative(direct)
        .split('/')
        .some((part) => part.startsWith('.'))
    )
      throw new PermissionDeniedError('Área interna do cofre');
    if (fs.existsSync(direct)) return direct;
    const target = norm(path.basename(withExt, '.md'));
    const hits = this.walk().filter((f) => f.endsWith('.md') && norm(path.basename(f, '.md')) === target);
    if (hits.length === 1 && hits[0]) return hits[0];
    if (hits.length > 1)
      throw new ValidationError(
        `Nome ambíguo, use o caminho: ${hits.map((h) => this.relative(h)).join(' | ')}`,
      );
    throw new NotFoundError(`Nota não encontrada: ${relOrName}`);
  }

  walk(dir = this.root, out: string[] = []): string[] {
    if (dir !== this.root) this.resolve(dir);
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isSymbolicLink() || e.name.startsWith('.')) continue;
      if (e.isDirectory()) {
        if (!IGNORE_DIRS.has(e.name)) this.walk(path.join(dir, e.name), out);
      } else if (e.isFile()) out.push(this.resolve(path.join(dir, e.name)));
    }
    return out;
  }

  read(relOrName: string): NoteRecord {
    const abs = this.resolveNote(relOrName);
    const raw = fs.readFileSync(abs, 'utf8');
    const { frontmatter, body } = parseNote(raw);
    return { path: this.relative(abs), frontmatter, body, raw, hash: sha256(raw) };
  }

  /** Busca por termos (todos precisam aparecer); nome pesa mais que frontmatter, que pesa mais que corpo. */
  search(query: string, opts: SearchOptions = {}): SearchHit[] {
    const terms = norm(query).split(/\s+/).filter(Boolean);
    if (!terms.length) throw new ValidationError('Busca vazia');
    const limit = opts.limit ?? 10;
    const hits: SearchHit[] = [];
    for (const abs of this.walk()) {
      if (!/\.(md|base)$/.test(abs)) continue;
      const rel = this.relative(abs);
      if (!opts.includeTemplates && rel.startsWith(`${TEMPLATES_DIR}/`)) continue;
      if (opts.folder && !rel.startsWith(opts.folder)) continue;
      const raw = fs.readFileSync(abs, 'utf8');
      const { frontmatter: fm, rawFrontmatter, body } = parseNote(raw);
      const type = typeof fm?.tipo === 'string' ? fm.tipo : undefined;
      const status = typeof fm?.status === 'string' ? fm.status : undefined;
      if (opts.type && type !== opts.type) continue;
      if (opts.status && status !== opts.status) continue;
      const nName = norm(path.basename(abs));
      const nFm = norm(rawFrontmatter);
      const nBody = norm(body);
      let score = 0;
      let ok = true;
      for (const t of terms) {
        const s =
          (nName.includes(t) ? 6 : 0) + (nFm.includes(t) ? 3 : 0) + Math.min(nBody.split(t).length - 1, 5);
        if (!s) {
          ok = false;
          break;
        }
        score += s;
      }
      if (!ok) continue;
      const line = body.split(/\r?\n/).find((l) => l.trim() && terms.some((t) => norm(l).includes(t))) ?? '';
      hits.push({
        path: rel,
        type,
        status,
        evidence: typeof fm?.evidencia === 'string' ? fm.evidencia : undefined,
        snippet: line.trim().replace(/\s+/g, ' ').slice(0, 140),
        score,
      });
    }
    return hits.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path)).slice(0, limit);
  }

  /**
   * Memória coletiva sobre um tema: decisões, aprendizados, erros, experimentos e estratégias
   * vencedoras/fracassadas. Exclui conhecimento marcado como desatualizado/substituído.
   */
  recall(topic: string, limit = 5) {
    const active = (h: SearchHit) => h.status !== 'desatualizado' && h.status !== 'substituido';
    const by = (type: string) =>
      this.search(topic, { type, limit: limit * 2 })
        .filter(active)
        .slice(0, limit);
    return {
      decisions: by('decisao'),
      learnings: by('aprendizado'),
      errors: by('erro'),
      experiments: by('experimento'),
      winningStrategies: this.search(topic, { folder: WINNING_DIR, limit }),
      failedStrategies: this.search(topic, { folder: FAILED_DIR, limit }),
    };
  }

  /** Contexto mínimo para iniciar uma sessão: estado atual do CHECKPOINT e fase do MASTER_CONTEXT. */
  context(): { checkpointState: string[]; phase: string[] } {
    const section = (rel: string, heading: string) => {
      const { body } = this.read(rel);
      const m = body.match(new RegExp(`## ${heading}\\r?\\n([\\s\\S]*?)(?=\\r?\\n## |$)`));
      return (m?.[1] ?? '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    };
    return {
      checkpointState: section(CHECKPOINT_FILE, 'Estado atual'),
      phase: section(MASTER_CONTEXT_FILE, 'Fase atual'),
    };
  }

  // ---------------- escrita ----------------

  private assertCanWrite(rel: string): void {
    const p = this.relative(this.resolve(rel));
    if (p.split('/').some((part) => part.startsWith('.')))
      throw new PermissionDeniedError('Área interna do cofre');
    for (const f of FORBIDDEN_WRITE)
      if (norm(p) === norm(f) || norm(p).startsWith(`${norm(f)}/`))
        throw new PermissionDeniedError(`Área protegida do cofre: ${p}`);
    if (HUMAN_ONLY.some((x) => norm(x) === norm(p)) && this.actor.id !== 'luis')
      throw new PermissionDeniedError(`Só o Luis altera ${p}`);
    if (this.actor.writeScopes === 'all') return;
    const scopes = [...this.actor.writeScopes, ...COMMON_WRITE_SCOPES];
    if (!scopes.some((s) => p === s || p.startsWith(`${s}/`)))
      throw new PermissionDeniedError(`O agente "${this.actor.id}" não pode escrever em ${p}`, {
        allowed: scopes,
      });
  }

  private assertNoSecrets(text: string, rel: string): void {
    const found = findSecrets(text);
    if (found.length)
      throw new SecretDetectedError(`Conteúdo recusado: possível segredo (${found[0]?.pattern}) em ${rel}`, {
        patterns: [...new Set(found.map((f) => f.pattern))],
      });
  }

  private lockKey(rel: string) {
    return toPosix(rel);
  }

  private validateFields(type: string, fields: Frontmatter): void {
    const def = NOTE_TYPES[type as NoteType] as { statuses: readonly string[] } | undefined;
    if (def && typeof fields.status === 'string' && !def.statuses.includes(fields.status))
      throw new ValidationError(
        `status "${fields.status}" inválido para ${type}: ${def.statuses.join(', ')}`,
      );
    if (typeof fields.evidencia === 'string' && !(EVIDENCE as readonly string[]).includes(fields.evidencia))
      throw new ValidationError(`evidencia deve ser ${EVIDENCE.join(' | ')}`);
  }

  /** Cria uma nota a partir do template do tipo, na pasta padrão (ou `folder`). Nunca sobrescreve. */
  async createNote(
    type: NoteType,
    title: string,
    opts: { folder?: string; fields?: Frontmatter; body?: string; date?: string } = {},
  ): Promise<NoteRecord> {
    const def = NOTE_TYPES[type];
    if (!def) throw new ValidationError(`Tipo de nota desconhecido: ${type}`);
    if (!title?.trim()) throw new ValidationError('Título obrigatório');
    const date = opts.date ?? todayLocal();
    const name = safeName(def.event ? `${date} - ${title}` : title);
    const folder = opts.folder ?? def.folder;
    const rel = toPosix(path.join(folder, `${name}.md`));
    this.assertCanWrite(rel);
    const fields: Frontmatter = { ...(opts.fields ?? {}) };
    if (this.actor.id !== 'system' && this.actor.id !== 'luis' && fields.agente === undefined)
      fields.agente = `[[${this.actor.name ?? this.actor.id}]]`;
    this.validateFields(type, fields);
    const tplPath = this.resolve(`${TEMPLATES_DIR}/${def.template}.md`);
    if (!fs.existsSync(tplPath)) throw new NotFoundError(`Template ausente: ${def.template}`);
    let text = fs
      .readFileSync(tplPath, 'utf8')
      .replaceAll('{{title}}', name)
      .replaceAll('{{date}}', date)
      .replaceAll('{{time}}', new Date().toTimeString().slice(0, 5));
    if (Object.keys(fields).length) text = setFrontmatterKeys(text, fields);
    if (opts.body !== undefined) {
      const { rawFrontmatter } = parseNote(text);
      text = `---\n${rawFrontmatter}\n---\n\n${opts.body.trim()}\n`;
    }
    this.assertNoSecrets(text, rel);
    const abs = this.resolve(rel);
    await withLock(
      this.lockDir,
      this.lockKey(rel),
      async () => {
        if (fs.existsSync(abs))
          throw new ConflictError(`Já existe: ${rel}. Atualize a nota existente.`, { path: rel });
        await atomicWriteFile(abs, text);
      },
      { timeoutMs: this.lockTimeoutMs, owner: this.actor.id },
    );
    return this.read(rel);
  }

  /** Atualiza propriedades e/ou seções sob lock; `atualizado` vira a data de hoje. */
  async updateNote(relOrName: string, opts: UpdateOptions): Promise<NoteRecord> {
    const abs = this.resolveNote(relOrName);
    const rel = this.relative(abs);
    this.assertCanWrite(rel);
    await withLock(
      this.lockDir,
      this.lockKey(rel),
      async () => {
        const current = fs.readFileSync(abs, 'utf8');
        if (opts.expectedHash && sha256(current) !== opts.expectedHash)
          throw new ConflictError(`A nota mudou desde a leitura: ${rel}. Leia de novo e reaplique.`, {
            path: rel,
          });
        let text = current;
        const { frontmatter } = parseNote(current);
        if (frontmatter) {
          const set: Frontmatter = { ...(opts.set ?? {}) };
          if (set.atualizado === undefined) set.atualizado = todayLocal();
          this.validateFields(String(frontmatter.tipo ?? ''), set);
          text = setFrontmatterKeys(text, set);
        } else if (opts.set && Object.keys(opts.set).length) {
          throw new ValidationError(`Nota sem frontmatter: ${rel}`);
        }
        if (opts.replaceSection)
          text = replaceSection(text, opts.replaceSection.heading, opts.replaceSection.text);
        if (opts.appendToSection)
          text = appendToSection(text, opts.appendToSection.heading, opts.appendToSection.text);
        this.assertNoSecrets(text, rel);
        if (text !== current) await atomicWriteFile(abs, text);
      },
      { timeoutMs: this.lockTimeoutMs, owner: this.actor.id },
    );
    return this.read(rel);
  }

  /**
   * Cria ou substitui por inteiro uma nota GERADA a partir de uma fonte do repositório
   * (ex.: catálogo de ferramentas). Recusa sobrescrever nota que não tenha `gerado: true`,
   * para nunca apagar conteúdo escrito por pessoa ou agente. Lock + escrita atômica + checagem de segredos.
   */
  async writeGeneratedNote(
    rel: string,
    opts: { title: string; source: string; body: string; fields?: Record<string, string> },
  ): Promise<{ path: string; action: 'criada' | 'atualizada' | 'sem_mudanca' }> {
    const withExt = rel.endsWith('.md') ? rel : `${rel}.md`;
    const relPosix = toPosix(withExt);
    this.assertCanWrite(relPosix);
    const abs = this.resolve(relPosix);
    const q = (v: string) => JSON.stringify(v);
    const fm = [
      `titulo: ${q(opts.title)}`,
      'gerado: true',
      `fonte: ${q(opts.source)}`,
      `atualizado: ${todayLocal()}`,
      ...Object.entries(opts.fields ?? {}).map(([k, v]) => `${k}: ${q(v)}`),
    ];
    const text = `---\n${fm.join('\n')}\n---\n\n# ${opts.title}\n\n${opts.body.trim()}\n`;
    this.assertNoSecrets(text, relPosix);
    let action: 'criada' | 'atualizada' | 'sem_mudanca' = 'criada';
    await withLock(
      this.lockDir,
      this.lockKey(relPosix),
      async () => {
        if (fs.existsSync(abs)) {
          const current = fs.readFileSync(abs, 'utf8');
          if (parseNote(current).frontmatter?.gerado !== true)
            throw new ConflictError(`Nota existente não é gerada; não vou sobrescrever: ${relPosix}`, {
              path: relPosix,
            });
          const strip = (s: string) => s.replace(/^atualizado: .*$/m, '');
          if (strip(current) === strip(text)) {
            action = 'sem_mudanca';
            return;
          }
          action = 'atualizada';
        }
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        await atomicWriteFile(abs, text);
      },
      { timeoutMs: this.lockTimeoutMs, owner: this.actor.id },
    );
    return { path: relPosix, action };
  }

  /** Acrescenta uma linha no histórico do CHECKPOINT (mais recente no topo) e, opcionalmente, troca o "Estado atual". */
  async recordCheckpoint(entry: {
    tool: string;
    agent: string;
    summary: string;
    detail?: string;
    state?: string[];
  }): Promise<NoteRecord> {
    const rel = CHECKPOINT_FILE;
    // Qualquer agente pode registrar checkpoint; a regra de escopo não se aplica a este arquivo.
    const abs = this.resolve(rel);
    const cell = (s: string) => s.replace(/\|/g, '/').replace(/\r?\n/g, ' ').trim();
    const row = `| ${todayLocal()} | ${cell(entry.tool)} | ${cell(entry.agent)} | ${cell(entry.summary)} | ${cell(entry.detail ?? '—')} |`;
    this.assertNoSecrets(row + (entry.state ?? []).join('\n'), rel);
    await withLock(
      this.lockDir,
      this.lockKey(rel),
      async () => {
        let text = fs.readFileSync(abs, 'utf8');
        const sep = text.match(/## Histórico[\s\S]*?\n\|[-| ]+\|\r?\n/);
        if (!sep || sep.index === undefined)
          throw new ValidationError('Tabela de histórico não encontrada no CHECKPOINT');
        const at = sep.index + sep[0].length;
        text = `${text.slice(0, at)}${row}\n${text.slice(at)}`;
        if (entry.state?.length)
          text = replaceSection(text, 'Estado atual', entry.state.map((l) => `- ${l}`).join('\n'));
        text = setFrontmatterKeys(text, { atualizado: todayLocal() } satisfies Record<string, FmValue>);
        await atomicWriteFile(abs, text);
      },
      { timeoutMs: this.lockTimeoutMs, owner: this.actor.id },
    );
    return this.read(rel);
  }
}

function sectionBounds(text: string, heading: string): { start: number; end: number } | null {
  const re = new RegExp(`^## ${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]*$`, 'm');
  const m = re.exec(text);
  if (!m) return null;
  const start = m.index + m[0].length;
  const next = text.slice(start).search(/^## /m);
  return { start, end: next === -1 ? text.length : start + next };
}

export function replaceSection(text: string, heading: string, content: string): string {
  const b = sectionBounds(text, heading);
  if (!b) return `${text.trimEnd()}\n\n## ${heading}\n\n${content.trim()}\n`;
  const tail = text.slice(b.end);
  return `${text.slice(0, b.start)}\n\n${content.trim()}\n${tail ? `\n${tail}` : ''}`;
}

export function appendToSection(text: string, heading: string, content: string): string {
  const b = sectionBounds(text, heading);
  if (!b) return `${text.trimEnd()}\n\n## ${heading}\n\n${content.trim()}\n`;
  const before = text.slice(0, b.end).trimEnd();
  const tail = text.slice(b.end);
  return `${before}\n${content.trim()}\n${tail ? `\n${tail}` : ''}`;
}
