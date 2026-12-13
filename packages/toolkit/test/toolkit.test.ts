import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { insideRoot } from '../../cli/src/tools.ts';
import { AgentRegistry } from '../../core/src/index.ts';
import { findRootDir, ValidationError } from '../../shared/src/index.ts';
import {
  AD_FORMATS,
  assertHttpUrl,
  buildSrt,
  capabilityMatrix,
  complaintSummary,
  detectBlock,
  fillTemplate,
  formatById,
  loadCatalog,
  RESEARCH_SOURCES,
  slideshowArgs,
  type ToolEntry,
  toolsForAgent,
  validateCatalog,
} from '../src/index.ts';

const root = findRootDir();
const agentIds = AgentRegistry.load(root)
  .list()
  .map((a) => a.id);

describe('Navegação segura', () => {
  test('aceita só http/https', () => {
    assert.equal(assertHttpUrl('https://example.com/a').hostname, 'example.com');
    assert.throws(() => assertHttpUrl('file:///C:/x'), ValidationError);
    assert.throws(() => assertHttpUrl('javascript:alert(1)'), ValidationError);
    assert.throws(() => assertHttpUrl('não é url'), ValidationError);
    for (const bad of [
      'http://localhost:3000',
      'http://127.0.0.1',
      'http://10.0.0.5',
      'http://192.168.1.1',
      'http://172.20.0.1',
      'http://169.254.169.254/latest',
      'http://[::1]/',
      'http://router.local',
    ])
      assert.throws(() => assertHttpUrl(bad), /rede interna/, bad);
    assert.equal(assertHttpUrl('http://172.32.0.1').hostname, '172.32.0.1');
  });
  test('junção/link dentro da raiz apontando para fora é recusado', () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'me-root-'));
    const fora = fs.mkdtempSync(path.join(os.tmpdir(), 'me-fora-'));
    fs.symlinkSync(fora, path.join(base, 'atalho'), 'junction');
    assert.throws(() => insideRoot(base, 'atalho/x.png'), /link/);
    assert.equal(insideRoot(base, 'novo/x.png'), path.join(base, 'novo', 'x.png'));
  });
  test('reconhece páginas de captcha/bloqueio para parar, nunca burlar', () => {
    assert.ok(detectBlock('Just a moment... Checking your browser'));
    assert.ok(detectBlock('Please verify you are a human'));
    assert.ok(detectBlock('Our systems have detected unusual traffic'));
    assert.equal(detectBlock('Planilha financeira com 4,8 estrelas'), null);
  });
  test('caminhos de saída ficam dentro do repositório', () => {
    assert.equal(insideRoot(root, 'data/x.png'), path.join(root, 'data', 'x.png'));
    assert.throws(() => insideRoot(root, '../fora.png'), ValidationError);
    assert.throws(() => insideRoot(root, path.parse(root).root), ValidationError);
    assert.throws(() => insideRoot(root, '  '), ValidationError);
  });
});

