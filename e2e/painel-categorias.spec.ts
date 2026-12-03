// Categorias em linhas limpas, cada uma com a sua tela (RF93; C202): resumo e lápis na lista,
// setas só no modo Ordenar; a tela da categoria tem os dados, as seções e as ações no fim.
import { expect, test, type Page } from '@playwright/test';
import { diaBrasilia, entrarNoPainel } from './ajuda';

const BASE = '/api/painel/catalogo';
const NOME = 'Cardápio C202';
const conteudo = (page: Page) => page.locator('.painel__main');
const linha = (page: Page, nome: string) =>
  conteudo(page).getByRole('listitem').filter({ has: page.getByText(nome, { exact: true }) });

type Categoria = { id: number; name: string; position?: number };
const categorias = async (page: Page): Promise<Categoria[]> => (await page.request.get(`${BASE}/categorias`)).json();

test('C202: a lista mostra o resumo e o lápis; Ordenar mostra as setas', async ({ page }) => {
  await entrarNoPainel(page, '#categorias');
  const salgados = linha(page, 'Salgados');
  await expect(salgados).toContainText(/\d+ produtos/);
  await expect(salgados.getByRole('link', { name: 'Editar Salgados' })).toBeVisible();
  // Nada de setas, Seções ou Excluir na linha.
  await expect(conteudo(page).getByRole('button', { name: /^(Subir|Descer) / })).toHaveCount(0);
  await expect(conteudo(page).getByRole('button', { name: /^Seções de|^Excluir/ })).toHaveCount(0);
  await expect(conteudo(page).getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);

  const antes = (await categorias(page)).map((c) => c.name);
  await conteudo(page).getByRole('button', { name: 'Ordenar' }).click();
  await expect(conteudo(page).getByRole('link', { name: /^Editar / })).toHaveCount(0);
  await linha(page, antes[0]!).getByRole('button', { name: `Descer ${antes[0]}` }).click();
  await expect.poll(async () => (await categorias(page)).map((c) => c.name)[1]).toBe(antes[0]);
  await linha(page, antes[0]!).getByRole('button', { name: `Subir ${antes[0]}` }).click();
  await expect.poll(async () => (await categorias(page)).map((c) => c.name)).toEqual(antes);
  await conteudo(page).getByRole('button', { name: 'Concluir' }).click();
  await expect(salgados.getByRole('link', { name: 'Editar Salgados' })).toBeVisible();
});

