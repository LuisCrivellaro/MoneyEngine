import { ValidationError } from '../../shared/src/errors.ts';

/**
 * Gerador de PDF mínimo e sem dependências (PDF 1.4, fontes padrão Helvetica, codificação
 * WinAnsi, que cobre os acentos do português e do espanhol). Serve para fichas, recibos,
 * relatórios e tabelas simples gerados no aparelho do cliente, sem servidor.
 * Para PDFs ricos (imagens, assinatura desenhada), o produto pode trocar por uma biblioteca.
 */

export const A4 = { width: 595.28, height: 841.89 } as const;

export interface TextOptions {
  size?: number;
  bold?: boolean;
  /** Cinza de 0 (preto) a 1 (branco). */
  gray?: number;
}

/** Caracteres fora do Latin-1/WinAnsi viram "?" (o PDF nunca sai quebrado). */
function winAnsi(text: string): string {
  const extra: Record<string, number> = {
    '€': 0x80,
    '‚': 0x82,
    '„': 0x84,
    '…': 0x85,
    '‘': 0x91,
    '’': 0x92,
    '“': 0x93,
    '”': 0x94,
    '•': 0x95,
    '–': 0x96,
    '—': 0x97,
    '™': 0x99,
  };
  let out = '';
  for (const ch of text.normalize('NFC')) {
    const code = ch.codePointAt(0) ?? 63;
    if (code === 0x0a || code === 0x0d) continue;
    if (code >= 0x20 && code <= 0x7e) out += ch;
    else if (code >= 0xa0 && code <= 0xff) out += String.fromCharCode(code);
    else if (extra[ch] !== undefined) out += String.fromCharCode(extra[ch]);
    else out += '?';
  }
  return out.replace(/[\\()]/g, (m) => `\\${m}`);
}

const num = (n: number) => {
  if (!Number.isFinite(n)) throw new ValidationError('pdf: coordenada inválida');
  return Number(n.toFixed(2)).toString();
};

/** Largura aproximada de Helvetica (média de 0,5 em) para quebrar linhas sem tabela de métricas. */
export function approxTextWidth(text: string, size: number, bold = false): number {
  return text.length * size * (bold ? 0.56 : 0.52);
}

/** Quebra um parágrafo em linhas que cabem em `maxWidth` pontos. */
export function wrapText(text: string, maxWidth: number, size: number, bold = false): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (approxTextWidth(next, size, bold) <= maxWidth || !cur) cur = next;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export class PdfPage {
  readonly ops: string[] = [];
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  text(x: number, y: number, text: string, o: TextOptions = {}): this {
    const size = o.size ?? 11;
    const font = o.bold ? 'F2' : 'F1';
    const gray = o.gray ?? 0;
    this.ops.push(
      `BT ${num(gray)} g /${font} ${num(size)} Tf ${num(x)} ${num(y)} Td (${winAnsi(text)}) Tj ET`,
    );
    return this;
  }

  line(x1: number, y1: number, x2: number, y2: number, width = 0.5): this {
    this.ops.push(`${num(width)} w ${num(x1)} ${num(y1)} m ${num(x2)} ${num(y2)} l S`);
    return this;
  }

  rect(x: number, y: number, w: number, h: number, o: { fillGray?: number; stroke?: boolean } = {}): this {
    const fill = o.fillGray !== undefined ? `${num(o.fillGray)} g ` : '';
    const paint = o.fillGray !== undefined ? (o.stroke ? 'B' : 'f') : 'S';
    this.ops.push(`${fill}${num(x)} ${num(y)} ${num(w)} ${num(h)} re ${paint} 0 g`);
    return this;
  }
}

export class PdfDoc {
  readonly pages: PdfPage[] = [];
  private readonly meta: { title: string; author?: string; createdAt?: Date };
  constructor(meta: { title: string; author?: string; createdAt?: Date }) {
    this.meta = meta;
  }

