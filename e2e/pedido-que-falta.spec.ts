// Revisão do pedido: o que falta para enviar (RF101, RN97; C223–C227). O carrinho tem só uma
// Coxinha, sem escolhas, para chegar direto à tela de retirada e dados.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { adicionar, capturarWhatsApp, preencherCliente } from './ajuda';

const ENVIAR = 'Enviar pedido pelo WhatsApp';

async function abrirRevisao(page: Page) {
  await capturarWhatsApp(page);
  await adicionar(page, 'salgados', 'Coxinha');
  await page.goto('/#dados');
  await expect(page.getByRole('grid', { name: 'Dia da retirada' })).toBeVisible();
}

const fundo = (el: Locator) => el.evaluate((e) => getComputedStyle(e).backgroundColor);
const animacao = (el: Locator) => el.evaluate((e) => getComputedStyle(e).animationName);
const enviados = (page: Page) => page.evaluate(() => (window as unknown as { __whatsapp: string[] }).__whatsapp.length);

// As partes que podem balançar (RN97).
const calendario = (page: Page) =>
  page.locator('.balancavel').filter({ has: page.getByRole('grid', { name: 'Dia da retirada' }) });
const horarios = (page: Page) =>
  page.locator('.balancavel').filter({ has: page.getByRole('radio', { name: /^\d{2}:\d{2}$/ }) });
const campo = (page: Page, rotulo: string) =>
  page.locator('.field').filter({ has: page.getByLabel(rotulo, { exact: true }) });
const concordo = (page: Page) => page.locator('.agree');

async function primeiroDiaComHorario(page: Page) {
  await page.getByRole('grid', { name: 'Dia da retirada' }).getByRole('button', { disabled: false }).first().click();
  await expect(page.getByRole('radio', { name: /^\d{2}:\d{2}$/ }).first()).toBeVisible();
}

test('C223: Enviar fica ativo e cinza enquanto falta algo, verde quando completo', async ({ page }) => {
  await abrirRevisao(page);
  const enviar = page.getByRole('button', { name: ENVIAR });
  await expect(enviar).toBeEnabled();
  await expect(enviar).toHaveClass(/add--pendente/);
  await expect.poll(() => fundo(enviar)).toBe('rgb(107, 107, 107)');
  await expect(page.locator('.send-falta')).toHaveText(
    'Para enviar: escolha o dia da retirada, preencha seus dados, marque "Li e concordo".',
  );

  await primeiroDiaComHorario(page);
  await page
    .getByRole('radio', { name: /^\d{2}:\d{2}$/ })
    .first()
    .click();
  await preencherCliente(page);
  await expect(enviar).toHaveClass(/add--pronto/);
  await expect.poll(() => fundo(enviar)).toBe('rgb(31, 143, 78)');
  await expect(page.locator('.send-falta')).toHaveCount(0);
});

test('C224: apertar com algo faltando balança só o que falta, sem rolar e sem texto novo', async ({ page }) => {
  await abrirRevisao(page);
  await primeiroDiaComHorario(page);
  await preencherCliente(page);
  await page.getByLabel('Li e concordo').uncheck();
  const enviar = page.getByRole('button', { name: ENVIAR });
  await enviar.scrollIntoViewIfNeeded();
  const antes = await page.evaluate(() => window.scrollY);

  await enviar.click();
  expect(await enviados(page)).toBe(0);
  await expect.poll(() => animacao(horarios(page))).toBe('balanco');
  expect(await animacao(concordo(page))).toBe('balanco');
  expect(await animacao(calendario(page))).toBe('none');
  expect(await animacao(campo(page, 'CPF'))).toBe('none');
  await expect(page.locator('.field__error')).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(antes);
  // A frase só para leitores de tela; na tela, a linha abaixo do botão (que já estava lá).
  const frase = page.getByRole('alert').filter({
    hasText: 'Para enviar: escolha o horário da retirada, marque "Li e concordo".',
  });
  await expect(frase).toHaveCount(1);
  expect((await frase.boundingBox())!.width).toBeLessThanOrEqual(1);
});

test('C225: o campo com erro balança e mostra a mensagem dele', async ({ page }) => {
  await abrirRevisao(page);
  await primeiroDiaComHorario(page);
  await page
    .getByRole('radio', { name: /^\d{2}:\d{2}$/ })
    .first()
    .click();
  await preencherCliente(page);
  await page.getByLabel('CPF').fill('11111111111');

  await page.getByRole('button', { name: ENVIAR }).click();
  expect(await enviados(page)).toBe(0);
  await expect.poll(() => animacao(campo(page, 'CPF'))).toBe('balanco');
  await expect(campo(page, 'CPF').getByText('CPF inválido.')).toBeVisible();
  expect(await animacao(campo(page, 'Nome completo'))).toBe('none');
  expect(await animacao(concordo(page))).toBe('none');
  expect(await animacao(horarios(page))).toBe('none');
});

test('C226: na tele-entrega, o campo do endereço que falta balança', async ({ page }) => {
  await abrirRevisao(page);
  await page.getByRole('radio', { name: 'Tele-entrega' }).click();
  await expect(page.getByRole('heading', { name: 'Entrega e seus dados' })).toBeVisible();
  await page.getByRole('grid', { name: 'Dia da retirada' }).getByRole('button', { disabled: false }).first().click();
  await page
    .getByRole('radio', { name: /^\d{2}:\d{2}$/ })
    .first()
    .click();
  await page.getByLabel('Rua').fill('Rua das Flores');
  await page.getByLabel('Número', { exact: true }).fill('123');
  await page.getByLabel('Cidade').fill('Xangri-lá');
  await preencherCliente(page);

  await page.getByRole('button', { name: ENVIAR }).click();
  expect(await enviados(page)).toBe(0);
  await expect.poll(() => animacao(campo(page, 'Bairro'))).toBe('balanco');
  expect(await animacao(campo(page, 'Rua'))).toBe('none');
  expect(await animacao(campo(page, 'Cidade'))).toBe('none');
});

test('C227: com "reduzir movimento", nada balança e a linha abaixo do botão diz o que falta', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrirRevisao(page);
  await page.getByRole('button', { name: ENVIAR }).click();
  expect(await enviados(page)).toBe(0);
  await expect(page.getByRole('alert').filter({ hasText: 'escolha o dia da retirada' })).toHaveCount(1);
  expect(await animacao(calendario(page))).toBe('none');
  expect(await animacao(concordo(page))).toBe('none');
  await expect(page.locator('.send-falta')).toHaveText(
    'Para enviar: escolha o dia da retirada, preencha seus dados, marque "Li e concordo".',
  );
});
