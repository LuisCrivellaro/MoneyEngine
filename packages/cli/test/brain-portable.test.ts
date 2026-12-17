import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { installNotes, packNotes, unpackNotes, validateNotes } from '../../memory/src/portable.ts';
import { makeVault } from '../../memory/test/fixture.ts';
import { ConflictError, ValidationError } from '../../shared/src/index.ts';
import { brainBaseline } from '../src/brain-portable.ts';

// Todos os testes usam pastas temporárias novas. Nenhum cofre real é lido ou alterado.
const root = path.resolve(import.meta.dirname, '..', '..', '..');
const main = path.join(root, 'packages', 'cli', 'src', 'main.ts');
const tmp = (p: string) => fs.mkdtempSync(path.join(os.tmpdir(), `me-port-${p}-`));
const baseEnv = () => {
  const e: NodeJS.ProcessEnv = { ...process.env };
  for (const k of Object.keys(e)) if (k.startsWith('MONEYENGINE_') || k === 'CLAUDE_CLI_PATH') delete e[k];
  return e;
};
const me = (dataDir: string, args: string[], extra: Record<string, string> = {}) => {
  const env = {
    ...baseEnv(),
    MONEYENGINE_SKIP_DOTENV: '1',
    MONEYENGINE_ENV: 'test',
    MONEYENGINE_DATA_DIR: dataDir,
    MONEYENGINE_LOG_DIR: path.join(dataDir, 'logs'),
    ...extra,
  };
  const r = spawnSync(process.execPath, [main, 'brain', ...args], { env, encoding: 'utf8', cwd: root });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};
const brainDir = (d: string) => path.join(d, 'MoneyEngine Brain');
const exported = (out: string) => {
  const m = out.match(/Pacote: (.+\.me-brain\.json)/);
  assert.ok(m, out);
  return path.resolve(root, m[1] as string);
};
const baseline = brainBaseline(root);

