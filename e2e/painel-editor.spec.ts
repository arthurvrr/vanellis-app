// Editor de produto enxuto (RF90; C199): uma linha por opção, descrição sob demanda, ajustes do
// grupo recolhidos e as ações no fim da tela, sem barra fixa.
import { expect, test, type Page } from '@playwright/test';
import { entrarNoPainel } from './ajuda';

const conteudo = (page: Page) => page.locator('.painel__main');

type Opcao = { name: string; description: string | null };
type Grupo = { name: string; options: Opcao[] };

test('C199: cada opção numa linha, ajustes recolhidos e as ações no fim da tela', async ({ page }) => {
  await entrarNoPainel(page);
  const lista = await (await page.request.get('/api/painel/catalogo/produtos')).json();
  const torta = lista.find((p: { name: string }) => p.name === 'Torta de Nozes');
  const cadastro = await (await page.request.get(`/api/painel/catalogo/produtos/${torta.id}/cadastro`)).json();
  const sabor: Grupo = cadastro.groups.find((g: Grupo) => g.name === 'Estilo');
  const comDescricao = cadastro.groups.flatMap((g: Grupo) => g.options).filter((o: Opcao) => o.description).length;

  await page.goto(`/painel/#produto/${torta.id}`);
  await expect(conteudo(page).getByRole('link', { name: 'Voltar para Lista de produtos' })).toBeVisible();

  // Descrição só aparece aberta nas opções que já têm uma; nas outras, abre pelo botão.
  const descricoes = conteudo(page).getByRole('textbox', { name: /^Descrição da opção/ });
  await expect(descricoes).toHaveCount(comDescricao);
  const semDesc = sabor.options.find((o) => !o.description)!;
  await conteudo(page).getByRole('button', { name: `Descrição de ${semDesc.name}` }).click();
  await expect(conteudo(page).getByRole('textbox', { name: `Descrição da opção ${semDesc.name}` })).toBeVisible();

  // Ajustes do grupo recolhidos num resumo, abertos com um toque.
  const ajustes = conteudo(page).getByRole('button', { name: /^Ajustes do grupo Estilo/ });
  await expect(ajustes).toHaveAttribute('aria-expanded', 'false');
  await expect(ajustes).toContainText(/Escolhe/);
  await expect(conteudo(page).getByLabel('Escolhas mín.')).toHaveCount(0);
  await ajustes.click();
  await expect(ajustes).toHaveAttribute('aria-expanded', 'true');
  await expect(conteudo(page).getByLabel('Escolhas mín.')).toHaveCount(1);

  // Nos ajustes, os três campos têm a mesma altura e a mesma linha; os interruptores ficam um
  // embaixo do outro, "faixa de peso" depois de "troca a foto".
  const caixa = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;
  const ajustesAbertos = conteudo(page).locator('.grupo__traits').first();
  const campos = [
    ajustesAbertos.getByRole('combobox'),
    // A caixa visível do campo numérico é o pai do input (que tem a borda).
    ajustesAbertos.getByLabel('Escolhas mín.').locator('..'),
    ajustesAbertos.getByLabel('Escolhas máx.').locator('..'),
  ];
  const primeiro = await caixa(campos[0]!);
  for (const c of campos) {
    const b = await caixa(c);
    expect(Math.abs(b.height - primeiro.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(b.y - primeiro.y)).toBeLessThanOrEqual(1);
  }
  expect(primeiro.height).toBeLessThanOrEqual(40);
  const trocaFoto = await caixa(ajustesAbertos.getByRole('switch', { name: 'Troca a foto do produto' }));
  const peso = await caixa(ajustesAbertos.getByRole('switch', { name: 'Opções com faixa de peso' }));
  expect(peso.y).toBeGreaterThan(trocaFoto.y + trocaFoto.height);
  expect(Math.abs(peso.x - trocaFoto.x)).toBeLessThanOrEqual(1);
  expect(trocaFoto.y).toBeGreaterThan(primeiro.y + primeiro.height);

  // Na seção Venda, os campos de valor também são baixos.
  expect((await caixa(conteudo(page).getByLabel('Preço do quilo'))).height).toBeLessThanOrEqual(40);

  // No grupo com campos, cada rótulo do cabeçalho fica em cima do seu campo.
  const tamanho = conteudo(page).locator('.grupo').filter({ has: page.getByRole('textbox', { name: 'Nome do grupo' }).and(page.locator('[value="Tamanho"]')) });
  const rotulos = tamanho.locator('.opcoes__cabeca span').filter({ hasText: /\S/ });
  const minimo = tamanho.locator('.opcao').first().getByLabel('Peso mín.');
  const maximo = tamanho.locator('.opcao').first().getByLabel('Peso máx.');
  expect(Math.abs((await caixa(rotulos.nth(0))).x - (await caixa(minimo)).x)).toBeLessThanOrEqual(2);
  expect(Math.abs((await caixa(rotulos.nth(1))).x - (await caixa(maximo)).x)).toBeLessThanOrEqual(2);

  // Remover a opção é o ícone vermelho, com nome próprio; tirar a foto é outra coisa.
  const opcao = sabor.options[0]!.name;
  await expect(conteudo(page).getByRole('button', { name: `Remover opção ${opcao}` })).toBeVisible();
  await expect(conteudo(page).getByRole('button', { name: 'Remover', exact: true })).toHaveCount(0);

  // Excluir o grupo não usa o mesmo ícone da opção: é um botão com texto, no fim do grupo.
  await expect(conteudo(page).getByRole('button', { name: /^Remover grupo/ })).toHaveCount(0);
  const excluirGrupo = conteudo(page).getByRole('button', { name: 'Excluir grupo Estilo' });
  await expect(excluirGrupo).toContainText('Excluir grupo');
  const ultimaOpcao = sabor.options[sabor.options.length - 1]!.name;
  expect((await excluirGrupo.boundingBox())!.y).toBeGreaterThan(
    (await conteudo(page).getByRole('button', { name: `Remover opção ${ultimaOpcao}` }).boundingBox())!.y,
  );

  // O ajuste do grupo usa o mesmo lápis de editar da lista de produtos, sem a seta.
  await expect(ajustes.locator('svg path')).toHaveAttribute('d', /^M12 20h9/);

  // A linha da opção fica alinhada: nome, interruptor e remover no mesmo centro, campo baixo.
  const meio = async (l: ReturnType<Page['locator']>) => {
    const b = (await l.boundingBox())!;
    return b.y + b.height / 2;
  };
  const linha = conteudo(page).locator('.opcao').filter({ has: page.getByRole('button', { name: `Remover opção ${opcao}` }) });
  const nome = linha.getByRole('textbox', { name: 'Nome da opção' });
  const centro = await meio(nome);
  for (const outro of [
    linha.getByRole('switch'),
    linha.getByRole('button', { name: `Remover opção ${opcao}` }),
    linha.getByRole('button', { name: `Descrição de ${opcao}` }),
  ]) {
    expect(Math.abs((await meio(outro)) - centro)).toBeLessThanOrEqual(2);
  }
  expect((await nome.boundingBox())!.height).toBeLessThanOrEqual(40);

  // A descrição (aberta acima) começa na mesma borda da foto da opção.
  expect(semDesc.name).toBe(opcao);
  const foto = (await linha.locator('.foto-mini .thumb').boundingBox())!;
  const desc = (await linha.getByRole('textbox', { name: `Descrição da opção ${opcao}` }).boundingBox())!;
  expect(Math.abs(desc.x - foto.x)).toBeLessThanOrEqual(1);

  // A primeira opção só pode descer: no lugar da subida não há nada que pareça clicável.
  await expect(linha.getByRole('button', { name: `Subir ${opcao}` })).toHaveCount(0);
  for (const vazio of await conteudo(page).locator('.seta-vazia').all()) {
    expect(await vazio.evaluate((e) => getComputedStyle(e).cursor)).not.toBe('pointer');
  }
  await expect(conteudo(page).locator('span.seta-simples')).toHaveCount(0);

  // Ações no fim, na ordem, e nenhuma barra fixa.
  const adicionarGrupo = conteudo(page).getByRole('button', { name: '+ Adicionar grupo' });
  const salvar = conteudo(page).getByRole('button', { name: 'Salvar', exact: true });
  const cancelar = conteudo(page).getByRole('button', { name: 'Cancelar', exact: true });
  const excluir = conteudo(page).getByRole('button', { name: 'Excluir produto' });
  const y = async (l: typeof salvar) => (await l.boundingBox())!.y;
  await salvar.scrollIntoViewIfNeeded();
  expect(await y(salvar)).toBeGreaterThan(await y(adicionarGrupo));
  expect(await y(cancelar)).toBeGreaterThan(await y(salvar));
  expect(await y(excluir)).toBeGreaterThan(await y(cancelar));
  expect(await salvar.evaluate((b) => getComputedStyle(b.closest('.editor__acoes-fim') ?? b).position)).not.toBe('fixed');
  await expect(page.locator('.editor__bar')).toHaveCount(0);

  // Num produto novo, o botão é "Criar produto" e não há Excluir.
  await page.goto('/painel/#produto/novo');
  await conteudo(page).getByRole('button', { name: /Unidade simples/ }).click();
  await expect(conteudo(page).getByRole('button', { name: 'Criar produto' })).toBeVisible();
  await expect(conteudo(page).getByRole('button', { name: 'Excluir produto' })).toHaveCount(0);
});
