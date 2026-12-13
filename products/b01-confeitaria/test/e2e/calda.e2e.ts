/**
 * E2E do app Calda no navegador real (Edge sem janela, via playwright-core) e gerador das demos.
 * Uso: npm run e2e:calda   (não roda no `npm test`: precisa do Edge e leva ~1 min)
 *
 * O que faz, com dados FICTÍCIOS rotulados ("dados fictícios" no nome do negócio):
 * build → servidor local → onboarding → insumos → receita (confere que a conta fecha) → preços →
 * backup cifrado → apaga a receita → restaura → licença de TESTE → servidor desligado (offline) →
 * licença cancelada chega ao app → tela de desktop. Grava capturas e vídeo em demo/ e o resultado
 * em demo/e2e-resultado.json. Sai com código 1 se algum passo falhar.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { buyerRefFromEmail } from '../../../../packages/commerce/src/hotmart.ts';
import { signLicense } from '../../../../packages/factory/src/license.ts';
import { serveStatic } from '../../../../packages/factory/src/serve-static.ts';
import { launchBrowser } from '../../../../packages/toolkit/src/browser.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..');
const PRODUCT = 'b01-confeitaria';
const DIR = path.join(ROOT, 'products', PRODUCT);
const DIST = path.join(DIR, 'dist');
const DEMO = path.join(DIR, 'demo');
const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;

type Step = { passo: string; ok: boolean; detalhe?: string };
const steps: Step[] = [];
let failShot: ((name: string) => Promise<unknown>) | null = null;
async function step(name: string, fn: () => Promise<string | undefined>): Promise<boolean> {
  try {
    const detalhe = (await fn()) ?? undefined;
    steps.push({ passo: name, ok: true, ...(detalhe ? { detalhe } : {}) });
    console.log(`ok   ${name}${detalhe ? ` (${detalhe})` : ''}`);
    return true;
  } catch (e) {
    steps.push({ passo: name, ok: false, detalhe: (e as Error).message.split('\n')[0] });
    await failShot?.(`falha-${steps.length}.png`).catch(() => {});
    console.log(`FALHA ${name}: ${(e as Error).message.split('\n').slice(0, 4).join(' / ')}`);
    return false;
  }
}
function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}
const cents = (t: string) => Math.round(Number(t.replace(/[^\d,]/g, '').replace(',', '.')) * 100);

async function main() {
  fs.mkdirSync(DEMO, { recursive: true });
  const b = spawnSync(
    process.execPath,
    [
      path.join(ROOT, 'packages/cli/src/main.ts'),
      'products',
      'build',
      PRODUCT,
      '--version',
      `e2e-${Date.now().toString(36)}`,
    ],
    {
      encoding: 'utf8',
    },
  );
  check(b.status === 0, `build falhou: ${b.stdout}${b.stderr}`);
  fs.writeFileSync(path.join(DIST, 'revoked.json'), '[]\n');
  // axe-core servido pelo próprio servidor (a CSP do app bloqueia script injetado); apagado no fim.
  fs.copyFileSync(path.join(ROOT, 'node_modules/axe-core/axe.min.js'), path.join(DIST, '__axe.js'));
  let server: http.Server = await serveStatic(DIST, PORT);

  const browser = await launchBrowser();
  const videoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calda-video-'));
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 780 },
    deviceScaleFactor: 2,
    locale: 'pt-BR',
    colorScheme: 'light',
    acceptDownloads: true,
    recordVideo: { dir: videoDir, size: { width: 360, height: 780 } },
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = (name: string) => page.screenshot({ path: path.join(DEMO, name) });
  failShot = (name) => page.screenshot({ path: path.join(os.tmpdir(), `calda-${name}`) });
  // Intl separa "R$" do valor com espaço não separável (U+00A0).
  const mainText = async () => (await page.locator('main').innerText()).replace(/\u00a0/g, ' ');
  const label = (l: string) => page.getByLabel(l, { exact: true });
  const btn = (n: string) => page.getByRole('button', { name: n, exact: true });
  const dialog = page.locator('dialog[open]');

  await step('abre o app e mostra o onboarding', async () => {
    await page.goto(BASE);
    await label('Nome do negócio').waitFor();
    await shot('01-onboarding.png');
  });

  await step('onboarding em 3 passos', async () => {
    await label('Nome do negócio').fill('Doceria Exemplo (dados fictícios)');
    await btn('Continuar').click();
    await label('Quanto você quer ganhar por hora de trabalho').fill('25');
    await label('Custos fixos do mês (aluguel, gás, internet...)').fill('600,00');
    await btn('Continuar').click();
    await btn('Cadastrar o primeiro insumo').click();
    await page.waitForURL(/#\/insumos/);
  });

  const insumos: [string, string, string, string][] = [
    ['Leite condensado', 'g', '395', '7,49'],
    ['Chocolate em pó', 'g', '200', '8,90'],
    ['Granulado', 'g', '500', '12,90'],
  ];
  await step('cadastra 3 insumos e mostra o custo por unidade', async () => {
    for (const [nome, un, qtd, preco] of insumos) {
      await page.getByRole('button', { name: 'Cadastrar insumo' }).first().click();
      await dialog.getByLabel('Nome', { exact: true }).fill(nome);
      await dialog.getByLabel('Unidade da embalagem').selectOption(un);
      await dialog.getByLabel('Quantidade da embalagem').fill(qtd);
      await dialog.getByLabel('Preço da embalagem').fill(preco);
      await dialog.getByRole('button', { name: 'Salvar insumo' }).click();
      await dialog.waitFor({ state: 'detached' });
    }
    const text = await mainText();
    check(
      text.includes('R$ 18,96 por kg'),
      `leite condensado deveria custar R$ 18,96 por kg: ${text.slice(0, 300)}`,
    );
    await shot('02-insumos.png');
    return 'R$ 7,49 / 395 g = R$ 18,96 por kg';
  });

  let perPortion = 0;
  await step('monta a ficha técnica e a conta por unidade fecha', async () => {
    await page.goto(`${BASE}#/receitas/nova`);
    await label('Nome da receita').fill('Brigadeiro');
    await label('Rendimento').fill('30');
    await label('Unidade do rendimento').selectOption('unidade');
    const pick = async (i: number, nome: string, qtd: string) => {
      if (i > 0) {
        await btn('Adicionar ingrediente').click();
        const n = await page.locator('fieldset.line').count();
        check(n === i + 1, `depois de "Adicionar ingrediente" há ${n} linhas, esperado ${i + 1}`);
      }
      await page.getByLabel('Insumo', { exact: true }).nth(i).selectOption({ label: nome });
      await page.getByLabel('Quantidade', { exact: true }).nth(i).fill(qtd);
    };
    await pick(0, 'Leite condensado', '395');
    await pick(1, 'Chocolate em pó', '50');
    await pick(2, 'Granulado', '60');
    await label('Tempo de preparo').fill('60');
    await label('Embalagem por unidade vendida').fill('0,15');
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    const total = cents(await page.locator('.editor__result .price-tag__value').innerText());
    const parts = await page.locator('.editor__result .breakdown dd').allInnerTexts();
    const sum = parts.reduce((a, t) => a + cents(t), 0);
    check(total > 0 && total === sum, `total ${total} diferente da soma das partes ${sum}`);
    perPortion = total;
    await btn('Salvar receita').first().click();
    await page.waitForURL(/#\/receitas\/[a-z0-9]+$/);
    await shot('03-ficha-tecnica.png');
    return `custo por unidade ${(total / 100).toFixed(2)} = soma das 4 partes`;
  });

  await step('preço por canal com a conta visível', async () => {
    await page.goto(`${BASE}#/precos`);
    const first = await page.locator('.price-tag__value').first().innerText();
    const text = await mainText();
    const price = cents(first);
    // Balcão sem taxa, 20% de margem padrão: custo / 0,8 arredondado para cima.
    check(price === Math.ceil(perPortion / 0.8), `balcão ${price} != ${Math.ceil(perPortion / 0.8)}`);
    check(/R\$ [\d,]+ ÷ \(1 − [^)]+\) = R\$ [\d,]+/.test(text), 'a conta do canal deveria aparecer');
    await shot('04-precos.png');
    return `balcão ${first}`;
  });

  const pw = 'senha-de-teste-e2e-123';
  let backupFile = '';
  await step('salva backup cifrado', async () => {
    await page.goto(`${BASE}#/ajustes/backup`);
    await btn('Salvar backup agora').click();
    await dialog.getByLabel('Senha do backup').fill(pw);
    await dialog.getByLabel('Repita a senha').fill(pw);
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Salvar backup' }).click(),
    ]);
    backupFile = path.join(videoDir, dl.suggestedFilename());
    await dl.saveAs(backupFile);
    const raw = fs.readFileSync(backupFile, 'utf8');
    check(
      !raw.includes('Brigadeiro') && !raw.includes('Leite condensado'),
      'backup não pode ter texto legível',
    );
    return `${dl.suggestedFilename()}, ${raw.length} bytes, sem texto legível`;
  });

  await step('apaga a receita e restaura do backup', async () => {
    await page.goto(`${BASE}#/receitas`);
    await page.getByRole('button', { name: /^Brigadeiro/ }).click();
    await btn('Excluir receita').click();
    await dialog
      .getByRole('button')
      .filter({ hasText: /Excluir|Apagar/ })
      .first()
      .click();
    await page.goto(`${BASE}#/receitas`);
    check(!(await mainText()).includes('Brigadeiro'), 'receita deveria ter sumido');
    await page.goto(`${BASE}#/ajustes/backup`);
    await btn('Restaurar de um arquivo').click();
    await dialog.locator('input[type=file]').setInputFiles(backupFile);
    await dialog.getByLabel('Senha do backup').fill('senha-errada');
    await dialog.getByRole('button', { name: 'Abrir backup' }).click();
    await dialog.locator('.form-error:not([hidden])').getByText('A senha não abriu o arquivo').waitFor();
    await dialog.getByLabel('Senha do backup').fill(pw);
    await dialog.getByRole('button', { name: 'Abrir backup' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Restaurar backup' }).click();
    await page.getByText('Backup restaurado.').waitFor();
    await page.goto(`${BASE}#/receitas`);
    check((await mainText()).includes('Brigadeiro'), 'receita deveria voltar');
    return 'senha errada recusada; receita de volta';
  });

  const keyFile = path.join(ROOT, 'data', 'keys', `${PRODUCT}-teste.json`);
  const lic = `e2e${Date.now().toString(36)}`;
  if (fs.existsSync(keyFile)) {
    await step('ativa licença de TESTE', async () => {
      const k = JSON.parse(fs.readFileSync(keyFile, 'utf8')) as { privateKey: string };
      const token = await signLicense(
        {
          v: 1,
          lic,
          product: PRODUCT,
          plan: 'vitalicia',
          buyerRef: buyerRefFromEmail('cliente-e2e@teste.local'),
          iat: Math.floor(Date.now() / 1000),
          exp: null,
        },
        k.privateKey,
      );
      await page.goto(`${BASE}#/ajustes/licenca`);
      // Troca um caractere da assinatura por outro SEMPRE diferente (trocar por um fixo falhava
      // quando o original já era aquele caractere).
      const at = token.length - 10;
      const forged = `${token.slice(0, at)}${token[at] === 'A' ? 'B' : 'A'}${token.slice(at + 1)}`;
      await label('Código de licença').fill(forged);
      await btn('Ativar').click();
      await page.locator('.form-error:not([hidden]), .field__error:not([hidden])').first().waitFor();
      check(!(await mainText()).includes('Licença ativa'), 'código adulterado não pode ativar');
      await label('Código de licença').fill(token);
      await btn('Ativar').click();
      await page.getByText('Licença ativa neste aparelho.').waitFor();
      await shot('05-licenca.png');
      return 'adulterado recusado; válido ativo';
    });
  } else
    steps.push({
      passo: 'ativa licença de TESTE',
      ok: true,
      detalhe: 'PULADO: sem data/keys (rode me products license keygen)',
    });

  await step('funciona sem internet (servidor desligado)', async () => {
    await new Promise<void>((ok) => server.close(() => ok()));
    await page.reload();
    await page.goto(`${BASE}#/receitas`);
    check((await mainText()).includes('Brigadeiro'), 'app offline deveria abrir com os dados');
    return 'abriu do cache com os dados';
  });

  if (fs.existsSync(keyFile)) {
    await step('licença cancelada (reembolso) chega ao app instalado', async () => {
      fs.writeFileSync(path.join(DIST, 'revoked.json'), `${JSON.stringify([lic])}\n`);
      server = await serveStatic(DIST, PORT);
      await page.reload();
      await page.waitForTimeout(1500);
      await page.goto(`${BASE}#/ajustes/licenca`);
      await page.getByText('Este código foi cancelado').waitFor();
      check((await mainText()).includes('modo demonstração'), 'deveria voltar ao modo demonstração');
      return 'volta ao modo demonstração, dados preservados';
    });
  } else server = await serveStatic(DIST, PORT);

  await step(
    'acessibilidade WCAG 2.2 AA (axe-core) nas 11 telas (claro e escuro) e nos 2 documentos',
    async () => {
      const screens = [
        '#/receitas',
        `#/receitas/nova`,
        '#/insumos',
        '#/precos',
        '#/custos',
        '#/ajustes',
        '#/ajustes/negocio',
        '#/ajustes/backup',
        '#/ajustes/instalar',
        '#/ajustes/licenca',
        '#/ajustes/sobre',
      ];
      const problems: string[] = [];
      let checked = 0;
      const audit = async (where: string) => {
        await page.addScriptTag({ url: './__axe.js' }).catch(() => {});
        const r = (await page.evaluate(async () => {
          const axe = (globalThis as unknown as { axe: { run: (o: unknown) => Promise<unknown> } }).axe;
          return axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] });
        })) as { violations: { id: string; nodes: unknown[] }[] };
        checked++;
        for (const v of r.violations) problems.push(`${where}: ${v.id} (${v.nodes.length})`);
      };
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const hash of screens) {
          await page.goto(`${BASE}${hash}`);
          await page.locator('main h1').first().waitFor();
          await audit(`${scheme} ${hash}`);
        }
      }
      for (const doc of ['termos.html', 'privacidade.html']) {
        await page.goto(`${BASE}${doc}`);
        await audit(doc);
      }
      await page.emulateMedia({ colorScheme: 'light' });
      check(problems.length === 0, problems.join('; '));
      return `${checked} verificações, 0 violações`;
    },
  );

  await step('endereço malformado volta para a tela inicial', async () => {
    for (const bad of ['#/constructor', '#/toString', '#/%E0%A4%A']) {
      await page.goto(`${BASE}${bad}`);
      await page.getByRole('heading', { name: 'Receitas', exact: true }).waitFor();
    }
  });

  await step('sem erros de JavaScript na página', async () => {
    check(errors.length === 0, errors.join(' | '));
  });

  const video = page.video();
  await ctx.close();
  if (video) fs.copyFileSync(await video.path(), path.join(DEMO, 'calda-demo.webm'));

  await step('tela de desktop e onboarding no axe', async () => {
    const d = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      locale: 'pt-BR',
      colorScheme: 'light',
    });
    const p = await d.newPage();
    await p.goto(BASE);
    await p.getByLabel('Nome do negócio', { exact: true }).waitFor();
    await p.screenshot({ path: path.join(DEMO, '06-desktop-onboarding.png') });
    // O onboarding só aparece com o app vazio: é aqui que ele passa pelo axe.
    await p.addScriptTag({ url: './__axe.js' });
    const r = (await p.evaluate(async () => {
      const axe = (globalThis as unknown as { axe: { run: (o: unknown) => Promise<unknown> } }).axe;
      return axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] });
    })) as { violations: { id: string }[] };
    check(r.violations.length === 0, `onboarding: ${r.violations.map((v) => v.id).join(', ')}`);
    await d.close();
    return 'onboarding em 1280 px, axe 0 violações';
  });

  await browser.close();
  server.close();
  fs.writeFileSync(path.join(DIST, 'revoked.json'), '[]\n');
  fs.rmSync(path.join(DIST, '__axe.js'), { force: true });
  fs.rmSync(videoDir, { recursive: true, force: true });
  const failed = steps.filter((s) => !s.ok).length;
  fs.writeFileSync(
    path.join(DEMO, 'e2e-resultado.json'),
    `${JSON.stringify({ produto: PRODUCT, executadoEm: new Date().toISOString(), dados: 'fictícios', passos: steps, falhas: failed }, null, 2)}\n`,
  );
  console.log(
    `\n${steps.length - failed}/${steps.length} passos ok. Capturas e vídeo em products/${PRODUCT}/demo/`,
  );
  process.exit(failed ? 1 : 0);
}

await main();
