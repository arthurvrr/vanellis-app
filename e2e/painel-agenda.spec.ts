// Horários sem retirada num bloco só (RF84; C191): as restrições de toda semana e os horários
// fechados por lotação num dia ficam juntos na Agenda, com um seletor para o formulário e um
// botão vermelho de remover em cada linha.
import { expect, test, type Page } from '@playwright/test';
import { diaBrasilia, entrarNoPainel } from './ajuda';

const DESCRICAO = 'E2E-191';
const DATA = diaBrasilia(60);
const br = (d: string) => d.split('-').reverse().join('/');

/** Tira o que o teste criou, mesmo se ele falhar no meio. */
async function limpar(page: Page) {
  const agenda = await (await page.request.get('/api/painel/agenda')).json();
  for (const r of agenda.restrictions.filter((x: { label: string | null }) => x.label === DESCRICAO))
    await page.request.delete(`/api/painel/agenda/restricoes/${r.id}`, { data: {} });
  for (const p of agenda.closedPeriods.filter((x: { date: string }) => x.date === DATA))
    await page.request.delete(`/api/painel/agenda/horarios-fechados/${p.id}`, { data: {} });
}

test.afterEach(async ({ page }) => limpar(page));

test('C191: horários sem retirada de toda semana e de um dia ficam num bloco só', async ({ page }) => {
  await entrarNoPainel(page, '#agenda');
  const bloco = page.getByRole('region', { name: 'Horários sem retirada' });
  await expect(bloco).toBeVisible();
  const quando = bloco.getByRole('group', { name: 'Quando vale' });

  // Toda semana: a regra de sempre, com dia, regra, horário e descrição.
  await quando.getByRole('button', { name: 'Toda semana' }).click();
  await expect(quando.getByRole('button', { name: 'Toda semana' })).toHaveAttribute('aria-pressed', 'true');
  await bloco.getByLabel('Dia').selectOption({ label: 'Domingo' });
  await bloco.getByLabel('Regra').selectOption({ label: 'Sem retirada das' });
  await bloco.getByLabel('Das', { exact: true }).fill('21:00');
  await bloco.getByLabel('Às', { exact: true }).fill('22:00');
  await bloco.getByLabel('Descrição (opcional)').fill(DESCRICAO);
  await bloco.getByRole('button', { name: 'Criar' }).click();
  const semana = bloco.getByRole('list', { name: 'Toda semana' });
  const regra = 'Domingo: sem retirada das 21h00 às 22h00 (E2E-191)';
  await expect(semana.getByRole('listitem').filter({ hasText: regra })).toBeVisible();

  // Num dia: data, das, às.
  await quando.getByRole('button', { name: 'Num dia' }).click();
  await expect(quando.getByRole('button', { name: 'Num dia' })).toHaveAttribute('aria-pressed', 'true');
  await expect(bloco.getByLabel('Descrição (opcional)')).toHaveCount(0);
  await bloco.getByLabel('Data').fill(DATA);
  await bloco.getByLabel('Das', { exact: true }).fill('09:00');
  await bloco.getByLabel('Às', { exact: true }).fill('11:00');
  await bloco.getByRole('button', { name: 'Fechar horário' }).click();
  const dia = bloco.getByRole('list', { name: 'Num dia' });
  await expect(dia.getByRole('listitem').filter({ hasText: br(DATA) })).toContainText('das 09h00 às 11h00');

  // Cada linha tem o botão vermelho de remover, com o nome da linha para o leitor de tela.
  const reabrir = dia.getByRole('button', { name: `Reabrir ${br(DATA)} das 09h00 às 11h00` });
  const remover = semana.getByRole('button', { name: `Remover ${regra}` });
  const perigo = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--p-perigo').trim(),
  );
  const rgb = (hex: string) =>
    `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
  await expect(reabrir).toHaveCSS('color', rgb(perigo));
  await expect(remover).toHaveCSS('color', rgb(perigo));
  await reabrir.click();
  await expect(bloco.getByText(br(DATA))).toHaveCount(0);
  await remover.click();
  await expect(bloco.getByText(DESCRICAO)).toHaveCount(0);

  // A barra lateral da Agenda tem um item só para os dois.
  const loja = page.locator('.sidebar').getByRole('group', { name: 'Loja' });
  await expect(loja.getByRole('link', { name: 'Horários sem retirada' })).toBeVisible();
  await expect(loja.getByRole('link', { name: 'Horários lotados' })).toHaveCount(0);
  await expect(loja.getByRole('link', { name: 'Restrições de retirada' })).toHaveCount(0);
});
