// Indicador de etapas do pedido: Carrinho, Retirada e Envio (RF104; C249–C251). Substitui o
// "Como funciona" da antiga tela de entrada.
import { expect, test, type Page } from '@playwright/test';
import { adicionar, capturarWhatsApp, escolherPrimeiroDia, preencherCliente } from './ajuda';

const etapas = (page: Page) => page.getByRole('list', { name: 'Etapas do pedido' });
const atual = (page: Page) => etapas(page).locator('[aria-current="step"]');
const feitas = (page: Page) => etapas(page).locator('.etapas__item--feita');

test('C249: no carrinho e na retirada, a etapa atual e as feitas; tocar na feita volta', async ({ page }) => {
  await adicionar(page, 'salgados', 'Coxinha');
  await page.goto('/#carrinho');
  await expect(etapas(page).getByRole('listitem')).toHaveText([/Carrinho/, /Retirada/, /Envio/]);
  await expect(atual(page)).toHaveText(/Carrinho/);
  await expect(feitas(page)).toHaveCount(0);
  // Fica no topo, acima do título da tela.
  const e = (await etapas(page).boundingBox())!;
  const titulo = (await page.getByRole('heading', { name: 'Seu pedido' }).boundingBox())!;
  expect(e.y).toBeLessThan(titulo.y);

  await page.getByRole('button', { name: /Continuar/ }).last().click();
  await expect(page).toHaveURL(/#dados$/);
  await expect(atual(page)).toHaveText(/Retirada/);
  await expect(feitas(page)).toHaveText([/✓\s*Carrinho/]);

  await etapas(page).getByRole('button', { name: /Carrinho/ }).click();
  await expect(page).toHaveURL(/#carrinho$/);
  await expect(atual(page)).toHaveText(/Carrinho/);
});

test('C250: na confirmação, Envio é a atual e as outras ficam feitas, sem voltar', async ({ page }) => {
  await capturarWhatsApp(page);
  await adicionar(page, 'salgados', 'Coxinha');
  await page.goto('/#dados');
  await escolherPrimeiroDia(page);
  await preencherCliente(page);
  await page.getByRole('button', { name: 'Enviar pedido pelo WhatsApp' }).click();
  await expect(page).toHaveURL(/#confirmacao$/);
  await expect(atual(page)).toHaveText(/Envio/);
  await expect(feitas(page)).toHaveText([/✓\s*Carrinho/, /✓\s*Retirada/]);
  await expect(etapas(page).getByRole('button')).toHaveCount(0);
});

test('C251: no celular, as três etapas cabem numa linha', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await adicionar(page, 'salgados', 'Coxinha');
  await page.goto('/#dados');
  const itens = etapas(page).getByRole('listitem');
  await expect(itens).toHaveCount(3);
  const caixas = await itens.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  expect(new Set(caixas.map(Math.round)).size).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
