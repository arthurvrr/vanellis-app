// Carrinho salvo no navegador com item corrompido, de ponta a ponta (G34; C169, C170): a tela do
// carrinho abre com os itens bons, sem quebrar por causa do item ruim. A Coxinha tem mínimo de 25
// (RN39), por isso as quantidades somam acima disso.
import { expect, test } from '@playwright/test';

test('C169 e C170: item corrompido é descartado e a combinação repetida soma', async ({ page }) => {
  const catalogo = await (await page.request.get('/api/catalogo')).json();
  const coxinha = catalogo.produtos.find((p: { name: string }) => p.name === 'Coxinha');
  const salvo = [
    { key: 'antiga', productId: coxinha.id, selection: {}, quantity: 20 },
    { productId: coxinha.id, quantity: 'muitas', selection: {} },
    { productId: null, quantity: 3 },
    { productId: coxinha.id, selection: { 1: 'sabor' }, quantity: 2 },
    { productId: coxinha.id, selection: {}, quantity: 12 },
  ];
  await page.addInitScript((v) => localStorage.setItem('vanellis:carrinho:v1', v), JSON.stringify(salvo));

  await page.goto('/#carrinho');
  await expect(page.getByRole('heading', { name: 'Seu pedido' })).toBeVisible();
  const linhas = page.locator('.cart__list > li');
  await expect(linhas).toHaveCount(1);
  await expect(linhas.first()).toContainText('Coxinha');
  await expect(linhas.first().getByRole('textbox', { name: 'Quantidade' })).toHaveValue('32');
});
