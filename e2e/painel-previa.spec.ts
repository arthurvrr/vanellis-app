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

/** Altura do quadro da prévia, medida duas vezes com um intervalo: não pode continuar crescendo. */
async function alturaEstavel(page: Page) {
  const iframe = page.locator('iframe[title="Prévia do produto"]');
  await page.waitForTimeout(400);
  const a = (await iframe.boundingBox())!.height;
  await page.waitForTimeout(800);
  const b = (await iframe.boundingBox())!.height;
  expect(b).toBe(a);
  // Do tamanho do card: nem cortado, nem com sobra de uma tela inteira embaixo.
  const card = await quadro(page).locator('.detail').evaluate((e) => e.getBoundingClientRect().height);
  expect(b).toBeGreaterThanOrEqual(card);
  expect(b - card).toBeLessThanOrEqual(40);
}

test('C200: a prévia tem a altura do card, no computador e no celular', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await abrirTortaBaixa(page);
  await expect(quadro(page).getByRole('heading', { name: 'Torta Baixa' })).toBeVisible();
  await alturaEstavel(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await conteudo(page).getByRole('button', { name: 'Ver prévia' }).click();
  await alturaEstavel(page);
});

test('C200: a prévia usa as cores e a fonte do painel e acompanha o modo escuro', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await abrirTortaBaixa(page);
  const previa = quadro(page);
  await previa.getByRole('button', { name: 'Holandesa' }).click();

  const doPainel = (nome: string) =>
    page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), nome);
  const naPrevia = (nome: string) =>
    previa.locator('html').evaluate((e, n) => getComputedStyle(e).getPropertyValue(n).trim(), nome);
  const corDoChip = () => previa.getByRole('button', { name: 'Holandesa' }).evaluate((e) => getComputedStyle(e).backgroundColor);
  const rgb = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
  };

  // A fonte do painel, não a do cardápio.
  const fonte = await previa.getByRole('heading', { name: 'Torta Baixa' }).evaluate((e) => getComputedStyle(e).fontFamily);
  expect(fonte).not.toMatch(/Fraunces|LouisGeorge/);
  expect(fonte).toMatch(/system-ui/);

  // A opção escolhida usa o destaque do painel, no modo claro e depois no escuro.
  expect(await naPrevia('--p-destaque')).toBe(await doPainel('--p-destaque'));
  expect(await corDoChip()).toBe(rgb(await doPainel('--p-destaque')));
  await page.getByRole('switch', { name: 'Modo escuro' }).click();
  await expect.poll(() => naPrevia('--p-destaque')).toBe(await doPainel('--p-destaque'));
  expect(await corDoChip()).toBe(rgb(await doPainel('--p-destaque')));
  await page.getByRole('switch', { name: 'Modo escuro' }).click();
});

test('C200: no celular, espaço entre os botões do topo e o formulário, e ações da opção à esquerda', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirTortaBaixa(page);
  const botao = (await conteudo(page).getByRole('button', { name: 'Ver prévia' }).boundingBox())!;
  const bloco = (await conteudo(page).locator('.editor__block').first().boundingBox())!;
  expect(bloco.y - (botao.y + botao.height)).toBeGreaterThanOrEqual(12);

  const opcao = conteudo(page).locator('.opcao').first();
  await opcao.scrollIntoViewIfNeeded();
  // Interruptor e descrição à esquerda; setas e remover à direita.
  const linha = (await opcao.locator('.opcao__linha').boundingBox())!;
  const chave = (await opcao.getByRole('switch').boundingBox())!;
  const remover = (await opcao.getByRole('button', { name: /^Remover opção/ }).boundingBox())!;
  const descricao = (await opcao.getByRole('button', { name: /^Descrição de/ }).boundingBox())!;
  const seta = (await opcao.getByRole('button', { name: /^(Subir|Descer) / }).first().boundingBox())!;
  expect(chave.x - linha.x).toBeLessThanOrEqual(4);
  expect(descricao.x - (chave.x + chave.width)).toBeLessThanOrEqual(12);
  expect(linha.x + linha.width - (remover.x + remover.width)).toBeLessThanOrEqual(12);
  expect(seta.x - (descricao.x + descricao.width)).toBeGreaterThan(40);
});

test('C240: a prévia mostra a galeria com a foto enviada, antes de salvar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const id = await abrirTortaBaixa(page);
  const previa = quadro(page);
  const antes = (await (await page.request.get(`/api/painel/catalogo/produtos/${id}/cadastro`)).json()).photos as { url: string }[];
  // Foto PNG de 1x1 pixel, suficiente para o servidor aceitar e converter.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  await conteudo(page).getByLabel('Adicionar foto de Torta Baixa').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png });
  await expect(conteudo(page).getByText('Enviando…')).toHaveCount(0);
  const n = antes.length + 1;
  const nova = await conteudo(page).getByRole('list', { name: 'Fotos de Torta Baixa' }).locator('img').last().getAttribute('src');

  await expect(previa.getByRole('button', { name: /^Foto \d+ de \d+$/ })).toHaveCount(n);
  await previa.getByRole('button', { name: `Foto ${n} de ${n}` }).click();
  await expect(previa.locator('.galeria img.detail__img')).toHaveAttribute('src', nova!);
  // Nada foi salvo.
  const salvo = await (await page.request.get(`/api/painel/catalogo/produtos/${id}/cadastro`)).json();
  expect(salvo.photos).toHaveLength(antes.length);
});
