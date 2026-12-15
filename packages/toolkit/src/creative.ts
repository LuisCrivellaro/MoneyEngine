import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ValidationError } from '../../shared/src/index.ts';
import { renderHtmlToPng } from './browser.ts';

/**
 * Produção local de criativos, sem custo e sem rosto:
 * HTML/CSS → PNG nos formatos das plataformas (Playwright + Edge), PNG → vídeo MP4 (FFmpeg),
 * narração com a voz do Windows (SAPI, pt-BR "Maria") e legenda SRT ao lado do vídeo.
 * Todo criativo gerado aqui é marcado como produzido com ferramentas digitais; UGC com IA exige
 * identificação explícita (skill moneyengine-compliance).
 */

export interface AdFormat {
  id: string;
  platform: string;
  placement: string;
  width: number;
  height: number;
  ratio: string;
  safeZone: string;
}

export const AD_FORMATS: AdFormat[] = [
  {
    id: 'meta-feed-square',
    platform: 'Meta',
    placement: 'Feed',
    width: 1080,
    height: 1080,
    ratio: '1:1',
    safeZone: 'margem de 5% em volta',
  },
  {
    id: 'meta-feed-portrait',
    platform: 'Meta',
    placement: 'Feed',
    width: 1080,
    height: 1350,
    ratio: '4:5',
    safeZone: 'margem de 5% em volta',
  },
  {
    id: 'meta-stories-reels',
    platform: 'Meta',
    placement: 'Stories/Reels',
    width: 1080,
    height: 1920,
    ratio: '9:16',
    safeZone: 'livres 14% no topo e 35% embaixo',
  },
  {
    id: 'tiktok-in-feed',
    platform: 'TikTok',
    placement: 'In-Feed',
    width: 1080,
    height: 1920,
    ratio: '9:16',
    safeZone: 'evitar 150px no topo, 400px embaixo e 140px à direita',
  },
  {
    id: 'youtube-instream',
    platform: 'YouTube',
    placement: 'In-stream',
    width: 1920,
    height: 1080,
    ratio: '16:9',
    safeZone: 'evitar o canto inferior esquerdo (botões)',
  },
  {
    id: 'youtube-shorts',
    platform: 'YouTube',
    placement: 'Shorts',
    width: 1080,
    height: 1920,
    ratio: '9:16',
    safeZone: 'Texto e CTA fora dos ~15% de cima e dos ~35% de baixo (título, botões e descrição do Shorts)',
  },
  {
    id: 'youtube-thumbnail',
    platform: 'YouTube',
    placement: 'Miniatura',
    width: 1280,
    height: 720,
    ratio: '16:9',
    safeZone: 'duração cobre o canto inferior direito',
  },
  {
    id: 'carousel-square',
    platform: 'Instagram/LinkedIn',
    placement: 'Carrossel',
    width: 1080,
    height: 1080,
    ratio: '1:1',
    safeZone: 'margem de 5%',
  },
  {
    id: 'carousel-portrait',
    platform: 'Instagram',
    placement: 'Carrossel',
    width: 1080,
    height: 1350,
    ratio: '4:5',
    safeZone: 'margem de 5%',
  },
  {
    id: 'google-display-rect',
    platform: 'Google',
    placement: 'Display',
    width: 1200,
    height: 628,
    ratio: '1.91:1',
    safeZone: 'texto curto, logo legível',
  },
];

export function formatById(id: string): AdFormat {
  const f = AD_FORMATS.find((x) => x.id === id);
  if (!f)
    throw new ValidationError(`Formato desconhecido: ${id} (${AD_FORMATS.map((x) => x.id).join(', ')})`);
  return f;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Preenche um template HTML: `{{chave}}` recebe texto escapado; `{{{chave}}}` recebe HTML cru
 * (só para valores do próprio projeto). Também injeta `{{width}}`, `{{height}}`, `{{ratio}}`, `{{format}}`.
 * Chave ausente é erro (evita publicar "{{titulo}}" por engano).
 */
export function fillTemplate(tpl: string, vars: Record<string, string>, format?: AdFormat): string {
  const all: Record<string, string> = { ...vars };
  if (format) {
    all.width = String(format.width);
    all.height = String(format.height);
    all.ratio = format.ratio;
    all.format = format.id;
  }
  const missing = new Set<string>();
  const out = tpl
    .replace(/\{\{\{\s*([\w-]+)\s*\}\}\}/g, (_, k: string) => {
      if (!(k in all)) missing.add(k);
      return all[k] ?? '';
    })
    .replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, k: string) => {
      if (!(k in all)) missing.add(k);
      return escapeHtml(all[k] ?? '');
    });
  if (missing.size) throw new ValidationError(`Template sem valor para: ${[...missing].join(', ')}`);
  return out;
}

/** Gera um PNG por formato a partir do mesmo template (variações por tamanho). */
export async function renderFormats(opts: {
  template: string;
  vars: Record<string, string>;
  formats: string[];
  outDir: string;
  baseName: string;
}): Promise<string[]> {
  const files: string[] = [];
  for (const id of opts.formats) {
    const f = formatById(id);
    const html = fillTemplate(opts.template, opts.vars, f);
    const out = path.join(opts.outDir, `${opts.baseName}-${f.id}.png`);
    files.push(await renderHtmlToPng(html, out, { width: f.width, height: f.height }));
  }
  return files;
}

