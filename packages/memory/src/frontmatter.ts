/**
 * Frontmatter YAML do cofre: subconjunto usado pelos templates (chave: valor, listas com "- ",
 * listas inline [a, b]). Edição por linha, preservando a ordem e o resto do arquivo.
 */

export type FmScalar = string | number | boolean | null;
export type FmValue = FmScalar | FmScalar[];
export type Frontmatter = Record<string, FmValue>;

const FM_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

export interface ParsedNote {
  frontmatter: Frontmatter | null;
  rawFrontmatter: string;
  body: string;
}

export function parseScalar(raw: string): FmValue {
  const v = raw.trim();
  if (v === '' || v === 'null' || v === '~') return null;
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    if (v.startsWith('"')) {
      try {
        return JSON.parse(v) as string;
      } catch {
        /* cai para o corte simples */
      }
    }
    return v.slice(1, -1);
  }
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v.startsWith('[') && v.endsWith(']')) {
    const inner = v.slice(1, -1).trim();
    if (!inner) return [];
    return splitFlow(inner).map((x) => parseScalar(x) as FmScalar);
  }
  if (/^-?\d+(?:\.\d+)?$/.test(v)) return Number(v);
  return v;
}

/** Divide "a, "b, c", d" respeitando aspas. */
function splitFlow(s: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: string | null = null;
  for (const ch of s) {
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

export function parseYamlSubset(src: string): Frontmatter {
  const obj: Frontmatter = {};
  let key: string | null = null;
  for (const line of src.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const item = line.match(/^\s+-\s*(.*)$/);
    if (item && key) {
      const cur = obj[key];
      const list = Array.isArray(cur) ? cur : [];
      list.push(parseScalar(item[1] ?? '') as FmScalar);
      obj[key] = list;
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_.-]+):\s*(.*)$/);
    if (kv?.[1]) {
      key = kv[1];
      obj[key] = parseScalar(kv[2] ?? '');
    }
  }
  return obj;
}

export function parseNote(text: string): ParsedNote {
  const m = text.match(FM_RE);
  if (!m) return { frontmatter: null, rawFrontmatter: '', body: text };
  return {
    frontmatter: parseYamlSubset(m[1] ?? ''),
    rawFrontmatter: m[1] ?? '',
    body: text.slice(m[0].length),
  };
}

const PLAIN = /^(?:[a-z0-9][a-z0-9-]*|\d{4}-\d{2}-\d{2})$/;

export function formatValue(v: FmValue): string {
  if (v === null) return '';
  if (Array.isArray(v)) return `[${v.map((x) => formatValue(x) || '""').join(', ')}]`;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (PLAIN.test(v) && !/^(?:true|false|null|-?\d+(?:\.\d+)?)$/.test(v)) return v;
  return JSON.stringify(v);
}

/** Altera/insere chaves no frontmatter, preservando as demais linhas. */
export function setFrontmatterKeys(text: string, values: Frontmatter): string {
  const m = text.match(FM_RE);
  if (!m) throw new Error('Nota sem frontmatter');
  const lines = (m[1] ?? '').split(/\r?\n/);
  for (const [k, v] of Object.entries(values)) {
    const next = `${k}: ${formatValue(v)}`.trimEnd();
    const i = lines.findIndex((l) => l.startsWith(`${k}:`));
    if (i === -1) {
      lines.push(next);
      continue;
    }
    let j = i + 1;
    while (j < lines.length && /^\s+\S/.test(lines[j] ?? '')) j++;
    lines.splice(i, j - i, next);
  }
  return text.replace(m[0], `---\n${lines.join('\n')}\n---\n`);
}
