import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { AgentRegistry, loadWorkflows } from '../packages/core/src/index.ts';
import { findRootDir, findSecrets, parseLimits } from '../packages/shared/src/index.ts';

const root = findRootDir();
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
/** Arquivos que iriam para o GitHub: versionados + novos não ignorados. */
const shipped = git('ls-files', '--cached', '--others', '--exclude-standard', '-z')
  .split('\0')
  .filter((f) => f && fs.existsSync(path.join(root, f)));
const TEXT = /\.(md|json|ts|mjs|js|yml|yaml|txt|example|gitignore|ps1|sh|css)$|^\.[a-z]+$/i;

describe('Integridade da estrutura', () => {
  test('pastas e arquivos essenciais existem', () => {
    for (const p of [
      'README.md',
      'CLAUDE.md',
      'AGENTS.md',
      'ARCHITECTURE.md',
      'ROADMAP.md',
      'CHECKPOINT.md',
      'DECISIONS.md',
      'SECURITY.md',
      '.env.example',
      'configs/operation.json',
      'configs/finance-policy.json',
      'docs/agent-protocol.md',
      'docs/openbot.md',
      'docs/skills-mcp-matrix.md',
      'ETAPA_03_REPORT.md',
      '.claude/skills/moneyengine-tasks/SKILL.md',
      '.claude/skills/moneyengine-compliance/SKILL.md',
      'products/_template/product.json',
      '.github/workflows/ci.yml',
    ])
      assert.ok(fs.existsSync(path.join(root, p)), p);
  });
  test('configuração, agentes e workflows válidos e coerentes', () => {
    parseLimits(JSON.parse(fs.readFileSync(path.join(root, 'configs', 'operation.json'), 'utf8')));
    const agents = AgentRegistry.load(root);
    assert.equal(agents.list().length, 12);
    const wfs = loadWorkflows(root, agents);
    assert.ok(wfs.length >= 9);
    const used = new Set(wfs.flatMap((w) => w.steps.map((s) => s.agent)));
    for (const a of agents.list()) assert.ok(used.has(a.id), `agente ${a.id} participa de algum workflow`);
  });
  test('biblioteca de ângulos: pelo menos 100 originais, por categoria e objetivo', () => {
    const lib = JSON.parse(
      fs.readFileSync(path.join(root, 'agents', 'creative-producer', 'angle-library.json'), 'utf8'),
    ) as { objectives: string[]; creativeRecordFields: string[]; angles: Record<string, string>[] };
    assert.ok(lib.angles.length >= 100);
    assert.equal(new Set(lib.angles.map((a) => a.id)).size, lib.angles.length);
    assert.equal(new Set(lib.angles.map((a) => a.angle)).size, lib.angles.length);
    assert.ok(new Set(lib.angles.map((a) => a.category)).size >= 10);
    for (const a of lib.angles) {
      assert.ok(lib.objectives.includes(a.objective as string), a.id);
      assert.ok(a.hookTemplate && a.proofRequired, a.id);
      assert.doesNotMatch(
        `${a.angle} ${a.hookTemplate}`,
        /garantid[oa] de ganh|fique rico|renda garantida/i,
        a.id,
      );
    }
    assert.equal(lib.creativeRecordFields.length, 10);
  });
  test('subagentes gerados não têm modo irrestrito nem a ferramenta de delegação nativa', () => {
    for (const f of fs.readdirSync(path.join(root, '.claude', 'agents'))) {
      const md = fs.readFileSync(path.join(root, '.claude', 'agents', f), 'utf8');
      assert.doesNotMatch(md, /bypassPermissions|dangerously|permissionMode:/, f);
      assert.doesNotMatch(md.split('---')[1] ?? '', /\bAgent\b/, f);
    }
  });
  test('template de produto é válido e tem marcadores de substituição', () => {
    const raw = fs.readFileSync(path.join(root, 'products', '_template', 'product.json'), 'utf8');
    const p = JSON.parse(raw);
    assert.equal(p.id, '__PRODUCT_ID__');
    assert.equal(p.status, 'idea');
    assert.equal(p.commerce.checkoutStatus, 'pending');
    assert.equal(p.brand.faceless, true);
  });
});

describe('Proteção de arquivos sensíveis', () => {
  test('.gitignore cobre segredos e dados locais', () => {
    for (const f of [
      '.env',
      '.env.local',
      'data/moneyengine.db',
      'logs/x.log',
      '.claude/settings.local.json',
      'chave.pem',
      'secrets/a.txt',
    ])
      assert.doesNotThrow(() => git('check-ignore', '-q', f), `${f} deve ser ignorado`);
    assert.throws(() => git('check-ignore', '-q', '.env.example'), '.env.example deve ser versionado');
  });
  test('.env.example não contém valores', () => {
    const lines = fs.readFileSync(path.join(root, '.env.example'), 'utf8').split('\n');
    for (const l of lines) {
      const m = /^\s*#?\s*([A-Z][A-Z0-9_]+)=(.*)$/.exec(l);
      if (!m) continue;
      const value = (m[2] ?? '').trim();
      assert.ok(
        value === '' || ['development', 'production', 'test'].includes(value),
        `${m[1]} tem valor: ${value}`,
      );
    }
  });
  test('nenhum segredo nem caminho pessoal nos arquivos que vão para o GitHub', () => {
    // Caminhos de perfil de usuário em qualquer sistema; o nome do usuário local só fora do CI
    // (no CI o usuário é genérico, ex.: "runner", e daria falso positivo).
    const user = os.userInfo().username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const personal = new RegExp(
      `[A-Z]:[\\\\/]Users[\\\\/]|/home/[a-z]|/Users/[A-Za-z]${process.env.CI ? '' : `|\\b${user}\\b`}`,
      'i',
    );
    // Falsos positivos revisados à mão em skills de terceiros (referências a variáveis, nomes de robôs,
    // código). Exceção exata por arquivo + trecho: qualquer outro achado no mesmo arquivo continua falhando.
    const allow = JSON.parse(
      fs.readFileSync(path.join(root, 'configs', 'secret-scan-allowlist.json'), 'utf8'),
    ) as { entries: { file: string; match: string; reason: string }[] };
    const allowed = (f: string, match: string) =>
      allow.entries.some(
        (e) => (e.file === f || f === 'configs/secret-scan-allowlist.json') && match.startsWith(e.match),
      );
    const problems: string[] = [];
    for (const f of shipped) {
      if (!TEXT.test(path.basename(f)) || f === 'package-lock.json') continue;
      const text = fs.readFileSync(path.join(root, f), 'utf8');
      for (const s of findSecrets(text))
        if (!allowed(f, text.slice(s.index, s.index + 120)))
          problems.push(`${f}: possível segredo (${s.pattern})`);
      if (personal.test(text)) problems.push(`${f}: caminho ou nome de usuário pessoal`);
    }
    assert.deepEqual(problems, []);
  });
});
