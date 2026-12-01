// Barra lateral do painel (RF79, RN90; C179–C183): o topo fica só com a busca, e telas, avisos,
// aparência, usuário e Sair vão para a barra lateral. O servidor dos testes lê e2e/.backups:
// mudar a data do arquivo de lá simula um backup atrasado (como em avisos.spec.ts).
import { mkdir, utimes, writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

const ARQUIVO = 'e2e/.backups/vanellis-e2e.sql.gz';

async function backupHa(horas: number) {
  await mkdir('e2e/.backups', { recursive: true });
  await writeFile(ARQUIVO, 'x');
  const t = new Date(Date.now() - horas * 3_600_000);
  await utimes(ARQUIVO, t, t);
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu do painel' });
const avisos = (page: Page) => menu(page).getByRole('link', { name: /^Avisos/ });

test.afterEach(async ({ page }) => {
  await backupHa(0);
  await page.request.put('/api/painel/status', { data: { pricesHidden: false } });
});

test('C179: o topo tem só a busca, sem barra de outra cor', async ({ page }) => {
  await entrarNoPainel(page);
  const topo = page.getByRole('banner');
  await expect(topo.getByRole('combobox', { name: /Buscar/ })).toBeVisible();
  await expect(topo.getByRole('button')).toHaveCount(0);
  await expect(topo.getByRole('link')).toHaveCount(0);
  await expect(topo.getByText('e2e')).toHaveCount(0);
  // O topo não tem fundo próprio: deixa ver o fundo da página.
  expect(await topo.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');

  await expect(menu(page).getByRole('button', { name: 'Sair' })).toBeVisible();
  await expect(avisos(page)).toBeVisible();
  await expect(menu(page).getByRole('radiogroup', { name: 'Aparência' })).toBeVisible();
});

test('C180: as telas ficam em grupos, e a aberta mostra os subitens', async ({ page }) => {
  await entrarNoPainel(page, '#agenda');
  await expect(menu(page).getByText('Painel', { exact: true })).toBeVisible();
  const grupos: [string, (string | RegExp)[]][] = [
    ['Geral', ['Início', /^Avisos/]],
    ['Loja', ['Produtos', 'Agenda']],
    ['Sistema', ['Configurações']],
  ];
  for (const [grupo, telas] of grupos) {
    const g = menu(page).getByRole('group', { name: grupo });
    for (const tela of telas) await expect(g.getByRole('link', { name: tela, exact: typeof tela === 'string' })).toBeVisible();
  }
  // A Agenda está aberta: marcada, com os subitens dela; os da Configurações ficam fechados.
  const loja = menu(page).getByRole('group', { name: 'Loja' });
  await expect(loja.getByRole('link', { name: 'Datas especiais' })).toBeVisible();
  await expect(menu(page).getByRole('link', { name: 'Mensagem do pedido' })).toHaveCount(0);
  await expect(page.locator('.sidebar__sec--on')).toContainText('Agenda');
});

/** Marca como vistos os problemas de sistema já resolvidos, que seguem no contador até o Ciente (RN72). */
async function cienteEmTudo(page: Page) {
  await page.goto('/painel/#avisos');
  // Já estando em #avisos, o goto não recarrega: o reload traz os avisos de agora.
  await page.reload();
  const pendente = page
    .getByRole('region', { name: 'Histórico' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: 'Ciente' }) });
  await expect(page.getByRole('region', { name: 'Histórico' })).toBeVisible();
  while (await pendente.count()) {
    const antes = await pendente.count();
    await pendente.first().getByRole('button', { name: 'Ciente' }).click();
    await expect(pendente).toHaveCount(antes - 1);
  }
}

test('C181: o número de avisos fica no item Avisos e fica vermelho com problema de sistema', async ({ page }) => {
  await page.request.put('/api/painel/status', { data: { pricesHidden: true } });
  await entrarNoPainel(page);
  // Começa sem problema de sistema: outro teste pode ter deixado um resolvido sem Ciente.
  await cienteEmTudo(page);
  await expect(avisos(page)).toHaveText(/\d+/);
  await expect(avisos(page)).not.toHaveAccessibleName(/problema de sistema/);

  await backupHa(30);
  await page.reload();
  await expect(avisos(page)).toHaveAccessibleName(/problema de sistema/);
  await avisos(page).click();
  await expect(page).toHaveURL(/#avisos$/);
  await expect(page.getByRole('region', { name: 'Agora' }).getByText('Backup do banco atrasado')).toBeVisible();

  // Desfaz: backup em dia e o problema marcado como visto, para não pesar nos outros testes.
  await backupHa(0);
  await cienteEmTudo(page);
  await expect(avisos(page)).not.toHaveAccessibleName(/problema de sistema/);
});

test('C182: o usuário, com o papel, e o Sair ficam no fim da barra', async ({ page }) => {
  await entrarNoPainel(page);
  const sessao = menu(page).getByRole('group', { name: 'Sessão' });
  await expect(sessao).toContainText('e2e');
  await expect(sessao).toContainText('Superusuário');
  await sessao.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
});

test('C183: no celular, o topo tem o menu e a busca, e a barra abre por cima da tela', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.request.put('/api/painel/status', { data: { pricesHidden: true } });
  await entrarNoPainel(page);
  const topo = page.getByRole('banner');
  const abrir = topo.getByRole('button', { name: /^Abrir menu/ });
  await expect(abrir).toHaveAccessibleName(/há avisos/);
  await expect(topo.getByRole('combobox', { name: /Buscar/ })).toBeVisible();
  await expect(menu(page)).toBeHidden();

  await abrir.click();
  await expect(menu(page)).toBeVisible();
  await expect(menu(page).getByRole('button', { name: 'Sair' })).toBeVisible();
  await expect(menu(page).getByRole('radiogroup', { name: 'Aparência' })).toBeVisible();
  // Tocar fora da barra fecha.
  await page.mouse.click(380, 400);
  await expect(menu(page)).toBeHidden();

  await abrir.click();
  await menu(page).getByRole('link', { name: 'Agenda' }).click();
  await expect(page).toHaveURL(/#agenda$/);
  await expect(menu(page)).toBeHidden();
});
