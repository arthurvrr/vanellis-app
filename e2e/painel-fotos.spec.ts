// Várias fotos por produto e por opção no painel (RF76, RN86; C229–C233). A Torta Baixa tem o grupo
// Sabor, que troca a foto. Cada teste devolve o produto como estava.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { editarPelaLista, entrarNoPainel } from './ajuda';

// Foto PNG de 1x1 pixel, suficiente para o servidor aceitar e converter.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
type Foto = { url: string; alt: string | null };
type Cadastro = { photos: Foto[]; groups: { name: string; controlsImage: boolean; options: { name: string; photos: Foto[] }[] }[] };

async function comTorta(page: Page, ajustar: (c: Cadastro) => Cadastro, corpo: (id: number) => Promise<void>) {
  await entrarNoPainel(page, '#produtos/lista');
  const api = page.request;
  const lista = await (await api.get('/api/painel/catalogo/produtos')).json();
  const id = lista.find((p: { name: string }) => p.name === 'Torta Baixa').id as number;
  const original = (await (await api.get(`/api/painel/catalogo/produtos/${id}/cadastro`)).json()) as Cadastro;
  try {
    expect((await api.put(`/api/painel/catalogo/produtos/${id}`, { data: ajustar(structuredClone(original)) })).ok()).toBe(true);
    await editarPelaLista(page, 'Torta Baixa');
    await corpo(id);
  } finally {
    await api.put(`/api/painel/catalogo/produtos/${id}`, { data: original });
  }
}

async function enviar(page: Page, rotulo: string) {
  await page.getByLabel(rotulo).setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByText('Enviando…')).toHaveCount(0);
}