describe('MoneyEngine Brain portátil', () => {
  test('corpo pela entrada padrão passa pelo escopo do papel e pelo filtro de segredos', () => {
    const d = tmp('stdin');
    assert.equal(me(d, ['install']).code, 0);
    const create = (type: string, title: string, input: string) =>
      spawnSync(
        process.execPath,
        [main, 'brain', 'new', type, title, '--agent', 'orchestrator', '--body-stdin'],
        {
          cwd: root,
          input,
          encoding: 'utf8',
          env: {
            ...baseEnv(),
            MONEYENGINE_DATA_DIR: d,
            MONEYENGINE_ENV: 'test',
            MONEYENGINE_SKIP_DOTENV: '1',
            MONEYENGINE_LOG_DIR: path.join(d, 'logs'),
            MONEYENGINE_EXECUTOR: 'ensaio-local',
          },
        },
      );
    const ok = create('aprendizado', 'Ensaio', 'Registro sintético\ncom duas linhas.');
    assert.equal(ok.status, 0, ok.stderr);
    const file = ok.stdout.replace('Criada: ', '').trim();
    const note = fs.readFileSync(path.join(brainDir(d), file), 'utf8');
    assert.match(note, /Registro sintético\ncom duas linhas/);
    assert.match(note, /Orchestrator/);
    assert.match(create('oferta', 'Negado', 'Texto').stderr, /não pode escrever/);
    assert.match(create('aprendizado', 'Bloqueado', `ghp_${'Zz9'.repeat(12)}`).stderr, /segredo/);
    assert.match(create('aprendizado', 'Vazio', ' ').stderr, /UTF-8/);
    assert.match(create('aprendizado', 'Longo', 'a'.repeat(65537)).stderr, /64 KiB/);
  });
  test('instala em pasta nova, verifica e repete a instalação sem sobrescrever', () => {
    const d = tmp('install');
    const first = me(d, ['install']);
    assert.equal(first.code, 0, first.out);
    assert.match(first.out, new RegExp(`${baseline.size} notas`));
    const checkpoint = path.join(brainDir(d), '00 - Command Center', 'CHECKPOINT.md');
    fs.appendFileSync(checkpoint, '\nNota local de teste.\n');
    const before = fs.readFileSync(checkpoint, 'utf8');
    const again = me(d, ['install']);
    assert.equal(again.code, 0, again.out);
    assert.match(again.out, /Sem sobrescrita/);
    assert.equal(fs.readFileSync(checkpoint, 'utf8'), before);
    assert.equal(me(d, ['verify']).code, 0);
    // Nota da base editada não sai sem revisão explícita.
    const blocked = me(d, ['export']);
    assert.notEqual(blocked.code, 0);
    assert.match(blocked.out, /editadas localmente[\s\S]*CHECKPOINT\.md/);
    const reviewed = me(d, ['export', '--include', '00 - Command Center/CHECKPOINT.md']);
    assert.equal(reviewed.code, 0, reviewed.out);
    const notes = unpackNotes(fs.readFileSync(exported(reviewed.out), 'utf8'), baseline);
    assert.match(notes.get('00 - Command Center/CHECKPOINT.md') ?? '', /Nota local de teste/);
  });

  test('exporta e restaura somente em pasta de dados nova', () => {
    const src = tmp('src');
    assert.equal(me(src, ['install']).code, 0);
    const exp = me(src, ['export']);
    assert.equal(exp.code, 0, exp.out);
    const file = exported(exp.out);
    const dst = tmp('dst');
    const res = me(dst, ['restore', '--file', file]);
    assert.equal(res.code, 0, res.out);
    assert.match(res.out, /Nenhuma conta ou credencial/);
    assert.equal(me(dst, ['verify']).code, 0);
    const again = me(dst, ['restore', '--file', file]);
    assert.notEqual(again.code, 0);
    assert.match(again.out, /Cofre externo|sobrescrito|CONFLICT/i);
    // Exportar de novo o mesmo conteúdo é idempotente.
    assert.equal(exported(me(src, ['export']).out), file);
  });

  test('inclusão explícita de nota limpa viaja; dado sensível sintético bloqueia', () => {
    const d = tmp('include');
    assert.equal(me(d, ['install']).code, 0);
    const rel = '13 - Collective Memory/Aprendizados/Teste portátil.md';
    const abs = path.join(brainDir(d), ...rel.split('/'));
    fs.writeFileSync(abs, '# Teste portátil\n\nAprendizado reutilizável sem dado pessoal.\n');
    const ok = me(d, ['export', '--include', rel]);
    assert.equal(ok.code, 0, ok.out);
    const notes = unpackNotes(fs.readFileSync(exported(ok.out), 'utf8'), baseline);
    assert.ok(notes.has(rel));
    // Sem --include, nota nova não sai.
    const plain = unpackNotes(fs.readFileSync(exported(me(d, ['export']).out), 'utf8'), baseline);
    assert.ok(!plain.has(rel));
    for (const leak of [
      'contato: fulano.teste@example.com',
      'CPF 123.456.789-09',
      'cartão 4111 1111 1111 1111',
      'telefone (11) 91234-5678',
      'arquivo em C:\\Users\\alguem\\cofre',
      // Montado em tempo de execução para não acionar o detector de segredos do próprio repositório.
      ['api', 'key = ', 'sk', 'test', 'abcdefghijklmnop'].join('_').replace('_key = _', '_key = '),
      '![[imagem.png]]',
    ]) {
      fs.writeFileSync(abs, `# Teste\n\n${leak}\n`);
      const r = me(d, ['export', '--include', rel]);
      assert.notEqual(r.code, 0, `deveria bloquear: ${leak}`);
    }
    // Nota editada da base com dado sensível também não sai.
    fs.writeFileSync(abs, '# Teste portátil\n\nlimpo\n');
    const cp = path.join(brainDir(d), '00 - Command Center', 'CHECKPOINT.md');
    fs.appendFileSync(cp, '\ncomprador: fulano.teste@example.com\n');
    const leaked = me(d, ['export', '--include', '00 - Command Center/CHECKPOINT.md']);
    assert.notEqual(leaked.code, 0);
    assert.match(leaked.out, /potencialmente sensível/);
  });

  test('recusa caminhos fora do cofre, nomes não portáteis e regra alterada', () => {
    const d = tmp('paths');
    assert.equal(me(d, ['install']).code, 0);
    for (const bad of [
      '../fora.md',
      '13 - Collective Memory/x.txt',
      'Sem pasta.md',
      '13 - Collective Memory/a:b.md',
    ])
      assert.notEqual(me(d, ['export', '--include', bad]).code, 0, bad);
    fs.appendFileSync(path.join(brainDir(d), '00 - Command Center', 'MASTER_RULES.md'), '\nRegra nova\n');
    const r = me(d, ['export']);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /difere da revisão/);
  });

  test('pacote corrompido, renomeado ou grande demais é recusado', () => {
    const d = tmp('corrupt');
    assert.equal(me(d, ['install']).code, 0);
    const file = exported(me(d, ['export']).out);
    const raw = fs.readFileSync(file, 'utf8');
    const other = tmp('corrupt-dst');
    const renamed = path.join(other, 'brain-0000000000.me-brain.json');
    fs.writeFileSync(renamed, raw);
    assert.match(me(tmp('x'), ['restore', '--file', renamed]).out, /não corresponde/);
    const tampered = path.join(other, path.basename(file));
    fs.writeFileSync(tampered, raw.replace('MoneyEngine', 'MoneyEnginf'));
    assert.match(me(tmp('y'), ['restore', '--file', tampered]).out, /integridade/);
    fs.writeFileSync(path.join(other, 'x.me-brain.json'), '{nao json');
    assert.notEqual(me(tmp('z'), ['restore', '--file', path.join(other, 'x.me-brain.json')]).code, 0);
    assert.notEqual(
      me(tmp('w'), ['restore', '--file', path.join(other, 'nao-existe.me-brain.json')]).code,
      0,
    );
    assert.notEqual(me(tmp('v'), ['restore']).code, 0);
    // Limites: nota > 512 KiB e mais de 1000 notas.
    const big = new Map(baseline);
    big.set('17 - Inbox/Grande.md', `# G\n${'a'.repeat(600 * 1024)}`);
    assert.throws(() => packNotes(big, baseline), ValidationError);
    const many = new Map(baseline);
    for (let i = 0; i < 1001; i++) many.set(`17 - Inbox/N${i}.md`, `# N${i}\n`);
    assert.throws(() => packNotes(many, baseline), ValidationError);
    const missing = new Map(baseline);
    missing.delete('00 - Command Center/MASTER_RULES.md');
    assert.throws(() => validateNotes(missing, baseline), ValidationError);
  });

  test('marca de instalação ausente ou adulterada preserva a pasta', () => {
    const d = tmp('marker');
    fs.mkdirSync(path.join(brainDir(d), '00 - Command Center'), { recursive: true });
    const r = me(d, ['install']);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /sem identificação/);
    const e = tmp('marker2');
    assert.equal(me(e, ['install']).code, 0);
    fs.writeFileSync(path.join(brainDir(e), '.brain', 'portable.json'), 'outro');
    assert.match(me(e, ['verify']).out, /sem identificação/);
  });

  test('junções e vínculos são recusados', (t) => {
    const outside = tmp('outside');
    const d = tmp('links');
    const linked = path.join(d, 'data-link');
    try {
      fs.symlinkSync(outside, linked, 'junction');
    } catch {
      t.skip('sistema não permite criar junção');
      return;
    }
    const r = me(linked, ['install']);
    assert.notEqual(r.code, 0, r.out);
    assert.equal(fs.readdirSync(outside).length, 0);
    // Pasta do cofre substituída por junção para material externo.
    const e = tmp('links2');
    fs.symlinkSync(makeVault(), brainDir(e), 'junction');
    assert.notEqual(me(e, ['verify']).code, 0);
    // Nota com vínculo físico (hard link) para fora do cofre.
    const f = tmp('links3');
    assert.equal(me(f, ['install']).code, 0);
    const target = path.join(brainDir(f), '17 - Inbox', 'Triagem.md');
    const ext = path.join(outside, 'copia.md');
    fs.linkSync(target, ext);
    assert.notEqual(me(f, ['verify']).code, 0);
  });

  test('cofre externo configurado tem precedência e não é alterado', () => {
    const ext = makeVault();
    const snapshot = JSON.stringify(fs.readdirSync(ext, { recursive: true }));
    const d = tmp('external');
    const env = { MONEYENGINE_BRAIN_PATH: ext };
    const v = me(d, ['install'], env);
    assert.equal(v.code, 0, v.out);
    assert.match(v.out, /Cofre externo configurado/);
    assert.notEqual(me(d, ['export'], env).code, 0);
    assert.ok(!fs.existsSync(brainDir(d)));
    assert.equal(JSON.stringify(fs.readdirSync(ext, { recursive: true })), snapshot);
  });

  test('executor não transfere memória', () => {
    const d = tmp('executor');
    const r = me(d, ['install'], { MONEYENGINE_EXECUTOR: 'claude-code' });
    assert.notEqual(r.code, 0);
    assert.ok(!fs.existsSync(brainDir(d)));
  });

  test('interrupção e concorrência: uma instalação vence, sem resto temporário', async () => {
    const d = tmp('race');
    // Resto de uma instalação interrompida não impede nova instalação.
    fs.mkdirSync(path.join(d, '.brain-install-interrompida'));
    const results = await Promise.allSettled([
      installNotes(d, baseline, baseline),
      installNotes(d, baseline, baseline),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    const rejected = results.find((r) => r.status === 'rejected');
    assert.ok(rejected && (rejected as PromiseRejectedResult).reason instanceof ConflictError);
    const leftovers = fs.readdirSync(d).filter((n) => n.startsWith('.brain-install-'));
    assert.deepEqual(leftovers, ['.brain-install-interrompida']);
    assert.equal(me(d, ['verify']).code, 0);
  });
});

