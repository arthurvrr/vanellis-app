// Horários sem retirada num bloco só (RF84; C191): as restrições de toda semana e os horários
// fechados por lotação num dia ficam juntos na Agenda, com um seletor para o formulário e um
// botão vermelho de remover em cada linha.
import { expect, test, type Locator, type Page } from '@playwright/test';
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
  await entrarNoPainel(page, '#agenda/sem-retirada');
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

/** Caixa de um elemento na tela. */
const caixa = async (l: Locator) => (await l.boundingBox())!;

/** Campos do formulário com a mesma altura, e o botão numa linha própria, embaixo, à esquerda. */
async function alinhado(form: Locator, botao: string) {
  const campos = form.locator('input:visible, select:visible');
  const alturas = await campos.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(new Set(alturas).size, `alturas ${alturas.join(', ')}`).toBe(1);
  const primeiro = await caixa(campos.first());
  const b = await caixa(form.getByRole('button', { name: botao, exact: true }));
  expect(b.y).toBeGreaterThanOrEqual(primeiro.y + primeiro.height);
  expect(Math.abs(b.x - primeiro.x)).toBeLessThanOrEqual(1);
  expect(Math.round(b.height)).toBe(alturas[0]);
}

test('C192: os formulários da Agenda têm campos na mesma altura e o botão embaixo, à esquerda', async ({ page }) => {
  await entrarNoPainel(page, '#agenda/regras');
  const regras = page.getByRole('region', { name: 'Antecedência e prazo' });
  // A explicação vem antes dos campos.
  await expect(regras.locator('.field__help').first()).toHaveText(
    'A antecedência própria de um produto vale no lugar desta, para mais (ex: bolos de 48h) ou para menos (ex: salgados de 2h).',
  );
  await alinhado(regras.locator('form'), 'Salvar');

  await page.goto('/painel/#agenda/sem-retirada');
  const sem = page.getByRole('region', { name: 'Horários sem retirada' });
  await alinhado(sem.locator('form'), 'Criar');
  await sem.getByLabel('Regra').selectOption({ label: 'Sem retirada das' });
  await alinhado(sem.locator('form'), 'Criar');
  await sem.getByRole('button', { name: 'Num dia' }).click();
  await alinhado(sem.locator('form'), 'Fechar horário');
});

test('C193: o dia fica aberto pelos horários, sem interruptor', async ({ page }) => {
  await entrarNoPainel(page, '#agenda/horario');
  const horario = page.getByRole('region', { name: 'Horário em vigor' });
  const segunda = horario.getByRole('group', { name: 'Segunda' });
  await expect(horario.getByRole('switch')).toHaveCount(0);
  // A descrição diz que este é o horário comercial, base da retirada.
  await expect(horario.locator('.field__help').first()).toContainText('horário comercial');

  // Sem nenhum período, o dia está fechado.
  const remover = segunda.getByRole('button', { name: /^Remover o horário/ });
  while (await remover.count()) await remover.first().click();
  await expect(segunda).toContainText('Fechado');

  // O botão verde, só com o ícone, abre o dia e inclui mais períodos.
  const adicionar = segunda.getByRole('button', { name: 'Adicionar horário na Segunda' });
  await expect(adicionar).toHaveText('');
  const verde = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--p-sucesso').trim(),
  );
  const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
  await expect(adicionar).toHaveCSS('color', rgb(verde));
  for (let i = 0; i < 3; i++) await adicionar.click();
  await expect(segunda).not.toContainText('Fechado');
  await expect(segunda.getByRole('button', { name: 'Remover o horário 3 de Segunda' })).toHaveClass(/remover/);

  // No computador, dois por linha: o 1 e o 2 lado a lado, o 3 embaixo do 1.
  const abre = (n: number) => caixa(segunda.getByLabel(`Segunda, período ${n}: abre`));
  let [c1, c2, c3] = [await abre(1), await abre(2), await abre(3)];
  expect(Math.abs(c2.y - c1.y)).toBeLessThanOrEqual(1);
  expect(c2.x).toBeGreaterThan(c1.x);
  expect(c3.y).toBeGreaterThanOrEqual(c1.y + c1.height);
  expect(Math.abs(c3.x - c1.x)).toBeLessThanOrEqual(1);

  // No celular, um por linha, sem passar da largura da tela.
  await page.setViewportSize({ width: 390, height: 844 });
  [c1, c2] = [await abre(1), await abre(2)];
  expect(c2.y).toBeGreaterThanOrEqual(c1.y + c1.height);
  expect(Math.abs(c2.x - c1.x)).toBeLessThanOrEqual(1);
  const cartao = await caixa(horario);
  for (const botao of [segunda.getByRole('button', { name: 'Remover o horário 3 de Segunda' }), adicionar]) {
    const b = await caixa(botao);
    expect(b.x + b.width).toBeLessThanOrEqual(cartao.x + cartao.width);
  }
});

