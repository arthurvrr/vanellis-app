// Lista de produtos em linhas limpas (RF89; C198): foto, nome e selos, interruptor Disponível e
// ícone de editar; setas só no modo Ordenar; Excluir no fim do editor do produto.
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');
const linha = (page: Page, nome: string) =>
  conteudo(page).getByRole('listitem').filter({ has: page.getByText(nome, { exact: true }) });

type Produto = { id: number; name: string; available: boolean; posicoes: Record<string, number>; categoryIds: number[] };
const produtos = async (page: Page): Promise<Produto[]> =>
  (await page.request.get('/api/painel/catalogo/produtos')).json();
const produto = async (page: Page, nome: string) => (await produtos(page)).find((p) => p.name === nome)!;

test('C198: a lista mostra só o essencial e cada ação no lugar dela', async ({ page }) => {
  await entrarNoPainel(page, '#produtos');
  const coxinha = linha(page, 'Coxinha');
  await expect(coxinha.getByRole('switch', { name: 'Coxinha disponível' })).toBeChecked();
  await expect(coxinha.getByRole('link', { name: 'Editar Coxinha' })).toBeVisible();

  // Nada de setas, excluir ou filtro de PDV na lista.
  await expect(conteudo(page).getByRole('button', { name: /^(Subir|Descer) / })).toHaveCount(0);
  await expect(conteudo(page).getByRole('button', { name: 'Excluir' })).toHaveCount(0);
  await expect(conteudo(page).getByRole('switch', { name: /sem código PDV/ })).toHaveCount(0);

  // O interruptor vale na hora.
  try {
    await coxinha.getByRole('switch', { name: 'Coxinha disponível' }).click();
    await expect(coxinha.getByRole('switch', { name: 'Coxinha disponível' })).not.toBeChecked();
    expect((await produto(page, 'Coxinha')).available).toBe(false);
  } finally {
    const p = await produto(page, 'Coxinha');
    if (!p.available) await page.request.put(`/api/painel/catalogo/produtos/${p.id}/disponivel`, { data: { available: true } });
  }

  // Ordenar troca os interruptores por setas simples, até Concluir.
  await page.reload();
  await expect(page.getByRole('combobox', { name: /Buscar/ })).toBeVisible();
  await conteudo(page).getByRole('button', { name: 'Ordenar' }).click();
  await expect(conteudo(page).getByRole('switch')).toHaveCount(0);
  const antes = await produto(page, 'Coxinha');
  const cat = String(antes.categoryIds[0]);
  await linha(page, 'Coxinha').getByRole('button', { name: 'Descer Coxinha' }).click();
  await expect.poll(async () => (await produto(page, 'Coxinha')).posicoes[cat]).toBeGreaterThan(antes.posicoes[cat]!);
  await linha(page, 'Coxinha').getByRole('button', { name: 'Subir Coxinha' }).click();
  await expect.poll(async () => (await produto(page, 'Coxinha')).posicoes[cat]).toBe(antes.posicoes[cat]);
  await conteudo(page).getByRole('button', { name: 'Concluir' }).click();
  await expect(conteudo(page).getByRole('button', { name: /^(Subir|Descer) / })).toHaveCount(0);
  await expect(linha(page, 'Coxinha').getByRole('switch')).toBeVisible();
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
    await expect(page).toHaveURL(/#produtos$/);
    await expect(conteudo(page).getByRole('status')).toContainText('excluído');
    expect((await produtos(page)).some((p) => p.id === id)).toBe(false);
  } finally {
    await page.request.delete(`/api/painel/catalogo/produtos/${id}`, { data: {} });
  }
});
