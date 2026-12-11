// Detalhes do produto: escolha que falta (RF100, RN95, RN96; C217–C222). A Torta Macron tem um
// grupo obrigatório só, Tamanho (escolha 1).
import { expect, test, type Page } from '@playwright/test';
import { diaBrasilia, entrarNoPainel } from './ajuda';

async function abrirTorta(page: Page) {
  await page.goto('/#tortas');
  await page.getByRole('button', { name: /Torta Macron/ }).first().click();
  const detalhe = page.locator('.detail').filter({ has: page.getByRole('heading', { name: 'Torta Macron', exact: true }) });
  await expect(detalhe).toBeVisible();
  return detalhe;
}

const fundo = (el: import('@playwright/test').Locator) => el.evaluate((e) => getComputedStyle(e).backgroundColor);

test('C217: Adicionar fica ativo e cinza enquanto falta o tamanho, verde quando completo', async ({ page }) => {
  const detalhe = await abrirTorta(page);
  const adicionar = detalhe.getByRole('button', { name: 'Adicionar', exact: true });
  await expect(adicionar).toBeEnabled();
  await expect(adicionar).toHaveClass(/add--pendente/);
  // Cinza firme e verde de "pronto", as cores fixas de cores.css (a cor muda com transição).
  await expect.poll(() => fundo(adicionar)).toBe('rgb(107, 107, 107)');
  await expect(detalhe.getByText('Escolha: Tamanho')).toBeVisible();

  await detalhe.getByRole('button', { name: 'Mini', exact: true }).click();
  await expect(adicionar).not.toHaveClass(/add--pendente/);
  await expect(adicionar).toHaveClass(/add--pronto/);
  await expect.poll(() => fundo(adicionar)).toBe('rgb(31, 143, 78)');
  await expect(detalhe.getByText('Escolha: Tamanho')).toHaveCount(0);
});

test('C218, C219: apertar sem tamanho balança as opções, sem rolar e sem texto na tela; escolher adiciona', async ({ page }) => {
  const detalhe = await abrirTorta(page);
  const grupo = detalhe.getByRole('group', { name: /Tamanho/ });
  const adicionar = detalhe.getByRole('button', { name: 'Adicionar', exact: true });
  const rolagem = () => page.evaluate(() => [window.scrollY, document.querySelector('.detail')?.closest('[class*="sheet"], .side')?.scrollTop ?? 0]);
  // O próprio clique do Playwright rola até o botão; a página não pode rolar além disso.
  await adicionar.scrollIntoViewIfNeeded();
  const antes = await rolagem();

  await adicionar.click();
  await expect(grupo).toHaveClass(/group--falta/);
  // A frase não aparece na tela, só para leitores de tela (revisto em 11/12/2026).
  const frase = page.getByRole('alert').filter({ hasText: 'Escolha uma opção de tamanho para continuar' });
  await expect(frase).toHaveCount(1);
  expect((await frase.boundingBox())!.width).toBeLessThanOrEqual(1);
  // Só os botões das opções balançam; o grupo não ganha borda nem fundo (revisto em 11/12/2026).
  const opcoes = grupo.locator('.group__options');
  expect(await opcoes.evaluate((e) => getComputedStyle(e).animationName)).toBe('balanco');
  expect(await grupo.evaluate((e) => getComputedStyle(e).borderTopStyle)).toBe('none');
  expect(await grupo.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  await expect(page.getByText('Torta Macron adicionado ao carrinho')).toHaveCount(0);
  expect(await rolagem()).toEqual(antes);

  await detalhe.getByRole('button', { name: 'Mini', exact: true }).click();
  await expect(grupo).not.toHaveClass(/group--falta/);
  await expect(frase).toHaveCount(0);
  await detalhe.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await expect(page.getByText('Torta Macron adicionado ao carrinho')).toBeVisible();
});

test('C220: cada grupo mostra a pista do que pede', async ({ page }) => {
  const detalhe = await abrirTorta(page);
  await expect(detalhe.getByRole('group', { name: /Tamanho/ }).getByText('Obrigatório · escolha 1')).toBeVisible();
});

test('C221: com "reduzir movimento", os botões não balançam e a linha abaixo do Adicionar diz o que falta', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const detalhe = await abrirTorta(page);
  const grupo = detalhe.getByRole('group', { name: /Tamanho/ });
  await detalhe.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await expect(grupo).toHaveClass(/group--falta/);
  await expect(detalhe.getByText('Escolha: Tamanho')).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Escolha uma opção de tamanho para continuar' })).toHaveCount(1);
  expect(await grupo.locator('.group__options').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
});

test('C222: produto com prazo encerrado continua com o Adicionar desativado', async ({ page }) => {
  await entrarNoPainel(page);
  const api = page.request;
  const r = await api.post('/api/painel/catalogo/categorias', {
    data: { name: 'Ceia C222', description: null, coverImageUrl: null, special: { visibleFrom: diaBrasilia(0), pickupDates: [diaBrasilia(1)] } },
  });
  const ceia = (await r.json()).find((c: { name: string }) => c.name === 'Ceia C222').id;
  const lista = await (await api.get('/api/painel/catalogo/produtos')).json();
  const coxinha = lista.find((p: { name: string }) => p.name === 'Coxinha').id;
  // Dois produtos na ceia: o Chester pede 72h e não chega à retirada de amanhã; o Peru, sem
  // antecedência própria, mantém o cardápio no site.
  const copiar = async (name: string, leadTimeHours: number | null) => {
    const { id } = await (await api.post(`/api/painel/catalogo/produtos/${coxinha}/duplicar`, { data: {} })).json();
    const form = await (await api.get(`/api/painel/catalogo/produtos/${id}/cadastro`)).json();
    await api.put(`/api/painel/catalogo/produtos/${id}`, {
      data: { ...form, name, categoryIds: [ceia], available: true, leadTimeHours, minQuantity: 1 },
    });
    return id as number;
  };
  const ids = [await copiar('Chester C222', 72), await copiar('Peru C222', null)];
  try {
    await page.goto('/#ceia-c222');
    await page.getByRole('button', { name: /Chester C222/ }).first().click();
    const detalhe = page.locator('.detail').filter({ has: page.getByRole('heading', { name: 'Chester C222', exact: true }) });
    await expect(detalhe.getByRole('button', { name: 'Adicionar', exact: true })).toBeDisabled();
    await expect(detalhe.getByText('Prazo encerrado para este item')).toBeVisible();
  } finally {
    for (const id of ids) await api.delete(`/api/painel/catalogo/produtos/${id}`, { data: {} });
    await api.delete(`/api/painel/catalogo/categorias/${ceia}`, { data: {} });
  }
});
