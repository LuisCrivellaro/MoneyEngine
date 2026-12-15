import fs from 'node:fs';
import path from 'node:path';
import { buildSrt, fillTemplate, formatById } from '../../toolkit/src/creative.ts';
import type { MediaTools } from './providers.ts';
import type { ProductBrief, VideoScript } from './types.ts';

/**
 * Produção dos materiais com as ferramentas locais. Toda imagem de produto é captura real do
 * app (dados de exemplo rotulados). Vídeo = quadros renderizados + narração sintética
 * identificada + legenda SRT. UGC não é renderizado: exige pessoa real e divulgação.
 */

export const TEMPLATE_DIR = path.join('assets', 'creative-templates', 'marketing');

export function brandVars(brief: ProductBrief): Record<string, string> {
  const c = brief.brand.colors;
  return {
    bg: c.paper ?? c.bg ?? '#ffffff',
    ink: c.ink ?? '#111111',
    accent: c.accent ?? '#1f5f6b',
    accentInk: c['accent-ink'] ?? '#ffffff',
    soft: c['accent-soft'] ?? c['surface-2'] ?? '#eeeeee',
    brand: brief.brand.name,
  };
}

export function padFor(formatId: string): { padTop: string; padBottom: string } {
  const f = formatById(formatId);
  if (f.height / f.width > 1.5) return { padTop: '14%', padBottom: '30%' };
  return { padTop: '6%', padBottom: '6%' };
}

export function dataUri(file: string): string {
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : 'image/png';
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

export function templateHtml(rootDir: string, name: string): string {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`template inválido: ${name}`);
  return fs.readFileSync(path.join(rootDir, TEMPLATE_DIR, `${name}.html`), 'utf8');
}

export async function renderStatic(o: {
  rootDir: string;
  brief: ProductBrief;
  template: string;
  vars: Record<string, string>;
  formatId: string;
  screen?: string;
  out: string;
  tools: MediaTools;
}): Promise<{ file: string; width: number; height: number }> {
  const f = formatById(o.formatId);
  const shot = o.screen ? dataUri(path.join(o.rootDir, 'products', o.brief.slug, o.screen)) : '';
  const htmlDoc = fillTemplate(
    templateHtml(o.rootDir, o.template),
    { layout: shot ? 'com-tela' : 'texto', ...brandVars(o.brief), ...padFor(o.formatId), ...o.vars, shot },
    f,
  );
  await o.tools.renderPng(htmlDoc, o.out, { width: f.width, height: f.height });
  return { file: o.out, width: f.width, height: f.height };
}

/** Texto do roteiro em Markdown (vai para a biblioteca e para o repositório). */
export function scriptMarkdown(s: VideoScript): string {
  const lines = [
    `# ${s.title}`,
    '',
    `- Tipo: ${s.kind === 'ugc' ? 'roteiro UGC' : s.kind === 'demo' ? 'roteiro de demonstração' : 'roteiro de vídeo'}`,
    `- Conceito: ${s.concept} · Framework: ${s.framework} · Plataforma: ${s.platform} · Duração-alvo: ${s.durationSec}s`,
    `- Divulgação: ${s.disclosure}`,
    '',
    '| # | Tempo | Visual | Fala | Texto na tela |',
    '|---|---|---|---|---|',
  ];
  let t = 0;
  s.scenes.forEach((sc, i) => {
    lines.push(`| ${i + 1} | ${t}–${t + sc.seconds}s | ${sc.visual} | ${sc.voice} | ${sc.onScreen} |`);
    t += sc.seconds;
  });
  return `${lines.join('\n')}\n`;
}

/**
 * Renderiza um vídeo de cenas: um quadro por cena (template slide), narração com voz
 * sintética e legenda. A duração de cada quadro acompanha a narração.
 */
export async function renderVideo(o: {
  rootDir: string;
  brief: ProductBrief;
  script: VideoScript;
  formatId: string;
  outDir: string;
  tools: MediaTools;
}): Promise<{
  file: string;
  srt: string;
  durationSec: number | null;
  frames: string[];
  width: number;
  height: number;
}> {
  const f = formatById(o.formatId);
  fs.mkdirSync(o.outDir, { recursive: true });
  const frames: string[] = [];
  const screens = o.script.screens ?? [];
  for (const [i, sc] of o.script.scenes.entries()) {
    const out = path.join(o.outDir, `${o.script.id}-q${String(i + 1).padStart(2, '0')}.png`);
    await renderStatic({
      rootDir: o.rootDir,
      brief: o.brief,
      template: 'slide',
      vars: {
        kicker: `${i + 1}/${o.script.scenes.length}`,
        headline: sc.onScreen,
        sub: screens[i] ? '' : sc.voice,
        foot: o.script.disclosure,
      },
      formatId: o.formatId,
      screen: screens[i] ?? undefined,
      out,
      tools: o.tools,
    });
    frames.push(out);
  }
  const voice = o.script.scenes.map((s) => s.voice).join(' ');
  const wav = path.join(o.outDir, `${o.script.id}.wav`);
  await o.tools.narrate(voice, wav);
  const audioSec = (await o.tools.duration(wav)) ?? o.script.durationSec;
  const each = Math.min(30, Math.max(1, Math.ceil(audioSec / frames.length)));
  const file = path.join(o.outDir, `${o.script.id}.mp4`);
  await o.tools.slideshow({
    images: frames,
    secondsEach: each,
    width: f.width,
    height: f.height,
    out: file,
    audio: wav,
  });
  const total = (await o.tools.duration(file)) ?? each * frames.length;
  const srt = path.join(o.outDir, `${o.script.id}.srt`);
  fs.writeFileSync(
    srt,
    buildSrt(
      o.script.scenes.map((s) => s.voice),
      total,
    ),
    'utf8',
  );
  fs.rmSync(wav, { force: true });
  return { file, srt, durationSec: total, frames, width: f.width, height: f.height };
}
