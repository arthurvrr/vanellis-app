// Interruptores no painel (RF81; C187, C188): as opções de ligar e desligar deixam de ser caixas de
// seleção e viram interruptores, com o mesmo efeito.
import { expect, test, type Page } from '@playwright/test';
import { adicionar, entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');

async function idDoProduto(page: Page, nome: string): Promise<number> {
  const lista = await (await page.request.get('/api/painel/catalogo/produtos')).json();
  return lista.find((p: { name: string }) => p.name === nome).id;
}

test('C187: nas telas do painel, ligar e desligar é sempre um interruptor', async ({ page }) => {
  await entrarNoPainel(page, '#produtos');
  await expect(conteudo(page).getByRole('switch', { name: /Só os sem código PDV/ })).toBeVisible();
  await expect(conteudo(page).getByRole('checkbox')).toHaveCount(0);

  await page.goto(`/painel/#produto/${await idDoProduto(page, 'Coxinha')}`);
  for (const nome of ['Disponível no cardápio', 'Ocultar o preço no site']) {
    await expect(conteudo(page).getByRole('switch', { name: nome })).toBeVisible();
  }
  await expect(conteudo(page).getByRole('checkbox')).toHaveCount(0);
  // A barra de salvar do cadastro fica ao lado da barra lateral, sem cobrir o fim dela.
  await page.getByRole('switch', { name: 'Modo escuro' }).click({ trial: true });
  await page.getByRole('button', { name: 'Sair' }).click({ trial: true });

  await page.goto('/painel/#categorias');
  await page.getByRole('button', { name: 'Nova categoria' }).click();
  await expect(conteudo(page).getByRole('switch', { name: /Cardápio especial/ })).toBeVisible();
  await expect(conteudo(page).getByRole('checkbox')).toHaveCount(0);

  await page.goto('/painel/#agenda');
  await expect(conteudo(page).getByRole('switch', { name: 'Segunda' })).toBeVisible();
  await expect(conteudo(page).getByRole('switch', { name: 'Oferecer tele-entrega no site' })).toBeVisible();
  await expect(conteudo(page).getByRole('checkbox')).toHaveCount(0);
});

test('C188: o interruptor faz o mesmo que a caixa fazia', async ({ page }) => {
  await entrarNoPainel(page);
  const id = await idDoProduto(page, 'Beijinho');
  const original = await (await page.request.get(`/api/painel/catalogo/produtos/${id}/cadastro`)).json();
  // Com código PDV, o Beijinho é o que o filtro "Só os sem código PDV" deve esconder.
  await page.request.put(`/api/painel/catalogo/produtos/${id}`, { data: { ...original, pdvCode: 'E2E-188' } });
  try {
    await page.goto('/painel/#produtos');
    const beijinho = conteudo(page).getByText('Beijinho', { exact: true });
    await expect(beijinho).toBeVisible();
    const filtro = conteudo(page).getByRole('switch', { name: /Só os sem código PDV/ });
    await filtro.check();
    await expect(filtro).toBeChecked();
    await expect(beijinho).toHaveCount(0);

    await page.goto(`/painel/#produto/${id}`);
    await conteudo(page).getByRole('switch', { name: 'Disponível no cardápio' }).uncheck();
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Beijinho salvo.')).toBeVisible();
    const site = await (await page.request.get('/api/catalogo')).json();
    const noSite = site.produtos.find((p: { name: string }) => p.name === 'Beijinho');
    expect(noSite?.available ?? false).toBe(false);
  } finally {
    await page.request.put(`/api/painel/catalogo/produtos/${id}`, { data: original });
  }
  // De volta como estava, o Beijinho entra no carrinho.
  await adicionar(page, 'doces', 'Beijinho');
});

test('C189: no Início, pausar pedidos e ocultar preços são interruptores que valem na hora', async ({ page }) => {
  await entrarNoPainel(page, '#inicio');
  const status = async () => (await page.request.get('/api/painel/status')).json();
  const pausar = conteudo(page).getByRole('switch', { name: 'Pausar pedidos' });
  const ocultar = conteudo(page).getByRole('switch', { name: 'Ocultar preços' });
  try {
    await expect(pausar).not.toBeChecked();
    await expect(ocultar).not.toBeChecked();
    await expect(conteudo(page).getByText(/Pausado, o cliente vê o cardápio/)).toBeVisible();
    await expect(conteudo(page).getByText(/Ocultos, o site não mostra nenhum valor/)).toBeVisible();

    await pausar.check();
    await expect.poll(async () => (await status()).ordersPaused).toBe(true);
    await ocultar.check();
    await expect.poll(async () => (await status()).pricesHidden).toBe(true);
    await expect(pausar).toBeChecked();

    await pausar.uncheck();
    await ocultar.uncheck();
    await expect.poll(async () => await status()).toMatchObject({ ordersPaused: false, pricesHidden: false });
    await expect(conteudo(page).getByRole('button', { name: /Pausar pedidos|Ocultar preços/ })).toHaveCount(0);
  } finally {
    await page.request.put('/api/painel/status', { data: { ordersPaused: false, pricesHidden: false } });
  }
});
