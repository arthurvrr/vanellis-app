// Programar mudança numa tela própria, no padrão das datas especiais (RF99; C208).
import { expect, test, type Page } from '@playwright/test';
import { diaBrasilia, entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const INICIO = diaBrasilia(70);

/** Tira a mudança que o teste criou, mesmo se ele falhar no meio. */
async function limpar(page: Page) {
  const agenda = await (await page.request.get('/api/painel/agenda')).json();
  for (const m of agenda.upcoming.filter((x: { validFrom: string }) => x.validFrom === INICIO))
    await page.request.delete(`/api/painel/agenda/mudancas/${m.id}`, { data: {} });
}

test.afterEach(async ({ page }) => limpar(page));

test('C208: programar mudança abre a própria tela, com as ações no fim', async ({ page }) => {
  await entrarNoPainel(page, '#agenda/mudancas');
  const main = conteudo(page);

  // A explicação fica no "?"; a ação fica no cabeçalho.
  await expect(main.getByRole('button', { name: 'Sobre: Próximas mudanças' })).toBeVisible();
  await expect(main.getByText('Um horário novo a partir de uma data')).toBeHidden();
  await main.getByRole('link', { name: 'Nova mudança' }).click();

  // Tela própria, com o horário em vigor já preenchido.
  await expect(page).toHaveURL(/#agenda\/mudancas\/nova$/);
  await expect(main.getByRole('heading', { name: 'Nova mudança', level: 2 })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Voltar para Próximas mudanças' })).toBeVisible();
  await expect(main.getByRole('button', { name: /^Remover o horário/ }).first()).toBeVisible();

  // Ações no fim: Programar e, abaixo, Cancelar, como botões (não link de texto).
  const programar = main.getByRole('button', { name: 'Programar', exact: true });
  const cancelar = main.getByRole('button', { name: 'Cancelar', exact: true });
  const y = async (l: typeof programar) => (await l.boundingBox())!.y;
  expect(await y(cancelar)).toBeGreaterThan(await y(programar));

  // Cancelar volta para a lista sem programar nada.
  await cancelar.click();
  await expect(page).toHaveURL(/#agenda\/mudancas$/);

  // Programa: volta para a lista, com o aviso e a linha nova, que se remove pelo ícone vermelho.
  await main.getByRole('link', { name: 'Nova mudança' }).click();
  await page.getByLabel('Começa em').fill(INICIO);
  await main.getByRole('button', { name: 'Programar', exact: true }).click();
  await expect(page).toHaveURL(/#agenda\/mudancas$/);
  await expect(main.getByText('Mudança programada.')).toBeVisible();
  const remover = main.getByRole('button', { name: `Remover a mudança a partir de ${br(INICIO)}` });
  await expect(remover).toHaveClass(/remover/);
  await remover.click();
  await expect(main.getByText('Mudança removida.')).toBeVisible();
  await expect(remover).toHaveCount(0);
});
