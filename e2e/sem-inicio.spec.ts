// O site abre direto no cardápio, sem tela de entrada; a situação da loja fica no topo do
// cardápio (RF103; C245–C248). O cardápio especial primeiro fica no fluxo 1 (fluxos.spec.ts).
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

const abas = (page: Page) => page.getByRole('navigation', { name: 'Categorias do cardápio' });
const faixa = (page: Page) => page.locator('.announce');

test('C245: sem tela de entrada; o endereço e o logotipo abrem a primeira aba', async ({ page }) => {
  await page.goto('/');
  const primeira = abas(page).getByRole('button').first();
  await expect(primeira).toHaveAttribute('aria-current', 'page');
  const nome = (await primeira.textContent())!.replace('★', '').trim();
  await expect(page.getByRole('heading', { name: nome, level: 2 })).toBeVisible();
  // Nada da entrada antiga.
  await expect(page.getByRole('list', { name: 'Como funciona' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'O que você procura?' })).toHaveCount(0);
  await expect(page.locator('.hero')).toHaveCount(0);

  // O logotipo, de outra tela, leva à primeira aba.
  await page.goto('/#carrinho');
  await page.locator('.header__logo').click();
  await expect(abas(page).getByRole('button').first()).toHaveAttribute('aria-current', 'page');
  expect(new URL(page.url()).hash).not.toBe('#carrinho');
});

test('C246: a faixa do topo do cardápio diz a situação da loja e a antecedência', async ({ page }) => {
  await page.goto('/#salgados');
  await expect(faixa(page)).toBeVisible();
  await expect(faixa(page)).toContainText(/Aberto agora · fecha às|Fechado · abre|Temporariamente fechado/);
  await expect(faixa(page)).toContainText(/Encomendas com \d+h de antecedência/);
  // Fica acima das abas.
  const f = (await faixa(page).boundingBox())!;
  const a = (await abas(page).boundingBox())!;
  expect(f.y + f.height).toBeLessThanOrEqual(a.y);
});

test('C247: com os pedidos pausados, a faixa mostra o aviso de pausa no lugar da antecedência', async ({ page }) => {
  await entrarNoPainel(page);
  expect((await page.request.put('/api/painel/status', { data: { ordersPaused: true } })).ok()).toBe(true);
  try {
    await page.goto('/#salgados');
    await expect(faixa(page)).toContainText('No momento não estamos recebendo pedidos pelo site');
    await expect(faixa(page)).not.toContainText('antecedência');
    await expect(faixa(page)).toHaveClass(/announce--paused/);
  } finally {
    await page.request.put('/api/painel/status', { data: { ordersPaused: false } });
  }
});

test('C248: um endereço antigo abre a primeira aba, e não uma tela vazia', async ({ page }) => {
  for (const antigo of ['/#inicio', '/#cardapio-que-nao-existe']) {
    await page.goto(antigo);
    await expect(abas(page).getByRole('button').first()).toHaveAttribute('aria-current', 'page');
  }
});