test('C195: a Agenda é uma lista agrupada, e sair de uma seção com mudança pergunta antes', async ({ page }) => {
  await entrarNoPainel(page, '#agenda');
  const main = page.locator('.painel__main');
  await expect(main.getByRole('heading', { name: 'Agenda de retirada', level: 2 })).toBeVisible();
  const linhas: [string, string[]][] = [
    ['Funcionamento', ['Horário em vigor', 'Próximas mudanças']],
    ['Datas', ['Datas sem retirada', 'Datas especiais']],
    ['Retirada', ['Horários sem retirada', 'Antecedência e prazo', 'Tele-entrega']],
  ];
  for (const [grupo, nomes] of linhas) {
    const g = main.getByRole('group', { name: grupo });
    for (const nome of nomes) await expect(g.getByRole('link', { name: new RegExp(`^${nome}`) })).toBeVisible();
  }
  await expect(main.getByRole('textbox')).toHaveCount(0);
  await expect(main.getByRole('spinbutton')).toHaveCount(0);
  await expect(main.getByRole('switch')).toHaveCount(0);

  const antes = await (await page.request.get('/api/painel/agenda')).json();
  const linhaRegras = main.getByRole('link', { name: /^Antecedência e prazo/ });
  await expect(linhaRegras).toContainText(`${antes.config.minLeadHours}h`);
  try {
    await linhaRegras.click();
    await expect(page).toHaveURL(/#agenda\/regras$/);
    const campo = main.getByLabel('Antecedência mínima (horas)');
    const nova = String(antes.config.minLeadHours === 7 ? 8 : 7);
    await campo.fill(nova);

    // Voltar com a mudança não salva pergunta; ficando, ela continua.
    let pergunta = '';
    page.once('dialog', (d) => {
      pergunta = d.message();
      void d.dismiss();
    });
    await main.getByRole('link', { name: 'Voltar para Agenda' }).click();
    await expect.poll(() => pergunta).toContain('não foram salvas');
    await expect(campo).toHaveValue(nova);

    // Salva e volta: a linha mostra o valor novo, sem pergunta.
    await main.getByRole('button', { name: 'Salvar' }).click();
    await expect(main.getByText('Regras salvas.')).toBeVisible();
    await main.getByRole('link', { name: 'Voltar para Agenda' }).click();
    await expect(main.getByRole('link', { name: /^Antecedência e prazo/ })).toContainText(`${nova}h`);
  } finally {
    await page.request.put('/api/painel/agenda/regras', { data: antes.config });
  }
});

test('C196: o novo período sugerido não se sobrepõe aos que existem', async ({ page }) => {
  await entrarNoPainel(page, '#agenda/horario');
  const quarta = page.getByRole('group', { name: 'Quarta' });
  // count() não espera a tela: ainda em "Carregando…" ele dá zero, o laço não remove nada e a
  // Quarta chega depois com o horário salvo (o C196 falhava assim, cerca de metade das vezes).
  await expect(quarta).toBeVisible();
  const remover = quarta.getByRole('button', { name: /^Remover o horário/ });
  while (await remover.count()) await remover.first().click();
  await expect(quarta).toContainText('Fechado');
  const adicionar = quarta.getByRole('button', { name: 'Adicionar horário na Quarta' });
  // 7h às 12h e 14h às 21h.
  await adicionar.click();
  await adicionar.click();
  await quarta.getByLabel('Quarta, período 1: abre').fill('07:00');
  await quarta.getByLabel('Quarta, período 2: fecha').fill('21:00');

  await adicionar.click();
  await expect(quarta.getByLabel('Quarta, período 3: abre')).toHaveValue('22:00');
  await expect(quarta.getByLabel('Quarta, período 3: fecha')).toHaveValue('23:00');
  // Depois das 23h não cabe: o próximo vai para o intervalo livre, na ordem do dia.
  await adicionar.click();
  await expect(quarta.getByLabel('Quarta, período 2: abre')).toHaveValue('12:15');
  await expect(quarta.getByLabel('Quarta, período 2: fecha')).toHaveValue('13:45');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(adicionar).toHaveCount(0);
});
