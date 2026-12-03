// Categorias em linhas limpas, cada uma com a sua tela (RF93; C202): resumo e lápis na lista,
// setas só no modo Ordenar; a tela da categoria tem os dados, as seções e as ações no fim.
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

const BASE = '/api/painel/catalogo';
const NOME = 'Cardápio C202';
const conteudo = (page: Page) => page.locator('.painel__main');
const linha = (page: Page, nome: string) =>
  conteudo(page).getByRole('listitem').filter({ has: page.getByText(nome, { exact: true }) });

type Categoria = { id: number; name: string; position?: number };
const categorias = async (page: Page): Promise<Categoria[]> => (await page.request.get(`${BASE}/categorias`)).json();

test('C202: a lista mostra o resumo e o lápis; Ordenar mostra as setas', async ({ page }) => {
  await entrarNoPainel(page, '#categorias');
  const salgados = linha(page, 'Salgados');
  await expect(salgados).toContainText(/\d+ produtos/);
  await expect(salgados.getByRole('link', { name: 'Editar Salgados' })).toBeVisible();
  // Nada de setas, Seções ou Excluir na linha.
  await expect(conteudo(page).getByRole('button', { name: /^(Subir|Descer) / })).toHaveCount(0);
  await expect(conteudo(page).getByRole('button', { name: /^Seções de|^Excluir/ })).toHaveCount(0);
  await expect(conteudo(page).getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);

  const antes = (await categorias(page)).map((c) => c.name);
  await conteudo(page).getByRole('button', { name: 'Ordenar' }).click();
  await expect(conteudo(page).getByRole('link', { name: /^Editar / })).toHaveCount(0);
  await linha(page, antes[0]!).getByRole('button', { name: `Descer ${antes[0]}` }).click();
  await expect.poll(async () => (await categorias(page)).map((c) => c.name)[1]).toBe(antes[0]);
  await linha(page, antes[0]!).getByRole('button', { name: `Subir ${antes[0]}` }).click();
  await expect.poll(async () => (await categorias(page)).map((c) => c.name)).toEqual(antes);
  await conteudo(page).getByRole('button', { name: 'Concluir' }).click();
  await expect(salgados.getByRole('link', { name: 'Editar Salgados' })).toBeVisible();
});

test('C202: criar, editar com seções e excluir, cada coisa na tela da categoria', async ({ page }) => {
  await entrarNoPainel(page, '#categorias');
  try {
    // Nova categoria abre a tela vazia, com Criar categoria e sem Excluir.
    await conteudo(page).getByRole('link', { name: 'Nova categoria' }).click();
    await expect(page).toHaveURL(/#categorias\/nova$/);
    await expect(conteudo(page).getByRole('link', { name: 'Voltar para Categorias' })).toBeVisible();
    await expect(conteudo(page).getByRole('button', { name: 'Excluir categoria' })).toHaveCount(0);
    await conteudo(page).getByLabel('Nome da aba').fill(NOME);
    await conteudo(page).getByRole('button', { name: 'Criar categoria' }).click();
    await expect(page).toHaveURL(/#categorias$/);
    await expect(conteudo(page).getByText(`Categoria "${NOME}" criada.`)).toBeVisible();

    // O lápis abre a tela dela; as seções ficam ali.
    await linha(page, NOME).getByRole('link', { name: `Editar ${NOME}` }).click();
    await expect(page).toHaveURL(/#categorias\/\d+$/);
    await expect(conteudo(page).getByRole('heading', { name: NOME, level: 2 })).toBeVisible();
    const nova = conteudo(page).getByLabel(`Nova seção em ${NOME}`);
    for (const s of ['Fritos', 'Assados']) {
      await nova.fill(s);
      await conteudo(page).getByRole('button', { name: 'Incluir seção' }).click();
      await expect(conteudo(page).getByRole('list', { name: `Seções de ${NOME}` })).toContainText(s);
    }
    await conteudo(page).getByRole('button', { name: 'Subir seção Assados' }).click();
    await expect(conteudo(page).getByRole('list', { name: `Seções de ${NOME}` }).locator('.secao__nome')).toHaveText([
      'Assados',
      'Fritos',
    ]);

    // Ações no fim da tela, na ordem.
    const salvar = conteudo(page).getByRole('button', { name: 'Salvar', exact: true });
    const cancelar = conteudo(page).getByRole('button', { name: 'Cancelar', exact: true });
    const excluir = conteudo(page).getByRole('button', { name: 'Excluir categoria' });
    const y = async (l: typeof salvar) => (await l.boundingBox())!.y;
    const ultimaSecao = conteudo(page).getByRole('button', { name: /^Excluir seção/ }).last();
    expect(await y(salvar)).toBeGreaterThan(await y(ultimaSecao));
    expect(await y(cancelar)).toBeGreaterThan(await y(salvar));
    expect(await y(excluir)).toBeGreaterThan(await y(cancelar));

    // Salvar volta para a lista, com o resumo das seções.
    await conteudo(page).getByLabel('Frase (aparece na entrada e no topo do cardápio)').fill('Frase C202');
    await salvar.click();
    await expect(page).toHaveURL(/#categorias$/);
    await expect(linha(page, NOME)).toContainText('2 seções');

    // Excluir fica na tela da categoria, com a confirmação de antes.
    await linha(page, NOME).getByRole('link', { name: `Editar ${NOME}` }).click();
    page.once('dialog', (d) => void d.accept());
    await conteudo(page).getByRole('button', { name: 'Excluir categoria' }).click();
    await expect(page).toHaveURL(/#categorias$/);
    await expect(conteudo(page).getByText(`Categoria ${NOME} excluída.`)).toBeVisible();
    await expect(linha(page, NOME)).toHaveCount(0);
  } finally {
    const sobrou = (await categorias(page)).find((c) => c.name === NOME);
    if (sobrou) await page.request.delete(`${BASE}/categorias/${sobrou.id}`, { data: {} });
  }
});