test('C202: criar, editar com seções e excluir, cada coisa na tela da categoria', async ({ page }) => {
  await entrarNoPainel(page, '#categorias');
  try {
    // Nova categoria abre a tela vazia, com Criar categoria e sem Excluir.
    await conteudo(page).getByRole('link', { name: 'Nova categoria' }).click();
    await expect(page).toHaveURL(/#categorias\/nova$/);
    await expect(conteudo(page).getByRole('link', { name: 'Voltar para Categorias' })).toBeVisible();
    await expect(conteudo(page).getByRole('button', { name: 'Excluir categoria' })).toHaveCount(0);
    await conteudo(page).getByLabel('Nome da aba').fill(NOME);
    await conteudo(page).getByRole('button', { name: 'Criar categoria' }).click();
    await expect(page).toHaveURL(/#categorias$/);
    await expect(conteudo(page).getByText(`Categoria "${NOME}" criada.`)).toBeVisible();

    // O lápis abre a tela dela; as seções ficam ali.
    await linha(page, NOME).getByRole('link', { name: `Editar ${NOME}` }).click();
    await expect(page).toHaveURL(/#categorias\/\d+$/);
    await expect(conteudo(page).getByRole('heading', { name: NOME, level: 2 })).toBeVisible();
    const nova = conteudo(page).getByLabel(`Nova seção em ${NOME}`);
    for (const s of ['Fritos', 'Assados']) {
      await nova.fill(s);
      await conteudo(page).getByRole('button', { name: 'Incluir seção' }).click();
      await expect(conteudo(page).getByRole('list', { name: `Seções de ${NOME}` })).toContainText(s);
    }
    // A explicação do cardápio especial fica no ícone de ajuda, e não solta na tela.
    const explicacao = conteudo(page).getByText('Aparece só num período e tem datas de retirada próprias', { exact: false });
    await expect(explicacao).toBeHidden();
    await conteudo(page).getByRole('button', { name: 'Sobre: Cardápio especial' }).hover();
    await expect(explicacao).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(explicacao).toBeHidden();
    // No toque (sem mouse), o mesmo ícone abre e fecha.
    await conteudo(page).getByRole('button', { name: 'Sobre: Cardápio especial' }).click();
    await expect(explicacao).toBeVisible();
    await conteudo(page).getByRole('button', { name: 'Sobre: Cardápio especial' }).click();
    await page.mouse.move(0, 0);
    await expect(explicacao).toBeHidden();

    // O ícone é pequeno e discreto, e fica colado ao texto do interruptor.
    const icone = conteudo(page).getByRole('button', { name: 'Sobre: Cardápio especial' });
    const circulo = await icone.evaluate((e) => parseFloat(getComputedStyle(e, '::before').width));
    expect(circulo).toBeGreaterThanOrEqual(14);
    expect(circulo).toBeLessThanOrEqual(17);
    const rotulo = (await conteudo(page).locator('.check-ajuda .check').first().boundingBox())!;
    const doIcone = (await icone.boundingBox())!;
    const inicioDoCirculo = doIcone.x + (doIcone.width - circulo) / 2;
    expect(inicioDoCirculo - (rotulo.x + rotulo.width)).toBeLessThanOrEqual(10);

    // A mesma ajuda na foto de capa: o texto sai da tela e vai para o ícone.
    const semCapa = conteudo(page).getByText('Sem capa, o cartão da entrada usa a foto do primeiro produto.');
    await expect(semCapa).toBeHidden();
    await conteudo(page).getByRole('button', { name: 'Sobre: Foto de capa' }).hover();
    await expect(semCapa).toBeVisible();
    await page.mouse.move(0, 0);

    // Renomear: o campo mais curto, e Salvar e Cancelar como ícones à direita, afastados dele.
    await conteudo(page).getByRole('button', { name: 'Renomear seção Fritos' }).click();
    const campo = (await conteudo(page).getByLabel('Novo nome de Fritos').boundingBox())!;
    const salvarNome = (await conteudo(page).getByRole('button', { name: 'Salvar nome' }).boundingBox())!;
    const cancelarNome = (await conteudo(page).getByRole('button', { name: 'Cancelar o novo nome' }).boundingBox())!;
    const linhaSecao = (await conteudo(page).locator('.secao').first().boundingBox())!;
    expect(salvarNome.x - (campo.x + campo.width)).toBeGreaterThanOrEqual(16);
    expect(linhaSecao.x + linhaSecao.width - (cancelarNome.x + cancelarNome.width)).toBeLessThanOrEqual(16);
    expect(Math.abs(salvarNome.height - cancelarNome.height)).toBeLessThanOrEqual(1);
    expect(salvarNome.width).toBeLessThanOrEqual(48);
    await conteudo(page).getByRole('button', { name: 'Cancelar o novo nome' }).click();

    await conteudo(page).getByRole('button', { name: 'Subir seção Assados' }).click();
    await expect(conteudo(page).getByRole('list', { name: `Seções de ${NOME}` }).locator('.secao__nome')).toHaveText([
      'Assados',
      'Fritos',
    ]);

    // Ações no fim da tela, na ordem.
    const salvar = conteudo(page).getByRole('button', { name: 'Salvar', exact: true });
    const cancelar = conteudo(page).getByRole('button', { name: 'Cancelar', exact: true });
    const excluir = conteudo(page).getByRole('button', { name: 'Excluir categoria' });
    const y = async (l: typeof salvar) => (await l.boundingBox())!.y;
    const ultimaSecao = conteudo(page).getByRole('button', { name: /^Excluir seção/ }).last();
    expect(await y(salvar)).toBeGreaterThan(await y(ultimaSecao));
    expect(await y(cancelar)).toBeGreaterThan(await y(salvar));
    expect(await y(excluir)).toBeGreaterThan(await y(cancelar));

    // Salvar volta para a lista, com o resumo das seções.
    await conteudo(page).getByLabel('Frase (aparece na entrada e no topo do cardápio)').fill('Frase C202');
    await salvar.click();
    await expect(page).toHaveURL(/#categorias$/);
    await expect(linha(page, NOME)).toContainText('2 seções');

    // Excluir fica na tela da categoria, com a confirmação de antes.
    await linha(page, NOME).getByRole('link', { name: `Editar ${NOME}` }).click();
    page.once('dialog', (d) => void d.accept());
    await conteudo(page).getByRole('button', { name: 'Excluir categoria' }).click();
    await expect(page).toHaveURL(/#categorias$/);
    await expect(conteudo(page).getByText(`Categoria ${NOME} excluída.`)).toBeVisible();
    await expect(linha(page, NOME)).toHaveCount(0);
  } finally {
    const sobrou = (await categorias(page)).find((c) => c.name === NOME);
    if (sobrou) await page.request.delete(`${BASE}/categorias/${sobrou.id}`, { data: {} });
  }
});

test('C202: no celular, a ajuda e o renomear cabem na tela', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarNoPainel(page);
  const tortas = (await categorias(page)).find((c) => c.name === 'Tortas')!;
  await page.request.post(`${BASE}/categorias/${tortas.id}/secoes`, { data: { name: 'Seção C202' } });
  try {
    await page.goto(`/painel/#categorias/${tortas.id}`);
    await conteudo(page).getByRole('button', { name: 'Sobre: Cardápio especial' }).click();
    const balao = (await conteudo(page).getByRole('tooltip').boundingBox())!;
    expect(balao.x).toBeGreaterThanOrEqual(0);
    expect(balao.x + balao.width).toBeLessThanOrEqual(390);

    await conteudo(page).getByRole('button', { name: 'Renomear seção Seção C202' }).click();
    const cancelar = (await conteudo(page).getByRole('button', { name: 'Cancelar o novo nome' }).boundingBox())!;
    expect(cancelar.x + cancelar.width).toBeLessThanOrEqual(390);
  } finally {
    const secao = (await (await page.request.get(`${BASE}/categorias`)).json())
      .find((c: Categoria) => c.id === tortas.id)
      .sections.find((s: { name: string }) => s.name === 'Seção C202');
    if (secao) await page.request.delete(`${BASE}/secoes/${secao.id}`, { data: {} });
  }
});

test('C202: cardápio especial com resumo curto na lista, ajudas no "?" e foto no padrão da miniatura', async ({ page }) => {
  await entrarNoPainel(page);
  const especial = { visibleFrom: diaBrasilia(0), pickupDates: [diaBrasilia(20)] };
  const criada = await (
    await page.request.post(`${BASE}/categorias`, { data: { name: 'Especial C202', description: null, coverImageUrl: null, special: especial } })
  ).json();
  const id = (criada as Categoria[]).find((c) => c.name === 'Especial C202')!.id;
  try {
    // Na lista, a situação vira um resumo curto, sem as datas e os prazos.
    await page.goto('/painel/#categorias');
    const linhaEsp = linha(page, 'Especial C202');
    await expect(linhaEsp).toContainText('Especial');
    await expect(linhaEsp).not.toContainText(/retirada em/i);
    await expect(linhaEsp.locator('.tag--especial')).toHaveCount(0);

    await page.goto(`/painel/#categorias/${id}`);
    // As explicações ficam no "?", inclusive a situação, que muda com o interruptor.
    for (const sobre of ['Aparece no site de', 'Datas de retirada', 'Mostrar no site']) {
      await expect(conteudo(page).getByRole('button', { name: `Sobre: ${sobre}` })).toBeVisible();
    }
    await expect(conteudo(page).getByText('Não há data de fim', { exact: false })).toBeHidden();
    await expect(conteudo(page).getByText('o cliente escolhe só o dia', { exact: false })).toBeHidden();
    const situacao = conteudo(page).getByRole('tooltip').filter({ hasText: /^(No site|Agendado|Encerrado|Oculto)/ });
    await expect(situacao).toBeHidden();
    await conteudo(page).getByRole('button', { name: 'Sobre: Mostrar no site' }).hover();
    await expect(situacao).toBeVisible();
    const antes = await situacao.textContent();
    await page.mouse.move(0, 0);
    // O texto do "?" acompanha o interruptor (aqui, ocultar o cardápio).
    await conteudo(page).getByRole('switch', { name: 'Mostrar no site' }).click();
    await expect(conteudo(page).getByRole('switch', { name: 'Mostrar no site' })).not.toBeChecked();
    await conteudo(page).getByRole('button', { name: 'Sobre: Mostrar no site' }).hover();
    await expect(situacao).not.toHaveText(antes!);
    await page.mouse.move(0, 0);

    // Datas: incluir com o + verde e tirar com o − vermelho.
    await expect(conteudo(page).getByRole('button', { name: 'Incluir data' })).toHaveClass(/adicionar/);
    const [a, m] = [especial.pickupDates[0]!.slice(8, 10), especial.pickupDates[0]!.slice(5, 7)];
    await expect(conteudo(page).getByRole('button', { name: `Tirar a data ${a}/${m}` })).toHaveClass(/remover/);

    // Foto de capa: a própria miniatura envia ou troca; sem os botões "Trocar" e "Tirar foto".
    await expect(conteudo(page).getByRole('button', { name: 'Trocar' })).toHaveCount(0);
    await expect(conteudo(page).getByText('Enviar foto de capa')).toHaveCount(0);
    await expect(conteudo(page).getByLabel('Foto de capa', { exact: true })).toHaveCount(1);
  } finally {
    await page.request.delete(`${BASE}/categorias/${id}`, { data: {} });
  }
});