  addPage(size: { width: number; height: number } = A4): PdfPage {
    const p = new PdfPage(size.width, size.height);
    this.pages.push(p);
    return p;
  }

  /** Serializa o documento. Offsets da tabela xref calculados em bytes (todos os bytes < 256). */
  toBytes(): Uint8Array {
    if (this.pages.length === 0) throw new ValidationError('pdf: documento sem páginas');
    const objects: string[] = [];
    const add = (body: string) => objects.push(body); // id = índice + 1
    const firstPage = 6;
    const kids = this.pages.map((_, i) => `${firstPage + i * 2} 0 R`).join(' ');
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add(`<< /Type /Pages /Kids [${kids}] /Count ${this.pages.length} >>`);
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const d = (this.meta.createdAt ?? new Date()).toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const author = this.meta.author ? ` /Author (${winAnsi(this.meta.author)})` : '';
    add(
      `<< /Title (${winAnsi(this.meta.title)})${author} /Producer (MoneyEngine) /CreationDate (D:${d}Z) >>`,
    );
    this.pages.forEach((p, i) => {
      const content = p.ops.join('\n');
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(p.width)} ${num(p.height)}] ` +
          `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${firstPage + i * 2 + 1} 0 R >>`,
      );
      add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    });
    let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
    const offsets: number[] = [];
    objects.forEach((body, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i);
    return bytes;
  }
}

export interface TableColumn {
  header: string;
  width: number;
  align?: 'left' | 'right';
}

/**
 * Escreve título, parágrafos e uma tabela simples com quebra automática de página.
 * Devolve o documento pronto para `toBytes()`.
 */
export function simpleReport(input: {
  title: string;
  subtitle?: string;
  paragraphs?: string[];
  columns?: TableColumn[];
  rows?: string[][];
  footer?: string;
  createdAt?: Date;
}): PdfDoc {
  const doc = new PdfDoc({ title: input.title, createdAt: input.createdAt ?? new Date() });
  const margin = 48;
  const maxW = A4.width - margin * 2;
  let page = doc.addPage();
  let y = A4.height - margin;
  const ensure = (h: number) => {
    if (y - h < margin + 20) {
      if (input.footer) page.text(margin, margin - 20, input.footer, { size: 8, gray: 0.4 });
      page = doc.addPage();
      y = A4.height - margin;
    }
  };
  page.text(margin, y, input.title, { size: 18, bold: true });
  y -= 24;
  if (input.subtitle) {
    page.text(margin, y, input.subtitle, { size: 10, gray: 0.35 });
    y -= 20;
  }
  for (const p of input.paragraphs ?? []) {
    for (const l of wrapText(p, maxW, 11)) {
      ensure(15);
      page.text(margin, y, l, { size: 11 });
      y -= 15;
    }
    y -= 6;
  }
  const cols = input.columns ?? [];
  if (cols.length) {
    const total = cols.reduce((s, c) => s + c.width, 0);
    if (total > maxW + 0.5) throw new ValidationError('pdf: colunas mais largas que a página');
    const drawRow = (cells: string[], bold: boolean) => {
      ensure(18);
      let x = margin;
      cols.forEach((c, i) => {
        const raw = cells[i] ?? '';
        const size = 10;
        let cell = raw;
        while (cell.length > 1 && approxTextWidth(cell, size, bold) > c.width - 8) cell = cell.slice(0, -1);
        if (cell !== raw) cell = `${cell.slice(0, -1)}…`;
        const tx = c.align === 'right' ? x + c.width - 4 - approxTextWidth(cell, size, bold) : x + 4;
        page.text(tx, y, cell, { size, bold });
        x += c.width;
      });
      y -= 6;
      page.line(margin, y, margin + total, y, bold ? 0.8 : 0.3);
      y -= 12;
    };
    drawRow(
      cols.map((c) => c.header),
      true,
    );
    for (const r of input.rows ?? []) drawRow(r, false);
  }
  if (input.footer) page.text(margin, margin - 20, input.footer, { size: 8, gray: 0.4 });
  return doc;
}
