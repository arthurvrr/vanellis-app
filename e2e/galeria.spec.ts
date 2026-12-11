// Galeria de fotos nos detalhes do produto (RF76, RN85; C236–C239). A Torta Baixa ganha 3 fotos, e
// a primeira opção do grupo que troca a foto ganha 2; a segunda fica sem foto. Cada teste devolve
// o produto como estava.
import { devices, expect, test, type Locator, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

type Foto = { url: string; alt: string | null };
type Cadastro = {
  photos: Foto[];
  groups: { name: string; controlsImage: boolean; options: { name: string; photos: Foto[] }[] }[];
};

// Fotos de cores diferentes: cada envio vira um endereço diferente.
async function enviarFoto(page: Page, cor: number): Promise<string> {
  const png = await page.evaluate((c) => {
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 6;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = `rgb(${c}, ${255 - c}, 120)`;
    ctx.fillRect(0, 0, 8, 6);
    return canvas.toDataURL('image/png').split(',')[1]!;
  }, cor);
  const res = await page.request.post('/api/painel/imagens', {
    data: Buffer.from(png, 'base64'),
    headers: { 'content-type': 'image/png' },
  });
  return ((await res.json()) as { url: string }).url;
}

type Montagem = { produto: string[]; opcao: string[]; comFoto: string; semFoto: string };

/** Monta a Torta Baixa com `nProduto` fotos e roda `corpo`; no fim, devolve o cadastro original. */
async function comGaleria(page: Page, nProduto: number, corpo: (m: Montagem) => Promise<void>) {
  await entrarNoPainel(page);
  const api = page.request;
  const lista = await (await api.get('/api/painel/catalogo/produtos')).json();
  const id = lista.find((p: { name: string }) => p.name === 'Torta Baixa').id as number;
  const original = (await (await api.get(`/api/painel/catalogo/produtos/${id}/cadastro`)).json()) as Cadastro;
  const produto: string[] = [];
  for (let i = 0; i < nProduto; i++) produto.push(await enviarFoto(page, 30 + i * 40));
  const opcao = [await enviarFoto(page, 200), await enviarFoto(page, 240)];
  const c = structuredClone(original);
  c.photos = produto.map((url, i) => ({ url, alt: i === 0 ? 'Torta inteira' : null }));
  const sabor = c.groups.find((g) => g.controlsImage)!;
  sabor.options[0]!.photos = opcao.map((url) => ({ url, alt: null }));
  sabor.options[1]!.photos = [];
  try {
    expect((await api.put(`/api/painel/catalogo/produtos/${id}`, { data: c })).ok()).toBe(true);
    await corpo({ produto, opcao, comFoto: sabor.options[0]!.name, semFoto: sabor.options[1]!.name });
  } finally {
    await api.put(`/api/painel/catalogo/produtos/${id}`, { data: original });
  }
}

async function abrirDetalhe(page: Page) {
  await page.goto('/#tortas');
  await page.getByRole('button', { name: /Torta Baixa/ }).first().click();
  const detalhe = page.locator('.detail').filter({ has: page.getByRole('heading', { name: 'Torta Baixa', exact: true }) });
  await expect(detalhe).toBeVisible();
  return detalhe;
}

const fotoGrande = (detalhe: Locator) => detalhe.locator('.galeria img.detail__img');
const marcadores = (detalhe: Locator) => detalhe.getByRole('button', { name: /^Foto \d+ de \d+$/ });

test('C236: no computador, os pontinhos trocam a foto, esmaecendo; com reduzir movimento, na hora', async ({ page }) => {
  await comGaleria(page, 3, async ({ produto }) => {
    const detalhe = await abrirDetalhe(page);
    await expect(fotoGrande(detalhe)).toHaveAttribute('src', produto[0]!);
    await expect(fotoGrande(detalhe)).toHaveAttribute('alt', 'Torta inteira');
    await expect(marcadores(detalhe)).toHaveCount(3);
    // Pontinhos também no computador: nenhuma miniatura das fotos.
    await expect(detalhe.locator('.galeria__marcadores img')).toHaveCount(0);
    const ponto = (await marcadores(detalhe).first().boundingBox())!;
    expect(ponto.width).toBeLessThanOrEqual(32);
    // Os pontinhos ficam sobre a parte de baixo da foto, não embaixo dela.
    const foto = (await fotoGrande(detalhe).boundingBox())!;
    expect(ponto.y).toBeGreaterThan(foto.y + foto.height / 2);
    expect(ponto.y + ponto.height).toBeLessThanOrEqual(foto.y + foto.height);
    await expect(marcadores(detalhe).first()).toHaveAttribute('aria-current', 'true');

    await detalhe.getByRole('button', { name: 'Foto 3 de 3' }).click();
    await expect(fotoGrande(detalhe)).toHaveAttribute('src', produto[2]!);
    await expect(detalhe.getByRole('button', { name: 'Foto 3 de 3' })).toHaveAttribute('aria-current', 'true');
    await expect(marcadores(detalhe).first()).not.toHaveAttribute('aria-current', 'true');
    // Sem texto próprio, a foto leva o nome do produto.
    await expect(fotoGrande(detalhe)).toHaveAttribute('alt', 'Torta Baixa');
    const animacao = await fotoGrande(detalhe).evaluate((e) => getComputedStyle(e).animationDuration);
    expect(animacao).toBe('0.25s');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await detalhe.getByRole('button', { name: 'Foto 2 de 3' }).click();
    await expect(fotoGrande(detalhe)).toHaveAttribute('src', produto[1]!);
    expect(await fotoGrande(detalhe).evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  });
});

test.describe('no celular', () => {
  // Celular com toque.
  test.use({ viewport: devices['Pixel 7'].viewport, hasTouch: true, isMobile: true });

  test('C237: pontinhos sobre a foto; deslizar troca a foto', async ({ page }) => {
    await comGaleria(page, 3, async ({ produto }) => {
      const detalhe = await abrirDetalhe(page);
      await expect(marcadores(detalhe)).toHaveCount(3);
      await expect(detalhe.locator('.galeria__marcadores img')).toHaveCount(0);
      await expect(marcadores(detalhe).first()).toHaveAttribute('aria-current', 'true');

      const caixa = (await fotoGrande(detalhe).boundingBox())!;
      const meio = caixa.y + caixa.height / 2;
      const deslizar = async (de: number, para: number) => {
        await page.mouse.move(caixa.x + caixa.width * de, meio);
        await page.mouse.down();
        await page.mouse.move(caixa.x + caixa.width * para, meio, { steps: 8 });
        await page.mouse.up();
      };
      await deslizar(0.8, 0.2);
      await expect(fotoGrande(detalhe)).toHaveAttribute('src', produto[1]!);
      await expect(marcadores(detalhe).nth(1)).toHaveAttribute('aria-current', 'true');
      await deslizar(0.2, 0.8);
      await expect(fotoGrande(detalhe)).toHaveAttribute('src', produto[0]!);
      // Na primeira, deslizar para a direita não sai dela.
      await deslizar(0.2, 0.8);
      await expect(fotoGrande(detalhe)).toHaveAttribute('src', produto[0]!);
    });
  });
});

test('C238: a opção escolhida mostra as fotos dela; sem fotos, "Foto em breve"; desmarcar volta', async ({ page }) => {
  await comGaleria(page, 2, async ({ produto, opcao, comFoto, semFoto }) => {
    const detalhe = await abrirDetalhe(page);
    await detalhe.getByRole('button', { name: 'Foto 2 de 2' }).click();

    await detalhe.getByRole('button', { name: comFoto, exact: true }).click();
    // Começa da primeira foto da opção.
    await expect(fotoGrande(detalhe)).toHaveAttribute('src', opcao[0]!);
    await expect(marcadores(detalhe)).toHaveCount(2);
    await detalhe.getByRole('button', { name: 'Foto 2 de 2' }).click();
    await expect(fotoGrande(detalhe)).toHaveAttribute('src', opcao[1]!);

    await detalhe.getByRole('button', { name: semFoto, exact: true }).click();
    await expect(detalhe.getByRole('img', { name: 'Foto em breve' })).toBeVisible();
    await expect(fotoGrande(detalhe)).toHaveCount(0);
    await expect(marcadores(detalhe)).toHaveCount(0);

    await detalhe.getByRole('button', { name: semFoto, exact: true }).click();
    await expect(fotoGrande(detalhe)).toHaveAttribute('src', produto[0]!);
    await expect(marcadores(detalhe)).toHaveCount(2);
  });
});

test('C239: com uma foto só, sem pontinhos', async ({ page }) => {
  await comGaleria(page, 1, async ({ produto }) => {
    const detalhe = await abrirDetalhe(page);
    await expect(fotoGrande(detalhe)).toHaveAttribute('src', produto[0]!);
    await expect(marcadores(detalhe)).toHaveCount(0);
  });
});

test('C239: com 3 fotos, o card do cardápio mostra só a principal', async ({ page }) => {
  await comGaleria(page, 3, async ({ produto }) => {
    await page.goto('/#tortas');
    const card = page.locator('.mcard').filter({ hasText: 'Torta Baixa' }).first();
    await expect(card.locator('img')).toHaveCount(1);
    await expect(card.locator('img')).toHaveAttribute('src', produto[0]!);
  });
});
