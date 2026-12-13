import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { promisify } from 'node:util';
import {
  ConflictError,
  NotFoundError,
  PermissionDeniedError,
  SecretDetectedError,
  todayLocal,
  ValidationError,
} from '../../shared/src/index.ts';
import { parseNote, setFrontmatterKeys, Vault } from '../src/index.ts';
import { makeVault } from './fixture.ts';

const run = promisify(execFile);

describe('frontmatter', () => {
  test('lê e altera chaves preservando o resto', () => {
    const text = '---\ntipo: oferta\nstatus: minerada\nsinais:\n  - a\n  - b\n---\n# T\ncorpo\n';
    const p = parseNote(text);
    assert.deepEqual(p.frontmatter, { tipo: 'oferta', status: 'minerada', sinais: ['a', 'b'] });
    const out = setFrontmatterKeys(text, {
      status: 'validada',
      sinais: ['c'],
      nova: 'Texto: com dois pontos',
    });
    const q = parseNote(out);
    assert.equal(q.frontmatter?.status, 'validada');
    assert.deepEqual(q.frontmatter?.sinais, ['c']);
    assert.equal(q.frontmatter?.nova, 'Texto: com dois pontos');
    assert.ok(out.endsWith('# T\ncorpo\n'));
  });
});

describe('Vault: leitura e busca', () => {
  test('recusa cofre inexistente e caminhos fora do cofre', () => {
    assert.throws(() => new Vault({ root: path.join(makeVault(), 'nao-existe') }), NotFoundError);
    const v = new Vault({ root: makeVault() });
    assert.throws(() => v.resolve('../fora.md'), PermissionDeniedError);
    assert.throws(() => v.resolve('C:/Windows/system.ini'), PermissionDeniedError);
  });
  test('busca com filtro de tipo e recall ignora conhecimento desatualizado', () => {
    const v = new Vault({ root: makeVault() });
    const hits = v.search('hooks', { type: 'aprendizado' });
    assert.equal(hits.length, 2);
    const r = v.recall('hooks anuncios');
    assert.equal(r.learnings.length, 1);
    assert.match(r.learnings[0]?.path ?? '', /Hooks curtos/);
    assert.equal(v.recall('upsell').winningStrategies.length, 1);
    assert.equal(v.search('inexistentexyz').length, 0);
  });
  test('context devolve estado atual e fase', () => {
    const c = new Vault({ root: makeVault() }).context();
    assert.deepEqual(c.checkpointState, ['- Etapa: teste']);
    assert.ok(c.phase.some((l) => l.includes('02')));
  });
});

