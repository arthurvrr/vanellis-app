// Lista de produtos que se expande e reúne os preços (RF97; C206).
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');
const linha = (page: Page, nome: string) =>
  conteudo(page).getByRole('listitem').filter({ has: page.getByRole('button', { name: new RegExp(`^${nome}`) }) });

type PrecoProduto = { id: number; name: string; price: number | null; options: { id: number; name: string; price: number }[] };
const precos = async (page: Page): Promise<PrecoProduto[]> =>
  ((await (await page.request.get('/api/painel/precos')).json()) as { produtos: PrecoProduto[] }[]).flatMap((c) => c.produtos);

test('C206: fechada, a linha mostra o preço; aberta, os controles com rótulo', async ({ page }) => {
  await entrarNoPainel(page, '#produtos/lista');
  const coxinha = linha(page, 'Coxinha');
  const abrir = coxinha.getByRole('button', { name: /^Coxinha/ });
  await expect(abrir).toHaveAttribute('aria-expanded', 'false');
  await expect(coxinha).toContainText('R$ 1,60/un');
  // Sem interruptor solto na lista fechada.
  await expect(conteudo(page).getByRole('switch')).toHaveCount(0);

  await abrir.click();
  await expect(abrir).toHaveAttribute('aria-expanded', 'true');
  await expect(coxinha.getByRole('switch', { name: 'Disponível no cardápio' })).toBeChecked();
  await expect(coxinha.getByRole('switch', { name: 'Ocultar o preço no site' })).not.toBeChecked();
  await expect(coxinha.getByLabel('Preço de Coxinha')).toHaveValue('1,60');
  const id = (await precos(page)).find((p) => p.name === 'Coxinha')!.id;
  await expect(coxinha.getByRole('link', { name: 'Editar Coxinha' })).toHaveAttribute('href', `#produto/${id}`);
  await expect(coxinha.getByRole('button', { name: 'Excluir Coxinha' })).toBeVisible();

  // Ocultar o preço vale na hora e aparece no selo.
  try {
    await coxinha.getByRole('switch', { name: 'Ocultar o preço no site' }).click();
    await expect(coxinha).toContainText('Preço oculto');
  } finally {
    await page.request.put(`/api/painel/catalogo/produtos/${id}/preco-oculto`, { data: { hidden: false } });
  }
});

test('C206: preços de vários produtos, inclusive de opções, salvos juntos pela barra', async ({ page }) => {
  await entrarNoPainel(page, '#produtos/lista');
  const antes = await precos(page);
  const coxinha = antes.find((p) => p.name === 'Coxinha')!;
  const mini = antes.find((p) => p.name === 'Mini Hambúrguer')!;
  const tradicional = mini.options.find((o) => o.name === 'Tradicional')!;
  try {
    await linha(page, 'Coxinha').getByRole('button', { name: /^Coxinha/ }).click();
    await linha(page, 'Mini Hambúrguer').getByRole('button', { name: /^Mini Hambúrguer/ }).click();
    await conteudo(page).getByLabel('Preço de Coxinha').fill('1,70');
    await conteudo(page).getByLabel('Mini Hambúrguer, Sabor Tradicional').fill('5,50');
    const barra = page.getByRole('region', { name: 'Alterações não salvas' });
    await expect(barra).toContainText('2 preços alterados');
    await barra.getByRole('button', { name: 'Salvar 2 alterações' }).click();
    await expect(conteudo(page).getByText('2 preços salvos')).toBeVisible();
    const depois = await precos(page);
    expect(depois.find((p) => p.id === coxinha.id)!.price).toBe(1.7);
    expect(depois.find((p) => p.id === mini.id)!.options.find((o) => o.id === tradicional.id)!.price).toBe(5.5);
  } finally {
    await page.request.put('/api/painel/precos', {
      data: { produtos: [{ id: coxinha.id, price: coxinha.price }], opcoes: [{ id: tradicional.id, price: tradicional.price }] },
    });
  }
});

test('C206: a tela Preços não existe mais; o endereço antigo leva à lista', async ({ page }) => {
  await entrarNoPainel(page, '#precos');
  await expect(conteudo(page).getByRole('heading', { name: /^Lista de produtos/, level: 2 })).toBeVisible();
  await expect(page.locator('.sidebar').getByRole('link', { name: 'Preços', exact: true })).toHaveCount(0);
});
