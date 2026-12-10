// Produto ou opção sem foto mostra "Foto em breve" numa moldura tracejada, e não a foto do produto
// nem um fundo vazio (RF98; C207). Pedido da padaria: a foto do produto numa opção sem foto dava a
// entender que era aquela opção.
import { expect, test } from '@playwright/test';
import { capturarWhatsApp, entrarNoPainel } from './ajuda';

const SEM_FOTO = 'Foto em breve';

test('C207: opção sem foto própria mostra "Foto em breve", no detalhe e no carrinho', async ({ page }) => {
  await capturarWhatsApp(page);
  await page.goto('/#tortas');
  const card = page.locator('.mcard').filter({ hasText: 'Torta Ouro Branco' }).first();
  // Antes de escolher, o card mostra a foto do produto.
  await expect(card.getByText(SEM_FOTO)).toHaveCount(0);
  await card.getByRole('button').first().click();
  const detalhe = page.locator('.detail').filter({ has: page.getByRole('heading', { name: 'Torta Ouro Branco', exact: true }) });

  await detalhe.getByRole('button', { name: 'Naked', exact: true }).click();
  await expect(detalhe.getByRole('img', { name: SEM_FOTO })).toBeVisible();
  await expect(detalhe.getByText(SEM_FOTO)).toBeVisible();

  await detalhe.getByRole('button', { name: 'Tradicional', exact: true }).click();
  await expect(detalhe.getByRole('img', { name: SEM_FOTO })).toHaveCount(0);

  await detalhe.getByRole('button', { name: 'Naked', exact: true }).click();
  await detalhe.getByRole('button', { name: 'Mini', exact: true }).click();
  await detalhe.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await page.goto('/#carrinho');
  await expect(page.locator('.cart').getByRole('img', { name: SEM_FOTO })).toBeVisible();
});

test('C207: produto sem foto mostra "Foto em breve" no card do cardápio', async ({ page }) => {
  await entrarNoPainel(page);
  const api = page.request;
  const lista = await (await api.get('/api/painel/catalogo/produtos')).json();
  const { id } = lista.find((p: { name: string }) => p.name === 'Coxinha');
  const original = await (await api.get(`/api/painel/catalogo/produtos/${id}/cadastro`)).json();
  try {
    expect((await api.put(`/api/painel/catalogo/produtos/${id}`, { data: { ...original, imageUrl: null } })).ok()).toBeTruthy();
    await page.goto('/#salgados');
    const card = page.locator('.mcard').filter({ hasText: 'Coxinha' }).first();
    await expect(card.getByText(SEM_FOTO)).toBeVisible();
    // A moldura é tracejada, para não parecer uma foto.
    const borda = await card.locator('.photo__moldura').evaluate((e) => getComputedStyle(e).borderStyle);
    expect(borda).toBe('dashed');
  } finally {
    await api.put(`/api/painel/catalogo/produtos/${id}`, { data: original });
  }
});