/** Arrasta com o mouse uma foto até o lugar de outra (C230, C235). */
async function arrastar(page: Page, de: Locator, para: Locator) {
  const a = (await de.boundingBox())!;
  const b = (await para.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
  await page.mouse.up();
}

const fotosDoProduto = (page: Page) => page.getByRole('list', { name: 'Fotos de Torta Baixa' }).locator('img');
const srcs = (page: Page) => fotosDoProduto(page).evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src')));

test('C229–C232: até 5 fotos no produto, reordenar, texto de cada uma e tirar a principal', async ({ page }) => {
  await comTorta(page, (c) => ({ ...c, photos: [] }), async (id) => {
    for (let i = 0; i < 5; i++) await enviar(page, 'Adicionar foto de Torta Baixa');
    await expect(fotosDoProduto(page)).toHaveCount(5);
    // C229: no máximo, o envio some e a dica diz o limite.
    await expect(page.getByLabel('Adicionar foto de Torta Baixa')).toHaveCount(0);
    await expect(page.getByText('Máximo de 5 fotos.')).toBeVisible();
    const lista = page.getByRole('list', { name: 'Fotos de Torta Baixa' });
    await expect(lista.getByRole('listitem').first().getByText('Principal')).toBeVisible();
    await expect(lista.getByText('Principal')).toHaveCount(1);

    // C230: a terceira, arrastada até o primeiro lugar, vira a principal.
    const antes = await srcs(page);
    await arrastar(page, page.getByRole('button', { name: 'Foto 3', exact: true }), page.getByRole('button', { name: 'Foto 1', exact: true }));
    expect(await srcs(page)).toEqual([antes[2], antes[0], antes[1], antes[3], antes[4]]);

    // C231: cada foto com o seu texto alternativo.
    await page.getByLabel('Texto alternativo da foto 1').fill('Torta inteira');
    await page.getByLabel('Texto alternativo da foto 2').fill('Fatia');

    // C232: tirar a principal deixa a seguinte como principal, e o envio volta.
    await page.getByRole('button', { name: 'Tirar a foto 1' }).click();
    expect(await srcs(page)).toEqual([antes[0], antes[1], antes[3], antes[4]]);
    await expect(page.getByLabel('Texto alternativo da foto 1')).toHaveValue('Fatia');
    await expect(page.getByLabel('Adicionar foto de Torta Baixa')).toHaveCount(1);

    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Torta Baixa salvo.')).toBeVisible();
    const salvo = (await (await page.request.get(`/api/painel/catalogo/produtos/${id}/cadastro`)).json()) as Cadastro;
    expect(salvo.photos).toEqual([
      { url: antes[0], alt: 'Fatia' },
      { url: antes[1], alt: null },
      { url: antes[3], alt: null },
      { url: antes[4], alt: null },
    ]);
  });
});

test('C233: a opção que troca a foto guarda até 3 fotos; a miniatura da linha é a principal', async ({ page }) => {
  let opcao = '';
  await comTorta(
    page,
    (c) => {
      const sabor = c.groups.find((g) => g.controlsImage)!;
      opcao = sabor.options[0]!.name;
      sabor.options[0]!.photos = [];
      return c;
    },
    async (id) => {
      const fotosDaOpcao = page.getByRole('list', { name: `Fotos de ${opcao}` });
      // Sem foto, a miniatura envia a primeira; só então aparecem as outras fotos.
      await expect(page.getByRole('button', { name: new RegExp(`^Fotos de ${opcao}`) })).toHaveCount(0);
      const linha = page.locator('.opcao').filter({ has: page.locator(`input[value="${opcao}"]`) });
      await linha.getByLabel('Foto da opção').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
      await expect(page.getByText('Enviando…')).toHaveCount(0);
      const abrir = page.getByRole('button', { name: `Fotos de ${opcao} (1/3)` });
      await abrir.click();
      await expect(fotosDaOpcao.locator('img')).toHaveCount(1);
      await enviar(page, `Adicionar foto de ${opcao}`);
      await enviar(page, `Adicionar foto de ${opcao}`);
      await expect(fotosDaOpcao.locator('img')).toHaveCount(3);
      await expect(page.getByLabel(`Adicionar foto de ${opcao}`)).toHaveCount(0);
      await expect(page.getByRole('button', { name: `Fotos de ${opcao} (3/3)` })).toBeVisible();

      // A miniatura da linha mostra a principal, também depois de reordenar.
      await arrastar(page, fotosDaOpcao.getByRole('button', { name: 'Foto 2', exact: true }), fotosDaOpcao.getByRole('button', { name: 'Foto 1', exact: true }));
      const principal = await fotosDaOpcao.locator('img').first().getAttribute('src');
      await expect(linha.locator('.foto-mini img')).toHaveAttribute('src', principal!);

      await page.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(page.getByText('Torta Baixa salvo.')).toBeVisible();
      const salvo = (await (await page.request.get(`/api/painel/catalogo/produtos/${id}/cadastro`)).json()) as Cadastro;
      const fotos = salvo.groups.find((g) => g.controlsImage)!.options[0]!.photos;
      expect(fotos).toHaveLength(3);
      expect(fotos[0]!.url).toBe(principal);
    },
  );
});

test('C235: sem botões embaixo da foto; × no canto, arrastar e teclado mudam o lugar', async ({ page }) => {
  await comTorta(page, (c) => ({ ...c, photos: [] }), async () => {
    for (let i = 0; i < 3; i++) await enviar(page, 'Adicionar foto de Torta Baixa');
    const lista = page.getByRole('list', { name: 'Fotos de Torta Baixa' });
    // Embaixo de cada foto, só o texto alternativo: nada de setas.
    await expect(lista.getByRole('button', { name: /^Mover/ })).toHaveCount(0);
    // O × fica no canto de cima da foto, dentro dela.
    const foto = (await lista.getByRole('button', { name: 'Foto 1', exact: true }).boundingBox())!;
    const tirar = (await lista.getByRole('button', { name: 'Tirar a foto 1' }).boundingBox())!;
    expect(tirar.y).toBeLessThan(foto.y + foto.height / 3);
    expect(tirar.x).toBeGreaterThan(foto.x + foto.width / 2);

    const antes = await srcs(page);
    // Arrastar a última até o primeiro lugar: vira a principal, e o selo vai com ela.
    await arrastar(page, lista.getByRole('button', { name: 'Foto 3', exact: true }), lista.getByRole('button', { name: 'Foto 1', exact: true }));
    expect(await srcs(page)).toEqual([antes[2], antes[0], antes[1]]);
    await expect(lista.getByRole('listitem').first().getByText('Principal')).toBeVisible();
    await expect(lista.getByText('Principal')).toHaveCount(1);

    // Pelo teclado: com a foto em foco, → a leva uma casa para a direita e o foco fica nela.
    await lista.getByRole('button', { name: 'Foto 1', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    expect(await srcs(page)).toEqual([antes[0], antes[2], antes[1]]);
    await expect(lista.getByRole('button', { name: 'Foto 2', exact: true })).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    expect(await srcs(page)).toEqual([antes[2], antes[0], antes[1]]);

    // Um toque sem arrastar não muda nada.
    await lista.getByRole('button', { name: 'Foto 2', exact: true }).click();
    expect(await srcs(page)).toEqual([antes[2], antes[0], antes[1]]);
  });
});
