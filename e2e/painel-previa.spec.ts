// Prévia do produto no editor (RF91; C200): o card do cliente, com a marca do site, muda a cada
// edição, antes de salvar. Ao lado no computador; no celular, pelo botão "Ver prévia".
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');
const quadro = (page: Page) => page.frameLocator('iframe[title="Prévia do produto"]');

async function abrirTortaBaixa(page: Page) {
  await entrarNoPainel(page);
  const lista = await (await page.request.get('/api/painel/catalogo/produtos')).json();
  const torta = lista.find((p: { name: string }) => p.name === 'Torta Baixa');
  await page.goto(`/painel/#produto/${torta.id}`);
  await expect(conteudo(page).getByRole('heading', { name: 'Torta Baixa', level: 2 })).toBeVisible();
  return torta.id as number;
}

test('C200: no computador, a prévia ao lado acompanha cada mudança, sem salvar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const id = await abrirTortaBaixa(page);
  const previa = quadro(page);

  // O card do cliente, com o nome e as opções do produto, e sem o botão de ver a prévia.
  await expect(previa.getByRole('heading', { name: 'Torta Baixa' })).toBeVisible();
  await expect(previa.getByRole('button', { name: 'Banoffee' })).toBeVisible();
  await expect(conteudo(page).getByRole('button', { name: 'Ver prévia' })).toBeHidden();
  // Fica ao lado do formulário.
  const form = (await conteudo(page).getByLabel('Nome', { exact: true }).boundingBox())!;
  const lado = (await page.locator('iframe[title="Prévia do produto"]').boundingBox())!;
  expect(lado.x).toBeGreaterThan(form.x + form.width);

  // Muda o nome e desliga uma opção: a prévia muda junto.
  await conteudo(page).getByLabel('Nome', { exact: true }).fill('Torta Baixa da Casa');
  await expect(previa.getByRole('heading', { name: 'Torta Baixa da Casa' })).toBeVisible();
  await conteudo(page).getByRole('switch', { name: 'Banoffee disponível' }).uncheck();
  await expect(previa.getByRole('button', { name: 'Banoffee' })).toHaveCount(0);

  // Dá para tocar nas opções; o Adicionar não funciona na prévia.
  await previa.getByRole('button', { name: 'Holandesa' }).click();
  await expect(previa.getByRole('button', { name: 'Holandesa' })).toHaveAttribute('aria-pressed', 'true');
  await expect(previa.getByRole('button', { name: 'Adicionar' })).toBeDisabled();

  // Nada foi salvo.
  const salvo = await (await page.request.get(`/api/painel/catalogo/produtos/${id}/cadastro`)).json();
  expect(salvo.name).toBe('Torta Baixa');
});

test('C200: no celular, a prévia abre pelo botão e fecha de volta para o editor', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirTortaBaixa(page);
  const iframe = page.locator('iframe[title="Prévia do produto"]');
  await expect(iframe).toBeHidden();

  await conteudo(page).getByRole('button', { name: 'Ver prévia' }).click();
  await expect(iframe).toBeVisible();
  await expect(quadro(page).getByRole('heading', { name: 'Torta Baixa' })).toBeVisible();
  await expect(conteudo(page).getByLabel('Nome', { exact: true })).toBeHidden();

  await conteudo(page).getByRole('button', { name: 'Fechar prévia' }).click();
  await expect(iframe).toBeHidden();
  await expect(conteudo(page).getByLabel('Nome', { exact: true })).toBeVisible();
});
