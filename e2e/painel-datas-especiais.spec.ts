// Datas especiais em linhas, cada uma com a sua tela (RF96; C205).
import { expect, test, type Page } from '@playwright/test';
import { diaBrasilia, entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

test('C205: a lista mostra o resumo e o lápis; a tela da data tem o seletor de horário e as ações no fim', async ({ page }) => {
  const data = diaBrasilia(45);
  await entrarNoPainel(page, '#agenda/especiais');
  try {
    // Nova data: tela própria, vazia, com Cadastrar e sem Remover.
    await conteudo(page).getByRole('link', { name: 'Nova data especial' }).click();
    await expect(page).toHaveURL(/#agenda\/especiais\/nova$/);
    await expect(conteudo(page).getByRole('link', { name: 'Voltar para Datas especiais' })).toBeVisible();
    await expect(conteudo(page).getByRole('button', { name: 'Remover data especial' })).toHaveCount(0);
    await page.locator('#es-data').fill(data);
    await page.locator('#es-nome').fill('Data C205');
    // O horário é um seletor segmentado.
    const combinar = conteudo(page).getByRole('button', { name: 'A combinar' });
    const cliente = conteudo(page).getByRole('button', { name: 'Cliente escolhe' });
    await expect(combinar).toHaveAttribute('aria-pressed', 'true');
    await cliente.click();
    await expect(cliente).toHaveAttribute('aria-pressed', 'true');
    // As explicações ficam no "?".
    await expect(conteudo(page).getByRole('button', { name: 'Sobre: Encomendas até (opcional)' })).toBeVisible();
    await conteudo(page).getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page).toHaveURL(/#agenda\/especiais$/);
    await expect(conteudo(page).getByText('Data especial cadastrada.')).toBeVisible();

    // Na lista: resumo e lápis, sem os textos Editar e Remover.
    const linha = conteudo(page).getByRole('listitem').filter({ hasText: 'Data C205' });
    await expect(linha).toContainText('o cliente escolhe o horário');
    await expect(conteudo(page).getByRole('button', { name: /^(Editar|Remover)/ })).toHaveCount(0);
    await linha.getByRole('link', { name: `Editar ${br(data)}` }).click();
    await expect(page).toHaveURL(new RegExp(`#agenda/especiais/${data}$`));

    // Ações no fim, na ordem; remover pede confirmação.
    const salvar = conteudo(page).getByRole('button', { name: 'Salvar', exact: true });
    const cancelar = conteudo(page).getByRole('button', { name: 'Cancelar', exact: true });
    const remover = conteudo(page).getByRole('button', { name: 'Remover data especial' });
    const y = async (l: typeof salvar) => (await l.boundingBox())!.y;
    expect(await y(cancelar)).toBeGreaterThan(await y(salvar));
    expect(await y(remover)).toBeGreaterThan(await y(cancelar));
    page.once('dialog', (d) => void d.accept());
    await remover.click();
    await expect(page).toHaveURL(/#agenda\/especiais$/);
    await expect(conteudo(page).getByText('Data especial removida.')).toBeVisible();
    await expect(conteudo(page).getByRole('listitem').filter({ hasText: 'Data C205' })).toHaveCount(0);
  } finally {
    await page.request.delete(`/api/painel/agenda/datas-especiais/${data}`, { data: {} });
  }
});

test('C205: em Datas sem retirada, remover é o ícone vermelho da linha', async ({ page }) => {
  const data = diaBrasilia(46);
  await entrarNoPainel(page, '#agenda/bloqueadas');
  await page.request.post('/api/painel/agenda/datas-bloqueadas', { data: { date: data, reason: 'C205' } });
  try {
    await page.reload();
    const botao = conteudo(page).getByRole('button', { name: `Desbloquear ${br(data)}` });
    await expect(botao).toHaveClass(/remover/);
    await botao.click();
    await expect(conteudo(page).getByText('Data desbloqueada.')).toBeVisible();
  } finally {
    await page.request.delete(`/api/painel/agenda/datas-bloqueadas/${data}`, { data: {} });
  }
});
