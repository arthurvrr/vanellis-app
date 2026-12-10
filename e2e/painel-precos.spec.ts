// Novo produto sem o campo Cardápio (RF94; C203) e preços na lista (RF97).
import { expect, test, type Page } from '@playwright/test';
import { abrirNaLista, entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');

test('C203: Novo produto só escolhe o modelo; o cardápio é escolhido no editor', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await entrarNoPainel(page, '#produto/novo');
  await expect(conteudo(page).getByRole('heading', { name: 'Novo produto', level: 2 })).toBeVisible();
  await expect(conteudo(page).getByRole('combobox', { name: 'Cardápio' })).toHaveCount(0);
  // Na largura das outras telas de Produtos (a lista), e não na do editor com prévia.
  const largura = (await conteudo(page).locator('section.painel__page').boundingBox())!.width;
  await page.goto('/painel/#produtos/lista');
  const outra = (await conteudo(page).locator('section.produtos').boundingBox())!.width;
  expect(Math.abs(largura - outra)).toBeLessThanOrEqual(2);
  await page.goto('/painel/#produto/novo');

  await conteudo(page).getByRole('button', { name: /Unidade simples/ }).click();
  await expect(conteudo(page).getByText('Sem cardápio: o produto fica fora do site até ser vinculado.')).toBeVisible();
  await expect(conteudo(page).getByRole('combobox', { name: 'Adicionar a um cardápio' })).toBeVisible();
});

// A antiga tela Preços virou parte da Lista de produtos (RF97; C206): o campo de uma opção fica
// alinhado com o do produto quando os dois estão abertos.
test('C203: na lista aberta, o campo de uma opção fica alinhado com o do produto', async ({ page }) => {
  await entrarNoPainel(page, '#produtos/lista');
  await page.getByLabel('Buscar produto').fill('mini');
  await abrirNaLista(page, 'Mini Quiche');
  await abrirNaLista(page, 'Mini Hambúrguer');
  const doProduto = (await conteudo(page).getByLabel('Preço de Mini Quiche').boundingBox())!;
  const daOpcao = (await conteudo(page).getByLabel('Mini Hambúrguer, Sabor Tradicional').boundingBox())!;
  expect(Math.abs(doProduto.x + doProduto.width - (daOpcao.x + daOpcao.width))).toBeLessThanOrEqual(2);
});
