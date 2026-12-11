// Aparência do painel (RF77, RF78, RN87–RN89; C172–C178): tema neutro, separado da marca, com
// interruptor de modo escuro; sem escolha, o painel segue o aparelho. A escolha fica em cada aparelho.
import { expect, test, type Page } from '@playwright/test';
import { razaoDeContraste } from '../shared/src/temaPainel';
import { entrarNoPainel } from './ajuda';

const modo = (page: Page) => page.evaluate(() => document.documentElement.dataset.modo);
const token = (page: Page, nome: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), nome);

const interruptor = (page: Page) => page.getByRole('switch', { name: 'Modo escuro' });

async function modoEscuro(page: Page, ligado: boolean) {
  await interruptor(page).setChecked(ligado);
}

test('C172: na primeira visita o login e o painel seguem o aparelho, sem piscar o modo claro', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  // Sem o JavaScript do painel, só o que vem no próprio HTML: o modo já tem que estar decidido
  // antes de a tela aparecer (RN88).
  await page.route('**/assets/*.js', (r) => r.abort());
  await page.goto('/painel/');
  expect(await modo(page)).toBe('escuro');
  await page.unroute('**/assets/*.js');

  await entrarNoPainel(page);
  expect(await modo(page)).toBe('escuro');
});

test('C173: desligar o modo escuro vale ao recarregar e no login, mesmo com o aparelho escuro', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await entrarNoPainel(page);
  expect(await modo(page)).toBe('escuro');
  await expect(interruptor(page)).toBeChecked();

  await modoEscuro(page, false);
  expect(await modo(page)).toBe('claro');
  await page.reload();
  expect(await modo(page)).toBe('claro');
  await expect(interruptor(page)).not.toBeChecked();

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  expect(await modo(page)).toBe('claro');
});

test('C174: sem escolha, o painel acompanha o aparelho; depois de usar o interruptor, vale a escolha', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await entrarNoPainel(page);
  expect(await modo(page)).toBe('escuro');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => modo(page)).toBe('claro');
  await expect(interruptor(page)).not.toBeChecked();

  await modoEscuro(page, true);
  expect(await modo(page)).toBe('escuro');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForTimeout(200);
  expect(await modo(page)).toBe('escuro');
  await expect(interruptor(page)).toBeChecked();
});

test('C175: cada aparelho guarda a sua escolha', async ({ browser }) => {
  const computador = await browser.newContext({ colorScheme: 'light' });
  const celular = await browser.newContext({ colorScheme: 'light' });
  try {
    const p1 = await computador.newPage();
    await entrarNoPainel(p1);
    await modoEscuro(p1, true);
    expect(await modo(p1)).toBe('escuro');

    const p2 = await celular.newPage();
    await entrarNoPainel(p2);
    expect(await modo(p2)).toBe('claro');
    await expect(interruptor(p2)).not.toBeChecked();

    await p1.reload();
    expect(await modo(p1)).toBe('escuro');
  } finally {
    await computador.close();
    await celular.close();
  }
});

test('C176: o painel e o login não usam nada da marca, nos dois modos', async ({ page }) => {
  for (const esquema of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: esquema });
    for (const entrar of [false, true]) {
      if (entrar) await entrarNoPainel(page);
      else await page.goto('/painel/');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      // As variáveis da marca nem existem no painel, e a fonte é a do sistema (RN87).
      for (const daMarca of ['--marrom', '--marrom-forte', '--dourado', '--creme', '--borda', '--texto']) {
        expect(await token(page, daMarca), daMarca).toBe('');
      }
      const fonte = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
      expect(fonte).toMatch(/^system-ui/);
      expect(fonte).not.toMatch(/LouisGeorge|Fraunces/);
      await expect(page.getByText('VANELLIS', { exact: true })).toHaveCount(0);
      if (entrar) await page.getByRole('button', { name: 'Sair' }).click();
    }
  }
});

test('C177: o site do cliente continua com as cores e a fonte da marca', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  // O site abre direto no cardápio (RF103).
  await expect(page.getByRole('navigation', { name: 'Categorias do cardápio' })).toBeVisible();
  expect(await token(page, '--destaque')).toBe('#82652f');
  expect(await token(page, '--fundo')).toBe('#fbf6ec');
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/LouisGeorgeCafe/);
  expect(await modo(page)).toBeUndefined();
});

test('C178: textos, ícones e bordas do painel têm contraste mínimo nos dois modos', async ({ page }) => {
  await entrarNoPainel(page);
  // Pares de cor do tema neutro: [texto, fundo, mínimo]. 4,5:1 para texto comum; 3:1 para
  // bordas de controles e ícones (RN89).
  const pares: [string, string, number][] = [
    ['--p-texto', '--p-fundo', 4.5],
    ['--p-texto', '--p-superficie', 4.5],
    ['--p-texto', '--p-superficie-2', 4.5],
    ['--p-texto-2', '--p-fundo', 4.5],
    ['--p-texto-2', '--p-superficie', 4.5],
    ['--p-texto-2', '--p-superficie-2', 4.5],
    ['--p-texto', '--p-selecao', 4.5],
    ['--p-texto-2', '--p-selecao', 4.5],
    ['--p-texto', '--p-segmento', 4.5],
    ['--p-perigo', '--p-superficie-2', 3],
    ['--p-sucesso', '--p-superficie-2', 4.5],
    ['--p-sobre-destaque', '--p-destaque', 4.5],
    ['--p-sobre-sucesso', '--p-sucesso-forte', 4.5],
    ['--p-perigo', '--p-superficie', 4.5],
    ['--p-perigo', '--p-perigo-fundo', 4.5],
    ['--p-sobre-perigo', '--p-perigo-forte', 4.5],
    ['--p-sucesso', '--p-superficie', 4.5],
    ['--p-sucesso', '--p-sucesso-fundo', 4.5],
    ['--p-alerta', '--p-superficie', 4.5],
    ['--p-alerta', '--p-alerta-fundo', 4.5],
    ['--p-info', '--p-superficie', 4.5],
    ['--p-borda-forte', '--p-superficie', 3],
    ['--p-borda-forte', '--p-fundo', 3],
  ];
  for (const [nome, ligado] of [['Claro', false], ['Escuro', true]] as const) {
    await modoEscuro(page, ligado);
    for (const [frente, fundo, minimo] of pares) {
      const razao = razaoDeContraste(await token(page, frente), await token(page, fundo));
      expect(razao, `${nome}: ${frente} sobre ${fundo}`).toBeGreaterThanOrEqual(minimo);
    }
  }
});
