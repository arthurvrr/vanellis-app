// Início e Avisos em listas (RF95; C204).
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');

test.afterEach(async ({ page }) => {
  await page.request.put('/api/painel/status', { data: { ordersPaused: false, pricesHidden: false } });
});

test('C204: o Início mostra a loja primeiro e as pendências em linhas', async ({ page }) => {
  await entrarNoPainel(page, '#inicio');
  const loja = conteudo(page).getByRole('group', { name: 'Loja' });
  const pendencias = conteudo(page).getByRole('group', { name: 'Pendências' });
  // Loja vem antes das pendências.
  expect((await loja.boundingBox())!.y).toBeLessThan((await pendencias.boundingBox())!.y);

  // As explicações ficam no "?"; ligado, o efeito aparece escrito.
  await expect(conteudo(page).getByText('o cliente vê o cardápio mas não consegue enviar', { exact: false })).toBeHidden();
  await expect(loja.getByRole('button', { name: 'Sobre: Pausar pedidos' })).toBeVisible();
  await expect(loja.getByRole('button', { name: 'Sobre: Ocultar preços' })).toBeVisible();
  // O balão do "?" aparece inteiro, sem ser cortado pela borda do bloco (nas duas linhas).
  for (const nome of ['Pausar pedidos', 'Ocultar preços']) {
    await loja.getByRole('button', { name: `Sobre: ${nome}` }).hover();
    const balao = loja.getByRole('tooltip');
    await expect(balao).toBeVisible();
    // Nenhum ancestral que recorta o conteúdo (overflow diferente de visible) corta o balão.
    const inteiro = await balao.evaluate((el) => {
      const r = el.getBoundingClientRect();
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p);
        if (o.overflow === 'visible' && o.overflowY === 'visible') continue;
        const a = p.getBoundingClientRect();
        if (r.top < a.top - 1 || r.bottom > a.bottom + 1 || r.left < a.left - 1 || r.right > a.right + 1) return false;
      }
      return true;
    });
    expect(inteiro).toBe(true);
    await page.mouse.move(0, 0);
  }

  await loja.getByRole('switch', { name: 'Pausar pedidos' }).check();
  await expect(loja).toContainText('Pedidos pausados no site');

  // Pendências: Avisos com a contagem, que leva à tela; Revisões, que leva à frequência.
  const avisos = pendencias.getByRole('link', { name: /^Avisos/ });
  await expect(avisos).toContainText(/\d/);
  await expect(pendencias.getByRole('link', { name: /^Revisões/ })).toHaveAttribute('href', '#configuracoes/lembretes');
  // Sem os cartões antigos.
  await expect(conteudo(page).getByRole('link', { name: /Ver todos os avisos/ })).toHaveCount(0);
  await avisos.click();
  await expect(page).toHaveURL(/#avisos$/);
});

test('C204: na tela Avisos, cada aviso é uma linha com a gravidade escrita e a seta para resolver', async ({ page }) => {
  await entrarNoPainel(page, '#avisos');
  // Depois do login: a mudança precisa da sessão.
  await page.request.put('/api/painel/status', { data: { pricesHidden: true } });
  await page.reload();
  const agora = page.getByRole('region', { name: 'Agora' });
  const linha = agora.getByRole('listitem').filter({ hasText: 'Preços ocultos' });
  await expect(linha).toContainText(/Problema de sistema|Pede ação|Informação/);
  await expect(linha.locator('.aviso')).toHaveCount(0);
  await expect(page.locator('.painel__main .aviso')).toHaveCount(0);
  // A linha inteira leva ao lugar de resolver.
  await linha.getByRole('link', { name: /Preços ocultos/ }).click();
  await expect(page).toHaveURL(/#inicio$/);
  // A explicação do histórico fica no "?".
  await page.goto('/painel/#avisos');
  await expect(page.getByRole('button', { name: 'Sobre: Histórico' })).toBeVisible();
});