function run(cmd: string, args: string[], timeoutMs = 300_000): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let out = '';
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on('data', (d) => {
      out += d;
    });
    child.stderr.on('data', (d) => {
      out += d;
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, out: out.slice(-4_000) });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: 127, out: err.message });
    });
  });
}

export const ffmpegPath = () => process.env.MONEYENGINE_FFMPEG_PATH || 'ffmpeg';

/** Monta os argumentos do FFmpeg para um vídeo de slides com fade (testável sem executar). */
export function slideshowArgs(opts: {
  images: string[];
  secondsEach: number;
  width: number;
  height: number;
  out: string;
  audio?: string;
}): string[] {
  if (!opts.images.length) throw new ValidationError('video: nenhuma imagem');
  if (!(opts.secondsEach >= 1 && opts.secondsEach <= 30))
    throw new ValidationError('video: 1 a 30 s por imagem');
  const args = ['-y', '-hide_banner', '-loglevel', 'error'];
  for (const img of opts.images) args.push('-loop', '1', '-t', String(opts.secondsEach), '-i', img);
  if (opts.audio) args.push('-i', opts.audio);
  const d = opts.secondsEach;
  const fade = Math.min(0.4, d / 4);
  const parts = opts.images.map(
    (_, i) =>
      `[${i}:v]scale=${opts.width}:${opts.height}:force_original_aspect_ratio=decrease,pad=${opts.width}:${opts.height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,fade=t=in:st=0:d=${fade},fade=t=out:st=${d - fade}:d=${fade}[v${i}]`,
  );
  const concat = `${opts.images.map((_, i) => `[v${i}]`).join('')}concat=n=${opts.images.length}:v=1:a=0[outv]`;
  args.push('-filter_complex', `${parts.join(';')};${concat}`, '-map', '[outv]');
  if (opts.audio) args.push('-map', `${opts.images.length}:a`, '-c:a', 'aac', '-b:a', '128k', '-shortest');
  args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', opts.out);
  return args;
}

export async function slideshowVideo(opts: Parameters<typeof slideshowArgs>[0]): Promise<string> {
  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  const r = await run(ffmpegPath(), slideshowArgs(opts));
  if (r.code !== 0) throw new ValidationError(`FFmpeg falhou (${r.code}): ${r.out.trim().slice(-600)}`);
  return opts.out;
}

/** Duração de um arquivo de mídia em segundos (ffprobe). */
export async function mediaDuration(file: string): Promise<number | null> {
  const probe = ffmpegPath().replace(/ffmpeg(\.exe)?$/i, (m) => m.replace('ffmpeg', 'ffprobe'));
  const r = await run(probe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  const n = Number.parseFloat(r.out.trim());
  return r.code === 0 && Number.isFinite(n) ? n : null;
}

/**
 * Narração local com a voz do Windows (System.Speech). Gera WAV. O texto vai por arquivo,
 * nunca pela linha de comando. Qualidade "robótica": serve para rascunho e demonstração.
 */
/** `rate`: velocidade da voz SAPI, inteiro de -10 a 10 (0 = normal; anúncios curtos usam 2). */
export async function narrate(
  text: string,
  out: string,
  voice = 'Microsoft Maria Desktop',
  rate = 0,
): Promise<string> {
  if (process.platform !== 'win32') throw new ValidationError('narração local só no Windows (SAPI)');
  if (!Number.isInteger(rate) || rate < -10 || rate > 10)
    throw new ValidationError('narração: rate inteiro de -10 a 10');
  if (!text.trim()) throw new ValidationError('narração: texto vazio');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const txt = `${out}.txt`;
  fs.writeFileSync(txt, text, 'utf8');
  const ps = [
    'Add-Type -AssemblyName System.Speech',
    '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
    `$s.SelectVoice('${voice.replace(/'/g, "''")}')`,
    `$s.Rate = ${rate}`,
    `$s.SetOutputToWaveFile('${out.replace(/'/g, "''")}')`,
    `$s.Speak([System.IO.File]::ReadAllText('${txt.replace(/'/g, "''")}', [System.Text.Encoding]::UTF8))`,
    '$s.Dispose()',
  ].join('; ');
  const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], 120_000);
  fs.rmSync(txt, { force: true });
  if (r.code !== 0 || !fs.existsSync(out))
    throw new ValidationError(`Narração falhou: ${r.out.trim().slice(-400)}`);
  return out;
}

const ts = (sec: number) => {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const r = ms % 1000;
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
};

/** Legenda SRT: uma linha por bloco, distribuída igualmente na duração total. */
export function buildSrt(lines: string[], totalSeconds: number): string {
  const clean = lines.map((l) => l.replace(/^﻿/, '').trim()).filter(Boolean);
  if (!clean.length) throw new ValidationError('srt: sem linhas');
  if (!(totalSeconds > 0)) throw new ValidationError('srt: duração inválida');
  const each = totalSeconds / clean.length;
  return clean.map((l, i) => `${i + 1}\n${ts(i * each)} --> ${ts((i + 1) * each)}\n${l}\n`).join('\n');
}
