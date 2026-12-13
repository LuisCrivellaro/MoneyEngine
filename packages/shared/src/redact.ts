/**
 * Detecção e mascaramento de segredos e dados pessoais.
 * Usado antes de gravar no cofre, em logs e na varredura do repositório.
 */

export interface SecretPattern {
  name: string;
  re: RegExp;
}

export const SECRET_PATTERNS: readonly SecretPattern[] = [
  { name: 'chave estilo sk-', re: /\bsk-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{20,}/g },
  { name: 'token GitHub', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/g },
  { name: 'chave AWS', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'token Slack', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { name: 'chave Google', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: 'chave Stripe', re: /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}/g },
  { name: 'chave privada', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: 'JWT', re: /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/g },
  {
    name: 'credencial com valor',
    re: /\b(?:senha|password|passwd|api[_-]?key|client[_-]?secret|secret|token|hottok)\s*[:=]\s*["']?[^\s"'`|,)<>]{8,}/gi,
  },
];

const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const SENSITIVE_KEY =
  /^(?:.*(?:password|senha|secret|token|api[_-]?key|authorization|cookie|hottok|credential).*)$/i;

export interface SecretFinding {
  pattern: string;
  index: number;
}

/** Retorna os padrões de segredo encontrados (sem devolver o valor). */
export function findSecrets(text: string): SecretFinding[] {
  const out: SecretFinding[] = [];
  for (const p of SECRET_PATTERNS) {
    p.re.lastIndex = 0;
    for (const m of text.matchAll(p.re)) out.push({ pattern: p.name, index: m.index ?? 0 });
  }
  return out;
}

export function redactText(text: string, opts: { emails?: boolean } = { emails: true }): string {
  let out = text;
  for (const p of SECRET_PATTERNS) out = out.replace(p.re, '[REDACTED]');
  if (opts.emails !== false) out = out.replace(EMAIL, '[EMAIL]');
  return out;
}

/** Mascara recursivamente objetos para log: chaves sensíveis e valores com padrão de segredo. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[...]';
  if (typeof value === 'string') return redactText(value);
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] =
        SENSITIVE_KEY.test(k) && v !== null && v !== undefined && v !== ''
          ? '[REDACTED]'
          : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}
