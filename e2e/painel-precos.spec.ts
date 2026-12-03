// Novo produto sem o campo Cardápio e Preços em blocos (RF94; C203).
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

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

test('C203: Preços em blocos por cardápio, com o lápis, a ajuda no "?" e o filtro de cardápio', async ({ page }) => {
  await entrarNoPainel(page, '#precos');
  const lista = await (await page.request.get('/api/painel/catalogo/produtos')).json();
  const coxinha = lista.find((p: { name: string }) => p.name === 'Coxinha');

  // Sem o link "cadastro"; o lápis leva ao editor do produto.
  await expect(conteudo(page).getByRole('link', { name: 'cadastro' })).toHaveCount(0);
  await expect(conteudo(page).getByRole('link', { name: 'Editar Coxinha' })).toHaveAttribute('href', `#produto/${coxinha.id}`);
  // Cada cardápio num bloco.
  await expect(conteudo(page).locator('.plist__bloco').first()).toBeVisible();
  // A explicação fica no "?".
  const ajuda = conteudo(page).getByText('Reajuste os valores e salve tudo de uma vez', { exact: false });
  await expect(ajuda).toBeHidden();
  await conteudo(page).getByRole('button', { name: 'Sobre: Preços' }).hover();
  await expect(ajuda).toBeVisible();
  await page.mouse.move(0, 0);

  // O filtro de cardápio mostra só o escolhido.
  await conteudo(page).getByRole('combobox', { name: 'Cardápio' }).selectOption({ label: 'Tortas' });
  await expect(conteudo(page).getByLabel('Preço de Coxinha')).toHaveCount(0);
  await expect(conteudo(page).getByRole('heading', { name: 'Tortas', level: 3 })).toBeVisible();
  await conteudo(page).getByRole('combobox', { name: 'Cardápio' }).selectOption({ label: 'Todos' });
  await expect(conteudo(page).getByLabel('Preço de Coxinha')).toBeVisible();
});

test('C203: em Preços, o campo de uma opção fica alinhado com o do produto', async ({ page }) => {
  await entrarNoPainel(page, '#precos');
  await conteudo(page).getByLabel('Buscar produto').fill('mini');
  const doProduto = (await conteudo(page).getByLabel('Preço de Mini Quiche').boundingBox())!;
  const daOpcao = (await conteudo(page).getByLabel('Mini Hambúrguer, Sabor Tradicional').boundingBox())!;
  expect(Math.abs(doProduto.x + doProduto.width - (daOpcao.x + daOpcao.width))).toBeLessThanOrEqual(2);
  const busca = (await conteudo(page).getByLabel('Buscar produto').boundingBox())!;
  const cardapio = (await conteudo(page).getByRole('combobox', { name: 'Cardápio' }).boundingBox())!;
  expect(Math.abs(busca.height - cardapio.height)).toBeLessThanOrEqual(1);
});