describe('Vault: escrita segura', () => {
  test('cria nota pelo template na pasta certa, sem sobrescrever', async () => {
    const v = new Vault({ root: makeVault() }).as({
      id: 'offer-hunter',
      name: 'Offer Hunter',
      writeScopes: ['03 - Offer Hunter'],
    });
    const n = await v.createNote('oferta', 'Planner para autônomos', { fields: { nicho: 'financas' } });
    assert.equal(n.path, '03 - Offer Hunter/Ofertas Mineradas/Planner para autônomos.md');
    assert.equal(n.frontmatter?.status, 'minerada');
    assert.equal(n.frontmatter?.agente, '[[Offer Hunter]]');
    assert.equal(n.frontmatter?.criado, todayLocal());
    assert.ok(!n.raw.includes('{{'));
    await assert.rejects(v.createNote('oferta', 'Planner para autônomos'), ConflictError);
  });
  test('notas de evento recebem data no nome', async () => {
    const v = new Vault({ root: makeVault() });
    const n = await v.createNote('decisao', 'Usar Hotmart', { date: '2026-02-03' });
    assert.equal(n.path, '13 - Collective Memory/Decisoes/2026-02-03 - Usar Hotmart.md');
  });
  test('permissões por agente e áreas protegidas', async () => {
    const root = makeVault();
    const hunter = new Vault({ root }).as({ id: 'offer-hunter', writeScopes: ['03 - Offer Hunter'] });
    await assert.rejects(
      hunter.createNote('oferta', 'X', { folder: '10 - Financial Intelligence' }),
      PermissionDeniedError,
    );
    // área comum (memória coletiva) é permitida
    await hunter.createNote('aprendizado', 'Aprendizado do hunter');
    await assert.rejects(
      new Vault({ root }).updateNote('00 - Command Center/MASTER_RULES.md', {
        appendToSection: { heading: 'X', text: 'y' },
      }),
      PermissionDeniedError,
    );
    await assert.rejects(
      new Vault({ root }).createNote('oferta', 'Y', { folder: '.obsidian' }),
      PermissionDeniedError,
    );
  });
  test('recusa segredos e status inválidos', async () => {
    const v = new Vault({ root: makeVault() });
    await assert.rejects(
      v.createNote('aprendizado', 'Vazou', { body: `chave ghp_${'Zz9'.repeat(12)}` }),
      SecretDetectedError,
    );
    await assert.rejects(v.createNote('oferta', 'Z', { fields: { status: 'lucrativa' } }), ValidationError);
    await assert.rejects(v.createNote('oferta', 'Z2', { fields: { evidencia: 'certeza' } }), ValidationError);
  });
  test('atualização otimista detecta conflito', async () => {
    const v = new Vault({ root: makeVault() });
    const n = await v.createNote('erro', 'Webhook duplicado', { date: '2026-02-04' });
    const updated = await v.updateNote(n.path, { set: { status: 'resolvido' }, expectedHash: n.hash });
    assert.equal(updated.frontmatter?.status, 'resolvido');
    assert.equal(updated.frontmatter?.atualizado, todayLocal());
    await assert.rejects(
      v.updateNote(n.path, { set: { status: 'aberto' }, expectedHash: n.hash }),
      ConflictError,
    );
  });
  test('checkpoint: nova linha no topo do histórico e estado atual trocado', async () => {
    const v = new Vault({ root: makeVault() });
    const r = await v.recordCheckpoint({
      tool: 'teste',
      agent: 'orchestrator',
      summary: 'Etapa | 02',
      state: ['Etapa: 02 em andamento'],
    });
    const lines = r.body.split('\n');
    const header = lines.findIndex((l) => l.startsWith('|---'));
    assert.match(lines[header + 1] ?? '', /Etapa \/ 02/);
    assert.match(lines[header + 2] ?? '', /antigo/);
    assert.deepEqual(v.context().checkpointState, ['- Etapa: 02 em andamento']);
  });
  test('vários processos escrevendo na mesma nota não perdem atualizações', async () => {
    const root = makeVault();
    const v = new Vault({ root });
    const n = await v.createNote('aprendizado', 'Concorrencia', { date: '2026-02-05' });
    const worker = path.join(import.meta.dirname, 'append-worker.ts');
    const N = 6;
    await Promise.all(
      Array.from({ length: N }, (_, i) => run(process.execPath, [worker, root, n.path, `linha-${i}`])),
    );
    const final = v.read(n.path).raw;
    for (let i = 0; i < N; i++) assert.ok(final.includes(`- linha-${i}`), `linha-${i} presente`);
    assert.equal(fs.readdirSync(path.join(root, '.brain', 'locks')).length, 0, 'nenhum lock pendurado');
    const dir = path.dirname(path.join(root, n.path));
    assert.ok(!fs.readdirSync(dir).some((f) => f.endsWith('.tmp')), 'nenhum temporário');
  });
});

describe('Vault: notas geradas (bibliotecas da Etapa 04)', () => {
  test('cria, mantém sem mudança, atualiza e nunca sobrescreve nota humana', async () => {
    const root = makeVault();
    const v = new Vault({ root });
    const rel = '12 - AI Library/Biblioteca Teste';
    const opts = { title: 'Biblioteca Teste', source: 'configs/tools.json', body: '| a | b |' };
    assert.equal((await v.writeGeneratedNote(rel, opts)).action, 'criada');
    const note = parseNote(fs.readFileSync(path.join(root, `${rel}.md`), 'utf8'));
    assert.equal(note.frontmatter?.gerado, true);
    assert.equal((await v.writeGeneratedNote(rel, opts)).action, 'sem_mudanca');
    assert.equal((await v.writeGeneratedNote(rel, { ...opts, body: 'novo' })).action, 'atualizada');
    fs.writeFileSync(path.join(root, '12 - AI Library', 'Humana.md'), '---\ntipo: nota\n---\n# Humana\n');
    await assert.rejects(v.writeGeneratedNote('12 - AI Library/Humana', opts), ConflictError);
    await assert.rejects(
      v.writeGeneratedNote(rel, { ...opts, body: `api_key = "${'k'.repeat(24)}"` }),
      SecretDetectedError,
    );
  });
});
