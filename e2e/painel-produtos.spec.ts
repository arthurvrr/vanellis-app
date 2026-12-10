// Lista de produtos em linhas limpas (RF89; C198): foto, nome e selos, interruptor Disponível e
// ícone de editar; setas só no modo Ordenar; Excluir no fim do editor do produto.
import { expect, test, type Page } from '@playwright/test';
import { abrirNaLista, entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');
const linha = (page: Page, nome: string) =>
  conteudo(page).getByRole('listitem').filter({ has: page.getByText(nome, { exact: true }) });

type Produto = { id: number; name: string; available: boolean; posicoes: Record<string, number>; categoryIds: number[] };
const produtos = async (page: Page): Promise<Produto[]> =>
  (await page.request.get('/api/painel/catalogo/produtos')).json();
const produto = async (page: Page, nome: string) => (await produtos(page)).find((p) => p.name === nome)!;

test('C198: a lista mostra só o essencial e cada ação no lugar dela', async ({ page }) => {
  await entrarNoPainel(page, '#produtos/lista');
  // Fechada, a linha não tem interruptor, setas, excluir nem filtro de PDV (RF89, RF97).
  await expect(conteudo(page).getByRole('switch')).toHaveCount(0);
  await expect(conteudo(page).getByRole('button', { name: /^(Subir|Descer) / })).toHaveCount(0);
  await expect(conteudo(page).getByRole('button', { name: /^Excluir/ })).toHaveCount(0);

  // Aberta, o interruptor tem rótulo e vale na hora; o cadastro completo fica ali.
  const coxinha = await abrirNaLista(page, 'Coxinha');
  await expect(coxinha.getByRole('link', { name: 'Editar Coxinha' })).toBeVisible();
  const disponivel = coxinha.getByRole('switch', { name: 'Disponível no cardápio' });
  await expect(disponivel).toBeChecked();
  try {
    await disponivel.click();
    await expect(disponivel).not.toBeChecked();
    expect((await produto(page, 'Coxinha')).available).toBe(false);
  } finally {
    const p = await produto(page, 'Coxinha');
    if (!p.available) await page.request.put(`/api/painel/catalogo/produtos/${p.id}/disponivel`, { data: { available: true } });
  }

  // Ordenar troca a seta de abrir por setas simples, até Concluir.
  await page.reload();
  await expect(page.getByRole('combobox', { name: /Buscar/ })).toBeVisible();
  await conteudo(page).getByRole('button', { name: 'Ordenar' }).click();
  await expect(conteudo(page).getByRole('button', { name: /^Coxinha/ })).toHaveCount(0);
  const antes = await produto(page, 'Coxinha');
  const cat = String(antes.categoryIds[0]);
  await linha(page, 'Coxinha').getByRole('button', { name: 'Descer Coxinha' }).click();
  await expect.poll(async () => (await produto(page, 'Coxinha')).posicoes[cat]).toBeGreaterThan(antes.posicoes[cat]!);
  await linha(page, 'Coxinha').getByRole('button', { name: 'Subir Coxinha' }).click();
  await expect.poll(async () => (await produto(page, 'Coxinha')).posicoes[cat]).toBe(antes.posicoes[cat]);
  await conteudo(page).getByRole('button', { name: 'Concluir' }).click();
  await expect(conteudo(page).getByRole('button', { name: /^(Subir|Descer) / })).toHaveCount(0);
  await expect(linha(page, 'Coxinha').getByRole('button', { name: /^Coxinha/ })).toBeVisible();
});

test('C198: excluir um produto fica no fim do editor dele', async ({ page }) => {
  await entrarNoPainel(page);
  const base = await produto(page, 'Coxinha');
  const { id } = await (await page.request.post(`/api/painel/catalogo/produtos/${base.id}/duplicar`, { data: {} })).json();
  const copia = (await produtos(page)).find((p) => p.id === id)!;
  try {
    // Direto pelo endereço: a cópia pode ter o mesmo nome do original.
    await page.goto(`/painel/#produto/${id}`);
    await expect(conteudo(page).getByRole('heading', { name: copia.name, level: 2 })).toBeVisible();
    page.once('dialog', (d) => void d.accept());
    await conteudo(page).getByRole('button', { name: 'Excluir produto' }).click();
    await expect(page).toHaveURL(/#produtos\/lista$/);
    await expect(conteudo(page).getByRole('status')).toContainText('excluído');
    expect((await produtos(page)).some((p) => p.id === id)).toBe(false);
  } finally {
    await page.request.delete(`/api/painel/catalogo/produtos/${id}`, { data: {} });
  }
});

test('C201: Produtos abre numa lista agrupada, e cada linha abre a sua tela', async ({ page }) => {
  await entrarNoPainel(page);
  await page.locator('.sidebar').getByRole('link', { name: 'Produtos', exact: true }).click();
  await expect(page).toHaveURL(/#produtos$/);
  await expect(conteudo(page).getByRole('heading', { name: 'Produtos', level: 2 })).toBeVisible();
  const total = (await produtos(page)).length;

  const catalogo = conteudo(page).getByRole('group', { name: 'Catálogo' });
  const edicao = conteudo(page).getByRole('group', { name: 'Edição' });
  await expect(catalogo.getByRole('link', { name: /^Lista de produtos/ })).toContainText(`${total} produtos`);
  await expect(catalogo.getByRole('link', { name: /^Categorias/ })).toContainText(/\d+ cardápios?/);
  await expect(edicao.getByRole('link', { name: /^Novo produto/ })).toBeVisible();
  // Os preços ficam na própria lista (RF97): não há mais a linha Preços.
  await expect(edicao.getByRole('link', { name: /^Preços/ })).toHaveCount(0);
  // Nenhum produto aparece antes de escolher a linha.
  await expect(conteudo(page).getByRole('switch')).toHaveCount(0);

  // Cada linha abre a sua tela e volta para Produtos.
  for (const [grupo, nomeDaLinha, url, titulo] of [
    [catalogo, /^Lista de produtos/, /#produtos\/lista$/, /^Lista de produtos/],
    [catalogo, /^Categorias/, /#categorias$/, /^Categorias/],
  ] as const) {
    await grupo.getByRole('link', { name: nomeDaLinha }).click();
    await expect(page).toHaveURL(url);
    await expect(conteudo(page).getByRole('heading', { name: titulo, level: 2 })).toBeVisible();
    await conteudo(page).getByRole('link', { name: 'Voltar para Produtos' }).click();
    await expect(page).toHaveURL(/#produtos$/);
  }

  // O editor de um produto volta para a lista, e não para o começo de Produtos.
  const coxinha = await produto(page, 'Coxinha');
  await page.goto(`/painel/#produto/${coxinha.id}`);
  await conteudo(page).getByRole('link', { name: 'Voltar para Lista de produtos' }).click();
  await expect(page).toHaveURL(/#produtos\/lista$/);

  // O endereço antigo dos sem código PDV leva à lista.
  await page.goto('/painel/#produtos-sem-pdv');
  await expect(conteudo(page).getByRole('heading', { name: /^Lista de produtos/, level: 2 })).toBeVisible();
});
