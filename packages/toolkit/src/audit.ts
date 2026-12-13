import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { assertHttpUrl, withPage } from './browser.ts';

/**
 * Auditorias locais e gratuitas: acessibilidade (axe-core no Edge), dependências (npm audit) e
 * análise estática/segredos (Semgrep via uvx, sem instalação global e com métricas desligadas).
 */

export interface A11yViolation {
  id: string;
  impact: string | null;
  help: string;
  helpUrl: string;
  nodes: number;
}

export async function accessibilityAudit(
  url: string,
): Promise<{ url: string; violations: A11yViolation[]; passes: number }> {
  assertHttpUrl(url);
  const require = createRequire(import.meta.url);
  const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  return withPage(async (page) => {
    await page.goto(url, { waitUntil: 'load' });
    await page.addScriptTag({ content: axeSource });
    const result = (await page.evaluate(
      `axe.run(document, { resultTypes: ['violations'] }).then(r => ({ violations: r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, nodes: v.nodes.length })), passes: r.passes.length }))`,
    )) as { violations: A11yViolation[]; passes: number };
    return { url, ...result };
  });
}

/** Acessibilidade de um HTML local (página de teste ou entrega), sem servidor. */
export async function accessibilityAuditHtml(
  html: string,
): Promise<{ violations: A11yViolation[]; passes: number }> {
  const require = createRequire(import.meta.url);
  const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  return withPage(async (page) => {
    await page.setContent(html, { waitUntil: 'load' });
    await page.addScriptTag({ content: axeSource });
    return (await page.evaluate(
      `axe.run(document, { resultTypes: ['violations'] }).then(r => ({ violations: r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, nodes: v.nodes.length })), passes: r.passes.length }))`,
    )) as { violations: A11yViolation[]; passes: number };
  });
}

/**
 * `shell` só para o npm no Windows (npm.cmd exige shell) e sempre com argumentos fixos;
 * comandos com argumentos vindos do usuário (Semgrep) rodam sem shell.
 */
function run(cmd: string, args: string[], cwd: string, timeoutMs = 600_000, shell = false) {
  return new Promise<{ code: number; out: string }>((resolve) => {
    const child = spawn(cmd, args, { cwd, windowsHide: true, shell });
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
      resolve({ code: code ?? 1, out });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: 127, out: err.message });
    });
  });
}

/** `npm audit --json` resumido por severidade. */
export async function dependencyAudit(cwd: string) {
  const r = await run('npm', ['audit', '--json'], cwd, 600_000, process.platform === 'win32');
  try {
    const j = JSON.parse(r.out) as { metadata?: { vulnerabilities?: Record<string, number> } };
    return { ok: true, vulnerabilities: j.metadata?.vulnerabilities ?? {} };
  } catch {
    return { ok: false, vulnerabilities: {}, error: r.out.slice(-500) };
  }
}

export const SEMGREP_VERSION = '1.189.0';

/**
 * Semgrep com regras públicas (OWASP Top 10, segredos, TypeScript) via `uvx` (cache do usuário,
 * nada instalado globalmente). `--metrics off`: não envia telemetria.
 */
export async function staticAnalysis(
  cwd: string,
  target = '.',
  configs = [
    'p/owasp-top-ten',
    'p/secrets',
    'p/typescript',
    'p/nodejsscan',
    'configs/semgrep/moneyengine.yml',
  ],
  opts: { includeIgnored?: boolean } = {},
) {
  const args = [`semgrep@${SEMGREP_VERSION}`, 'scan', '--metrics', 'off', '--json', '--quiet'];
  if (opts.includeIgnored) args.push('--no-git-ignore');
  for (const c of configs) args.push('--config', c);
  args.push(target);
  const r = await run('uvx', args, cwd, 900_000);
  try {
    const j = JSON.parse(r.out.slice(r.out.indexOf('{'))) as {
      results: {
        check_id: string;
        path: string;
        start: { line: number };
        extra: { severity: string; message: string };
      }[];
      errors: unknown[];
      paths?: { scanned?: string[] };
    };
    return {
      ok: true,
      scanned: j.paths?.scanned?.length ?? null,
      findings: j.results.map((x) => ({
        rule: x.check_id,
        file: x.path,
        line: x.start.line,
        severity: x.extra.severity,
        message: x.extra.message.slice(0, 300),
      })),
      errors: j.errors.length,
    };
  } catch {
    return { ok: false, findings: [], errors: 1, detail: r.out.slice(-800) };
  }
}
