// Configurações em lista agrupada (RF87; C194): grupos com linhas que mostram o resumo do valor
// atual e levam à tela de cada seção, com o botão de voltar.
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');
const voltar = (page: Page) => conteudo(page).getByRole('link', { name: 'Voltar para Configurações' });

test('C194: Configurações é uma lista agrupada que leva à tela de cada seção', async ({ page }) => {
  await entrarNoPainel(page, '#configuracoes');
  await expect(conteudo(page).getByRole('heading', { name: 'Configurações', level: 2 })).toBeVisible();

  // Os grupos, as linhas com o resumo e nenhum campo de formulário.
  const site = conteudo(page).getByRole('group', { name: 'Site' });
  const painel = conteudo(page).getByRole('group', { name: 'Painel' });
  await expect(site.getByRole('link', { name: /^Contatos e localização/ })).toContainText('WhatsApp');
  await expect(site.getByRole('link', { name: /^Mensagem do pedido/ })).toContainText(/Padrão|Personalizada/);
  await expect(painel.getByRole('link', { name: /^Lembretes de revisão/ })).toContainText(/a cada \d+/);
  await expect(painel.getByRole('link', { name: /^Contas/ })).toBeVisible();
  await expect(conteudo(page).getByRole('textbox')).toHaveCount(0);
  await expect(conteudo(page).getByRole('spinbutton')).toHaveCount(0);

  // A linha abre só aquela seção, com o botão de voltar.
  await painel.getByRole('link', { name: /^Lembretes de revisão/ }).click();
  await expect(page).toHaveURL(/#configuracoes\/lembretes$/);
  await expect(conteudo(page).getByRole('heading', { name: 'Lembretes de revisão' })).toBeVisible();
  await expect(conteudo(page).getByRole('spinbutton').first()).toBeVisible();
  await expect(conteudo(page).getByRole('heading', { name: 'Mensagem do pedido' })).toHaveCount(0);
  await voltar(page).click();
  await expect(page).toHaveURL(/#configuracoes$/);
  await expect(conteudo(page).getByRole('group', { name: 'Site' })).toBeVisible();

  // A barra lateral leva direto à tela da seção.
  await page.locator('.sidebar').getByRole('link', { name: 'Mensagem do pedido' }).click();
  await expect(conteudo(page).getByRole('heading', { name: 'Mensagem do pedido' })).toBeVisible();
  await expect(conteudo(page).getByRole('group', { name: 'Site' })).toHaveCount(0);

  // Contas também volta para Configurações.
  await voltar(page).click();
  await conteudo(page).getByRole('group', { name: 'Painel' }).getByRole('link', { name: /^Contas/ }).click();
  await expect(page).toHaveURL(/#contas$/);
  await expect(voltar(page)).toBeVisible();
});