describe('brain merge-base (cofre externo)', () => {
  test('simula por padrão, copia só o que falta, nunca sobrescreve e recusa executor', () => {
    const data = tmp('merge-data');
    const ext = tmp('merge-ext');
    const write = (rel: string, text: string) => {
      fs.mkdirSync(path.dirname(path.join(ext, rel)), { recursive: true });
      fs.writeFileSync(path.join(ext, rel), text);
    };
    write('00 - Command Center/CHECKPOINT.md', 'nota original do cofre\n');
    write('17 - Inbox/triagem.md', 'mesma nota com outra caixa\n');
    const env = { MONEYENGINE_BRAIN_PATH: ext };
    const base = fs
      .readdirSync(path.join(root, 'resources', 'brain'), { recursive: true })
      .filter((f) => String(f).endsWith('.md')).length;

    const dry = me(data, ['merge-base'], env);
    assert.equal(dry.code, 0, dry.out);
    assert.match(dry.out, /copiaria: 04 - Product Factory\/Produtos Planejados\/Calda\.md/);
    assert.doesNotMatch(dry.out, /17 - Inbox\/Triagem|Command Center\/CHECKPOINT/i);
    assert.equal(fs.existsSync(path.join(ext, '04 - Product Factory')), false, 'simulação não grava');

    const blocked = me(data, ['merge-base', '--apply'], { ...env, MONEYENGINE_EXECUTOR: 'teste' });
    assert.notEqual(blocked.code, 0);

    const run = me(data, ['merge-base', '--apply'], env);
    assert.equal(run.code, 0, run.out);
    assert.match(run.out, new RegExp(`^${base - 2} nota\\(s\\) da base copiadas`, 'm'));
    assert.equal(
      fs.readFileSync(path.join(ext, '00 - Command Center/CHECKPOINT.md'), 'utf8'),
      'nota original do cofre\n',
    );
    assert.equal(
      fs.readFileSync(path.join(ext, '17 - Inbox/triagem.md'), 'utf8'),
      'mesma nota com outra caixa\n',
    );
    assert.ok(fs.existsSync(path.join(ext, '04 - Product Factory/Produtos Planejados/Calda.md')));

    assert.match(me(data, ['merge-base', '--apply'], env).out, /^0 nota\(s\)/m, 'repetir não duplica');
  });

  test('sem cofre externo configurado, merge-base recusa', () => {
    const r = me(tmp('merge-none'), ['merge-base']);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /cofre externo/);
  });
});