describe('Estúdio de criativos', () => {
  test('formatos com tamanho, proporção e zona segura', () => {
    assert.ok(AD_FORMATS.length >= 10);
    const ids = new Set(AD_FORMATS.map((f) => f.id));
    assert.equal(ids.size, AD_FORMATS.length, 'ids únicos');
    for (const f of AD_FORMATS) assert.ok(f.width > 0 && f.height > 0 && f.safeZone.length > 10, f.id);
    assert.deepEqual(
      [formatById('meta-stories-reels').width, formatById('meta-stories-reels').height],
      [1080, 1920],
    );
    assert.throws(() => formatById('nao-existe'), ValidationError);
  });
  test('template escapa HTML, injeta medidas e recusa variável faltando', () => {
    const f = formatById('meta-feed-square');
    const html = fillTemplate(
      '<h1>{{headline}}</h1><i>{{{raw}}}</i><b>{{width}}x{{height}} {{format}}</b>',
      {
        headline: '<script>x</script> & "aspas"',
        raw: '<em>ok</em>',
      },
      f,
    );
    assert.match(html, /&lt;script&gt;x&lt;\/script&gt; &amp; &quot;aspas&quot;/);
    assert.match(html, /<i><em>ok<\/em><\/i>/);
    assert.match(html, /1080x1080 meta-feed-square/);
    assert.throws(() => fillTemplate('{{a}} {{b}}', { a: '1' }), /b/);
  });
  test('template real do repositório preenche sem sobras', () => {
    const tpl = fs.readFileSync(
      path.join(root, 'assets', 'creative-templates', 'oferta-simples.html'),
      'utf8',
    );
    const html = fillTemplate(
      tpl,
      { headline: 'H', sub: 'S', cta: 'C', tag: 'T', accent: '#f2b632' },
      formatById('meta-stories-reels'),
    );
    assert.doesNotMatch(html, /\{\{/);
    assert.match(html, /width: 1080px; height: 1920px/);
  });
  test('vídeo: argumentos do FFmpeg com fade, concat e áudio opcional', () => {
    const args = slideshowArgs({
      images: ['a.png', 'b.png'],
      secondsEach: 4,
      width: 1080,
      height: 1920,
      out: 'o.mp4',
    });
    const graph = args[args.indexOf('-filter_complex') + 1] ?? '';
    assert.match(graph, /concat=n=2:v=1:a=0/);
    assert.match(graph, /fade=t=out:st=3\.6/);
    assert.ok(!args.includes('-shortest'));
    const withAudio = slideshowArgs({
      images: ['a.png'],
      secondsEach: 3,
      width: 1,
      height: 1,
      out: 'o.mp4',
      audio: 'v.wav',
    });
    assert.ok(withAudio.includes('-shortest') && withAudio.includes('1:a'));
    assert.throws(
      () => slideshowArgs({ images: [], secondsEach: 3, width: 1, height: 1, out: 'o' }),
      ValidationError,
    );
    assert.throws(
      () => slideshowArgs({ images: ['a'], secondsEach: 60, width: 1, height: 1, out: 'o' }),
      ValidationError,
    );
  });
  test('legendas SRT divididas por igual, sem BOM nem linhas vazias', () => {
    const srt = buildSrt(['\uFEFFPrimeira', '', 'Segunda  '], 10);
    assert.equal(
      srt,
      '1\n00:00:00,000 --> 00:00:05,000\nPrimeira\n\n2\n00:00:05,000 --> 00:00:10,000\nSegunda\n',
    );
    assert.throws(() => buildSrt([''], 5), ValidationError);
    assert.throws(() => buildSrt(['a'], 0), ValidationError);
  });
});

describe('Fontes de pesquisa', () => {
  test('cada fonte tem acesso legítimo declarado', () => {
    assert.ok(RESEARCH_SOURCES.length >= 15);
    for (const s of RESEARCH_SOURCES) {
      assert.ok(['api_publica', 'pagina_publica', 'assistida', 'api_com_conta'].includes(s.access), s.id);
      assert.ok(s.howTo.length > 10 && /^https:\/\//.test(s.url), s.id);
    }
  });
  test('resumo de reclamações', () => {
    const r = (rating: number) => ({ rating, title: 't', text: 'x'.repeat(500), version: '1', updated: '' });
    const s = complaintSummary([r(1), r(2), r(5), r(4)]);
    assert.equal(s.total, 4);
    assert.equal(s.negativeShareBps, 5000);
    assert.equal(s.negative.length, 2);
    assert.equal(s.negative[0]?.text.length, 400);
    assert.equal(complaintSummary([]).negativeShareBps, null, 'sem dados não vira 0%');
  });
});

describe('Catálogo de ferramentas e matriz', () => {
  const catalog = loadCatalog(root, agentIds);
  const base = catalog.tools.find((t) => t.status === 'gratuita_funcional') as ToolEntry;

  test('configs/tools.json é válido e cobre os 12 agentes', () => {
    assert.ok(catalog.tools.length >= 40);
    for (const id of agentIds) assert.ok(toolsForAgent(catalog, id).length >= 3, `${id} tem ferramentas`);
  });
  test('nada é funcional sem teste aprovado com data e evidência', () => {
    const broken = (patch: Partial<ToolEntry>) => ({ tools: [{ ...base, ...patch }] });
    assert.throws(
      () => validateCatalog(broken({ test: { result: 'nao_testado', on: null, evidence: '' } }), agentIds),
      /funcional sem teste/,
    );
    assert.throws(
      () => validateCatalog(broken({ test: { result: 'passou', on: null, evidence: 'x' } }), agentIds),
      /sem data/,
    );
    assert.throws(() => validateCatalog(broken({ agents: ['agente-fantasma'] }), agentIds), /desconhecido/);
    assert.throws(() => validateCatalog({ tools: [base, base] }, agentIds), /duplicado/);
  });
  test('rejeitadas não aparecem para os agentes', () => {
    for (const id of agentIds) assert.ok(toolsForAgent(catalog, id).every((t) => t.status !== 'rejeitada'));
    assert.ok(catalog.tools.some((t) => t.id === 'mcp-obsidian' && t.status === 'rejeitada'));
  });
  test('MCPs do catálogo batem com .mcp.json e com os agentes', () => {
    const mcp = JSON.parse(fs.readFileSync(path.join(root, '.mcp.json'), 'utf8')).mcpServers as Record<
      string,
      { args?: string[] }
    >;
    assert.ok(
      mcp.playwright?.args?.some((a) => /^@playwright\/mcp@\d+\.\d+\.\d+$/.test(a)),
      'versão fixa',
    );
    assert.ok(mcp.playwright?.args?.includes('--isolated'), 'perfil isolado');
    const registry = AgentRegistry.load(root);
    for (const server of Object.keys(mcp)) {
      const entry = catalog.tools.find((t) => t.id === `mcp-${server}`);
      assert.ok(entry, `mcp-${server} no catálogo`);
      const using = registry
        .list()
        .filter((a) => a.runtime.mcpServers.includes(server))
        .map((a) => a.id)
        .sort();
      assert.deepEqual([...(entry?.agents ?? [])].sort(), using, `agentes de ${server}`);
    }
  });
  test('matriz tem uma linha por agente', () => {
    const m = capabilityMatrix(catalog, agentIds);
    for (const id of agentIds) assert.match(m, new RegExp(`^\\| ${id} \\|`, 'm'));
  });
  test('matriz mostra os tipos de tarefa de cada agente quando informados', () => {
    const registry = AgentRegistry.load(root);
    const types = Object.fromEntries(registry.list().map((a) => [a.id, a.permissions.taskTypes]));
    const m = capabilityMatrix(catalog, agentIds, types);
    assert.match(m, /^\| Agente \| Tipos de tarefa \|/m);
    for (const a of registry.list())
      for (const tt of a.permissions.taskTypes)
        assert.ok(m.includes(`\`${tt}\``), `${a.id}: tipo ${tt} na matriz`);
    assert.doesNotMatch(capabilityMatrix(catalog, agentIds), /Tipos de tarefa/, 'sem tipos, formato antigo');
  });
});
