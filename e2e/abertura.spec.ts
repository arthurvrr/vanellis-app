// Foto de abertura das abas do cardápio (RF102, RN98; C241–C244). Cada teste devolve os cardápios
// Salgados e Doces como estavam. O caso sem nenhuma foto fica nos testes do shared (fotoDeAbertura).
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

const BASE = '/api/painel/catalogo';
type Categoria = { id: number; name: string; coverImageUrl: string | null; openingImageUrl: string | null };

// Fotos de cores diferentes: cada envio vira um endereço diferente.
async function enviarFoto(page: Page, cor: number): Promise<string> {
  const png = await page.evaluate((c) => {
    const canvas = document.createElement('canvas');
    canvas.width = 12;
    canvas.height = 4;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = `rgb(${c}, 90, ${255 - c})`;
    ctx.fillRect(0, 0, 12, 4);
    return canvas.toDataURL('image/png').split(',')[1]!;
  }, cor);
  const res = await page.request.post('/api/painel/imagens', {
    data: Buffer.from(png, 'base64'),
    headers: { 'content-type': 'image/png' },
  });
  return ((await res.json()) as { url: string }).url;
}

/** Roda `corpo` com os cardápios do painel e, no fim, devolve capa e abertura de cada um. */
async function comCardapios(page: Page, corpo: (cats: Map<string, Categoria>) => Promise<void>) {
  await entrarNoPainel(page);
  const lista = (await (await page.request.get(`${BASE}/categorias`)).json()) as Categoria[];
  try {
    await corpo(new Map(lista.map((c) => [c.name, c])));
  } finally {
    for (const c of lista) {
      await page.request.put(`${BASE}/categorias/${c.id}`, {
        data: { coverImageUrl: c.coverImageUrl, openingImageUrl: c.openingImageUrl },
      });
    }
  }
}

const mudar = async (page: Page, c: Categoria, dados: Partial<Categoria>) =>
  expect((await page.request.put(`${BASE}/categorias/${c.id}`, { data: dados })).ok()).toBe(true);
const abertura = (page: Page) => page.locator('.abertura__img');

test('C241: a aba abre com a foto de abertura, larga, acima do nome, e não com a capa', async ({ page }) => {
  await comCardapios(page, async (cats) => {
    const [capa, foto] = [await enviarFoto(page, 40), await enviarFoto(page, 200)];
    await mudar(page, cats.get('Salgados')!, { coverImageUrl: capa, openingImageUrl: foto });
    await page.goto('/#salgados');
    await expect(abertura(page)).toHaveAttribute('src', foto);
    const img = (await abertura(page).boundingBox())!;
    const titulo = (await page.getByRole('heading', { name: 'Salgados', level: 2 }).boundingBox())!;
    expect(img.y + img.height).toBeLessThanOrEqual(titulo.y);
    // Larga: bem mais larga do que alta.
    expect(img.width).toBeGreaterThan(img.height * 2);
  });
});

test('C242: sem abertura, vale a capa; sem capa, a foto do primeiro produto', async ({ page }) => {
  await comCardapios(page, async (cats) => {
    const capa = await enviarFoto(page, 120);
    await mudar(page, cats.get('Salgados')!, { coverImageUrl: capa, openingImageUrl: null });
    await page.goto('/#salgados');
    await expect(abertura(page)).toHaveAttribute('src', capa);

    await mudar(page, cats.get('Salgados')!, { coverImageUrl: null, openingImageUrl: null });
    const site = await (await page.request.get('/api/catalogo')).json();
    const salgados = site.categorias.find((c: { slug: string }) => c.slug === 'salgados');
    const doCardapio = (salgados.productIds as number[]).map((id) => site.produtos.find((p: { id: number }) => p.id === id));
    const primeira = doCardapio.find((p: { imageUrl: string | null }) => p.imageUrl).imageUrl;
    await page.reload();
    await expect(abertura(page)).toHaveAttribute('src', primeira);
    // Nada de moldura "Foto em breve" na abertura.
    await expect(page.locator('.abertura').getByText('Foto em breve')).toHaveCount(0);
  });
});

test('C243: trocar de aba troca a foto esmaecendo; com reduzir movimento, na hora', async ({ page }) => {
  await comCardapios(page, async (cats) => {
    const [a, b] = [await enviarFoto(page, 10), await enviarFoto(page, 250)];
    await mudar(page, cats.get('Salgados')!, { openingImageUrl: a });
    await mudar(page, cats.get('Doces')!, { openingImageUrl: b });
    await page.goto('/#salgados');
    await expect(abertura(page)).toHaveAttribute('src', a);
    await page.getByRole('navigation', { name: 'Categorias do cardápio' }).getByRole('button', { name: 'Doces' }).click();
    await expect(abertura(page)).toHaveAttribute('src', b);
    expect(await abertura(page).evaluate((e) => getComputedStyle(e).animationDuration)).toBe('0.25s');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('navigation', { name: 'Categorias do cardápio' }).getByRole('button', { name: 'Salgados' }).click();
    await expect(abertura(page)).toHaveAttribute('src', a);
    expect(await abertura(page).evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  });
});

test('C244: no painel, a foto de abertura é separada da capa; enviar, salvar e tirar', async ({ page }) => {
  await comCardapios(page, async (cats) => {
    const salgados = cats.get('Salgados')!;
    const capa = await enviarFoto(page, 60);
    await mudar(page, salgados, { coverImageUrl: capa, openingImageUrl: null });
    await page.goto(`/painel/#categorias/${salgados.id}`);
    const conteudo = page.locator('.painel__main');
    await expect(conteudo.getByText('Foto de abertura (opcional)')).toBeVisible();
    await conteudo.getByRole('button', { name: 'Sobre: Foto de abertura' }).hover();
    await expect(page.getByText('Sem ela, a aba usa a foto de capa.')).toBeVisible();
    await page.mouse.move(0, 0);

    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    await conteudo.getByLabel('Foto de abertura', { exact: true }).setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
    await expect(conteudo.getByText('Enviando…')).toHaveCount(0);
    await conteudo.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(conteudo.getByText('Categoria salva.')).toBeVisible();
    const salva = ((await (await page.request.get(`${BASE}/categorias`)).json()) as Categoria[]).find((c) => c.id === salgados.id)!;
    expect(salva.openingImageUrl).toMatch(/^\/api\/imagens\/\d+$/);
    expect(salva.coverImageUrl).toBe(capa);
    await page.goto('/#salgados');
    await expect(abertura(page)).toHaveAttribute('src', salva.openingImageUrl!);

    await page.goto(`/painel/#categorias/${salgados.id}`);
    await conteudo.getByRole('button', { name: 'Tirar a foto de abertura' }).click();
    await conteudo.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(conteudo.getByText('Categoria salva.')).toBeVisible();
    await page.goto('/#salgados');
    await expect(abertura(page)).toHaveAttribute('src', capa);
    // A foto tirada saiu do banco.
    expect((await page.request.get(salva.openingImageUrl!)).status()).toBe(404);
  });
});
