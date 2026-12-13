/** Utilitários de HTML do servidor de vendas: escape, cabeçalhos de segurança e moldura. */

const MAP: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => MAP[c] as string);

/** Template literal que escapa toda interpolação, exceto valores marcados com `raw`. */
export class Raw {
  readonly html: string;
  constructor(h: string) {
    this.html = h;
  }
  toString() {
    return this.html;
  }
}
export const raw = (s: string) => new Raw(s);

export function html(strings: TemplateStringsArray, ...vals: unknown[]): Raw {
  let out = strings[0] ?? '';
  vals.forEach((v, i) => {
    const part = Array.isArray(v)
      ? v.map((x) => (x instanceof Raw ? x.html : esc(x))).join('')
      : v instanceof Raw
        ? v.html
        : esc(v);
    out += part + (strings[i + 1] ?? '');
  });
  return new Raw(out);
}

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

/** CSP sem script inline: scripts só de arquivos do próprio servidor. */
export const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'";

export function envBanner(env: 'teste' | 'producao'): Raw {
  if (env !== 'teste') return raw('');
  return html`<div class="env-banner" role="note"><strong>Ambiente de teste.</strong> Dados simulados; nenhuma cobrança, envio ou publicação real.</div>`;
}

/** Formata data ISO em pt-BR (dia/mês/ano hora:min), fuso de São Paulo. */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));
}

export function money(cents: number | null | undefined, currency = 'BRL'): string {
  if (cents === null || cents === undefined) return '-';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency })
    .format(cents / 100)
    .replace(/ /g, ' ');
}
