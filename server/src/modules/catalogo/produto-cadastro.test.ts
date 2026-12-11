// Cenários C52–C61 (Etapa 3, parte 2): cadastro, grupos de opção, modelos e duplicação.

import { productFromTemplate, emptyGroup, emptyOption, type ProductForm } from '@vanellis/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startTestApp } from '../../test/app';
import { agendaConfig, openingHours, weeklySchedule } from '../agenda/schema';
import { category, product, productTemplate } from './schema';

const NOW = '2026-11-23T10:00'; // segunda, 10h
let app: Awaited<ReturnType<typeof startTestApp>>;
let op: ReturnType<typeof app.browser>;
let salgados: number;
let tortas: number;

beforeAll(async () => {
  app = await startTestApp({ now: () => NOW });
  op = app.browser();
  await op('POST', '/api/auth/login', { usuario: 'padaria', senha: 'senha-operador' });
  const [s] = await app.db.insert(weeklySchedule).values({ validFrom: '2026-01-01' }).returning({ id: weeklySchedule.id });
  await app.db.insert(openingHours).values([0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ scheduleId: s!.id, weekday, openTime: '07:30', closeTime: '19:00' })));
  await app.db.update(agendaConfig).set({ minLeadHours: 2 });
  await app.db.insert(productTemplate).values([
    { name: 'Unidade simples', saleUnit: 'UN', groups: [] },
    {
      name: 'Quilo com tamanho',
      saleUnit: 'KG',
      groups: [{ name: 'Tamanho', minSelect: 1, maxSelect: 1, priceMode: null, controlsImage: false, hasWeight: true, definesPdvCode: false }],
    },
  ]);
});
afterAll(() => app.stop());

beforeEach(async () => {
  await app.db.delete(product);
  await app.db.delete(category);
  const [s, t] = await app.db
    .insert(category)
    .values([
      { name: 'Salgados', slug: 'salgados', position: 0 },
      { name: 'Tortas', slug: 'tortas', position: 1 },
    ])
    .returning({ id: category.id });
  salgados = s!.id;
  tortas = t!.id;
});

const opt = (name: string, o: object = {}) => ({ ...emptyOption(), name, ...o });
const coxinha = (): ProductForm => ({
  ...productFromTemplate(null, salgados),
  name: 'Coxinha',
  basePrice: 1.6,
  minQuantity: 25,
});
const torta = (): ProductForm => ({
  ...productFromTemplate(null, tortas),
  name: 'Torta Macron',
  saleUnit: 'KG',
  basePrice: 80,
  groups: [
    {
      ...emptyGroup(),
      name: 'Tamanho',
      hasWeight: true,
      options: [opt('Mini', { weightMinKg: 1, weightMaxKg: 1.2 }), opt('Grande', { weightMinKg: 2.5, weightMaxKg: 3 })],
    },
  ],
});
const criar = async (f: ProductForm) => (await op('POST', '/api/painel/catalogo/produtos', f)).body.id as number;
const site = async () => (await app.browser()('GET', '/api/catalogo')).body;
const noSite = async (id: number) => (await site()).produtos.find((p: { id: number }) => p.id === id);
const cadastro = async (id: number): Promise<ProductForm> => (await op('GET', `/api/painel/catalogo/produtos/${id}/cadastro`)).body;

describe('Endereço da foto (G08)', () => {
  it('recusa foto de produto ou de opção com endereço de fora do site', async () => {
    const produto = await op('POST', '/api/painel/catalogo/produtos', {
      ...coxinha(),
      photos: [{ url: 'https://outro-site.com/foto.jpg', alt: null }],
    });
    expect(produto.status).toBe(400);
    const t = torta();
    const opcao = await op('POST', '/api/painel/catalogo/produtos', {
      ...t,
      groups: [{ ...t.groups[0]!, options: [opt('Mini', { weightMinKg: 1, weightMaxKg: 1.2, photos: [{ url: 'javascript:alert(1)', alt: null }] })] }],
    });
    expect(opcao.status).toBe(400);
  });

  it('aceita foto guardada pelo painel ou do próprio site', async () => {
    const doSite = await op('POST', '/api/painel/catalogo/produtos', {
      ...coxinha(),
      photos: [{ url: '/images/card-images/coxinha-frango.webp', alt: null }],
    });
    expect(doSite.status).toBeLessThan(300);
    const guardada = await op('POST', '/api/painel/catalogo/produtos', {
      ...coxinha(),
      name: 'Coxinha de Queijo',
      photos: [{ url: '/api/imagens/1', alt: null }],
    });
    expect(guardada.status).toBeLessThan(300);
  });
});

describe('Dados do produto', () => {
  it('C52: editar preço, mínimo, descrição, foto e código', async () => {
    const id = await criar(coxinha());
    const f = await cadastro(id);
    const res = await op('PUT', `/api/painel/catalogo/produtos/${id}`, {
      ...f,
      basePrice: 1.7,
      minQuantity: 30,
      description: 'Massa de batata',
      photos: [{ url: '/images/card-images/coxinha-frango.webp', alt: null }],
      pdvCode: '1002',
    });
    expect(res.status).toBe(200);
    expect(res.body.warnings).toEqual([]);
    expect(await noSite(id)).toMatchObject({
      basePrice: 1.7,
      minQuantity: 30,
      description: 'Massa de batata',
      pdvCode: '1002',
      imageUrl: '/images/card-images/coxinha-frango.webp',
    });
  });

  it('avisa, sem impedir, quando falta código PDV ou foto', async () => {
    const res = await op('POST', '/api/painel/catalogo/produtos', coxinha());
    expect(res.status).toBe(201);
    expect(res.body.warnings).toEqual(['Produto sem código PDV', 'Produto sem foto']);
  });

  it('C53: antecedência do produto limita o calendário', async () => {
    const id = await criar({ ...coxinha(), leadTimeHours: 48 });
    const dias = (await app.browser()('GET', `/api/agenda/disponibilidade?produtos=${id}`)).body.days;
    expect(dias[0].date).toBe('2026-11-25'); // segunda 10h + 48h = quarta 10h
    expect(dias[0].times[0]).toBe('10:00');
  });

  it('C54: código PDV em uso em outro produto ou opção é recusado', async () => {
    await criar({ ...coxinha(), pdvCode: '1001' });
    const res = await op('POST', '/api/painel/catalogo/produtos', { ...coxinha(), name: 'Bolinha', pdvCode: '1001' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Código PDV 1001 já está em uso em Coxinha');
  });

  it('C55: produto por quilo sem peso não salva', async () => {
    const res = await op('POST', '/api/painel/catalogo/produtos', { ...torta(), groups: [] });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('faixa de peso');
  });
});

describe('Grupos de opção', () => {
  it('C56: tamanhos com peso aparecem no site com a estimativa', async () => {
    const id = await criar(torta());
    const p = await noSite(id);
    expect(p.groups[0].options.map((o: { name: string; weightMinKg: number }) => [o.name, o.weightMinKg])).toEqual([
      ['Mini', 1],
      ['Grande', 2.5],
    ]);
  });

  it('C57: opção que troca o preço e adicional que soma', async () => {
    const id = await criar({
      ...coxinha(),
      name: 'Cupcake',
      basePrice: null,
      minQuantity: 10,
      groups: [
        { ...emptyGroup(), name: 'Tamanho', priceMode: 'replace', options: [opt('Mini', { price: 4.9 }), opt('Tradicional', { price: 8 })] },
        { ...emptyGroup(), name: 'Adicional', priceMode: 'add', minSelect: 0, options: [opt('Granulado', { price: 1 })] },
      ],
    });
    const p = await noSite(id);
    expect(p.groups[0].options[1]).toMatchObject({ priceMode: 'replace', price: 8 });
    expect(p.groups[1].options[0]).toMatchObject({ priceMode: 'add', price: 1 });
  });

  it('C69: descrição de cada opção aparece no site quando escolhida', async () => {
    const id = await criar({
      ...coxinha(),
      name: 'Cupcake',
      basePrice: null,
      groups: [
        {
          ...emptyGroup(),
          name: 'Tamanho',
          priceMode: 'replace',
          options: [
            opt('Mini', { price: 4.9, description: 'Aproximadamente 50 gramas' }),
            opt('Tradicional', { price: 8, description: '  ' }),
          ],
        },
        { ...emptyGroup(), name: 'Sabor', options: [opt('Cenoura', { description: ' Massa fofinha de cenoura. ' })] },
      ],
    });
    const p = await noSite(id);
    expect(p.groups[0].options.map((o: { description: string | null }) => o.description)).toEqual([
      'Aproximadamente 50 gramas',
      null, // só espaços = sem descrição
    ]);
    expect(p.groups[1].options[0].description).toBe('Massa fofinha de cenoura.');
    // O cadastro devolve a descrição para editar.
    expect((await cadastro(id)).groups[1]!.options[0]!.description).toBe('Massa fofinha de cenoura.');
  });

  it('C58: regras dos grupos impedem salvar', async () => {
    const res = await op('POST', '/api/painel/catalogo/produtos', {
      ...coxinha(),
      groups: [
        { ...emptyGroup(), name: 'Sabor', options: [] },
        { ...emptyGroup(), name: 'Tamanho', minSelect: 2, maxSelect: 1, options: [opt('A')] },
      ],
    });
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining(['Grupo 1 (Sabor): adicione ao menos uma opção', 'Grupo 2 (Tamanho): o mínimo de escolhas é maior que o máximo']),
    );
  });

  it('C59: editar preço, ordem e nomes mantém os ids das opções (carrinhos continuam valendo)', async () => {
    const id = await criar(torta());
    const f = await cadastro(id);
    const [mini, grande] = f.groups[0]!.options;
    f.groups[0]!.options = [
      { ...grande!, name: 'Mini' }, // troca de nomes entre opções não colide
      { ...mini!, name: 'Grande', weightMaxKg: 1.3 },
    ];
    f.basePrice = 85;
    expect((await op('PUT', `/api/painel/catalogo/produtos/${id}`, f)).status).toBe(200);
    const depois = (await cadastro(id)).groups[0]!.options;
    expect(depois.map((o) => o.id)).toEqual([grande!.id, mini!.id]);
    expect(depois.map((o) => o.name)).toEqual(['Mini', 'Grande']);
    // remover uma opção tira só ela
    f.groups[0]!.options = [depois[0]!];
    await op('PUT', `/api/painel/catalogo/produtos/${id}`, f);
    expect((await cadastro(id)).groups[0]!.options.map((o) => o.id)).toEqual([grande!.id]);
  });
});

describe('Foto compartilhada entre o produto e a cópia (G01)', () => {
  const enviarFoto = async () => {
    const png = await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 180, g: 120, b: 60 } } })
      .png()
      .toBuffer();
    return (await op('POST', '/api/painel/imagens', png, { 'content-type': 'image/png' })).body.url as string;
  };
  const existe = async (url: string) => (await app.browser()('GET', url)).status === 200;
  const duplicar = async (id: number) =>
    (await op('POST', `/api/painel/catalogo/produtos/${id}/duplicar`, {})).body.id as number;

  it('tirar a foto da cópia não apaga a foto do original', async () => {
    const foto = await enviarFoto();
    const original = await criar({ ...coxinha(), photos: [{ url: foto, alt: null }] });
    const copia = await duplicar(original);
    expect((await cadastro(copia)).photos).toEqual([{ url: foto, alt: null }]);

    await op('PUT', `/api/painel/catalogo/produtos/${copia}`, { ...(await cadastro(copia)), photos: [] });
    expect(await existe(foto)).toBe(true);
    expect((await cadastro(original)).photos).toEqual([{ url: foto, alt: null }]);
  });

  it('excluir a cópia não apaga a foto do original nem a das opções', async () => {
    const foto = await enviarFoto();
    const fotoOpcao = await enviarFoto();
    const t = torta();
    const original = await criar({
      ...t,
      photos: [{ url: foto, alt: null }],
      groups: [
        {
          ...t.groups[0]!,
          controlsImage: true,
          options: t.groups[0]!.options.map((o) => ({ ...o, photos: [{ url: fotoOpcao, alt: null }] })),
        },
      ],
    });
    const copia = await duplicar(original);

    expect((await op('DELETE', `/api/painel/catalogo/produtos/${copia}`, {})).status).toBe(200);
    expect(await existe(foto)).toBe(true);
    expect(await existe(fotoOpcao)).toBe(true);
  });

  it('quando ninguém mais usa a foto, ela é apagada (não sobra arquivo)', async () => {
    const foto = await enviarFoto();
    const original = await criar({ ...coxinha(), photos: [{ url: foto, alt: null }] });
    const copia = await duplicar(original);
    await op('DELETE', `/api/painel/catalogo/produtos/${copia}`, {});
    await op('DELETE', `/api/painel/catalogo/produtos/${original}`, {});
    expect(await existe(foto)).toBe(false);
  });

  it('trocar a capa da categoria não apaga a foto que um produto usa', async () => {
    const foto = await enviarFoto();
    await criar({ ...coxinha(), photos: [{ url: foto, alt: null }] });
    await op('PUT', `/api/painel/catalogo/categorias/${salgados}`, { coverImageUrl: foto });
    await op('PUT', `/api/painel/catalogo/categorias/${salgados}`, { coverImageUrl: null });
    expect(await existe(foto)).toBe(true);
  });
});

describe('Várias fotos por produto e por opção (RF76, RN86; C229–C234)', () => {
  const enviarFoto = async () => {
    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 90, g: 60, b: 30 } } })
      .png()
      .toBuffer();
    return (await op('POST', '/api/painel/imagens', png, { 'content-type': 'image/png' })).body.url as string;
  };
  const existe = async (url: string) => (await app.browser()('GET', url)).status === 200;
  const fotos = (urls: string[], alt: (i: number) => string | null = () => null) => urls.map((url, i) => ({ url, alt: alt(i) }));
  const noCardapio = async () => (await site()).produtos as { name: string; imageUrl: string | null; imageAlt: string | null }[];
  const lista = async () => (await op('GET', '/api/painel/catalogo/produtos')).body as { name: string; imageUrl: string | null }[];

  it('C229, C231: grava até 5 fotos na ordem, cada uma com o seu texto; o site e a lista mostram a principal', async () => {
    const urls = [await enviarFoto(), await enviarFoto(), await enviarFoto(), await enviarFoto(), await enviarFoto()];
    const id = await criar({ ...coxinha(), photos: fotos(urls, (i) => (i < 2 ? ` Foto ${i + 1} ` : null)) });
    expect((await cadastro(id)).photos).toEqual(fotos(urls, (i) => (i < 2 ? `Foto ${i + 1}` : null)));
    expect((await noCardapio()).find((p) => p.name === 'Coxinha')).toMatchObject({ imageUrl: urls[0], imageAlt: 'Foto 1' });
    expect((await lista()).find((p) => p.name === 'Coxinha')).toMatchObject({ imageUrl: urls[0] });
  });

  it('C230: reordenar muda a principal no site e na lista', async () => {
    const urls = [await enviarFoto(), await enviarFoto(), await enviarFoto()];
    const id = await criar({ ...coxinha(), photos: fotos(urls) });
    await op('PUT', `/api/painel/catalogo/produtos/${id}`, { ...(await cadastro(id)), photos: fotos([urls[2]!, urls[0]!, urls[1]!]) });
    expect((await cadastro(id)).photos.map((f) => f.url)).toEqual([urls[2], urls[0], urls[1]]);
    expect((await noCardapio()).find((p) => p.name === 'Coxinha')!.imageUrl).toBe(urls[2]);
    expect((await lista()).find((p) => p.name === 'Coxinha')!.imageUrl).toBe(urls[2]);
  });

  it('C232: tirar a principal deixa a seguinte como principal, e a foto tirada sai do banco', async () => {
    const urls = [await enviarFoto(), await enviarFoto(), await enviarFoto()];
    const id = await criar({ ...coxinha(), photos: fotos(urls) });
    await op('PUT', `/api/painel/catalogo/produtos/${id}`, { ...(await cadastro(id)), photos: fotos(urls.slice(1)) });
    expect((await cadastro(id)).photos.map((f) => f.url)).toEqual(urls.slice(1));
    expect(await existe(urls[0]!)).toBe(false);
    expect(await existe(urls[1]!)).toBe(true);
  });

  it('C233: a opção guarda até 3 fotos; o site mostra a principal dela; tirar uma apaga a foto', async () => {
    const urls = [await enviarFoto(), await enviarFoto(), await enviarFoto()];
    const t = torta();
    const grupo = (ph: ReturnType<typeof fotos>) => ({
      ...t.groups[0]!,
      controlsImage: true,
      options: t.groups[0]!.options.map((o, i) => (i === 0 ? { ...o, photos: ph } : o)),
    });
    const id = await criar({ ...t, groups: [grupo(fotos(urls))] });
    const salvo = await cadastro(id);
    expect(salvo.groups[0]!.options[0]!.photos.map((f) => f.url)).toEqual(urls);
    expect((await noSite(id)).groups[0].options[0].imageUrl).toBe(urls[0]);

    const semPrimeira = { ...salvo, groups: [{ ...salvo.groups[0]!, options: salvo.groups[0]!.options.map((o, i) => (i === 0 ? { ...o, photos: o.photos.slice(1) } : o)) }] };
    await op('PUT', `/api/painel/catalogo/produtos/${id}`, semPrimeira);
    expect(await existe(urls[0]!)).toBe(false);
  });

  it('C236, C238: o site recebe todas as fotos, na ordem, com o texto; as da opção só no grupo que troca a foto', async () => {
    const urls = [await enviarFoto(), await enviarFoto(), await enviarFoto(), await enviarFoto()];
    const t = torta();
    const comFotos = (controlsImage: boolean) => ({
      ...t.groups[0]!,
      controlsImage,
      options: t.groups[0]!.options.map((o, i) => (i === 0 ? { ...o, photos: fotos([urls[2]!, urls[3]!], (j) => (j ? 'Fatia' : null)) } : o)),
    });
    const id = await criar({ ...t, photos: fotos([urls[0]!, urls[1]!], (i) => (i ? null : 'Inteira')), groups: [comFotos(true)] });
    const p = await noSite(id);
    expect(p.photos).toEqual([
      { url: urls[0], alt: 'Inteira' },
      { url: urls[1], alt: null },
    ]);
    expect(p.groups[0].options[0].photos).toEqual([
      { url: urls[2], alt: null },
      { url: urls[3], alt: 'Fatia' },
    ]);
    expect(p.groups[0].options[1].photos).toEqual([]);

    await op('PUT', `/api/painel/catalogo/produtos/${id}`, { ...(await cadastro(id)), groups: [comFotos(false)] });
    expect((await noSite(id)).groups[0].options[0].photos).toEqual([]);
  });

  it('C234: o servidor recusa 6 fotos no produto ou 4 numa opção, sem gravar nada', async () => {
    const seis = fotos(Array.from({ length: 6 }, (_, i) => `/api/imagens/${i + 1}`));
    const produto = await op('POST', '/api/painel/catalogo/produtos', { ...coxinha(), photos: seis });
    expect(produto.status).toBe(400);
    expect(produto.body.errors ?? [produto.body.error]).toEqual(['Até 5 fotos por produto']);
    const t = torta();
    const opcao = await op('POST', '/api/painel/catalogo/produtos', {
      ...t,
      groups: [{ ...t.groups[0]!, options: t.groups[0]!.options.map((o) => ({ ...o, photos: seis.slice(0, 4) })) }],
    });
    expect(opcao.status).toBe(400);
    expect(opcao.body.errors ?? [opcao.body.error]).toEqual(['Até 3 fotos por opção']);
    expect(await app.db.select().from(product)).toEqual([]);
  });

  it('excluir o produto apaga as fotos dele e das opções', async () => {
    const [doProduto, daOpcao] = [await enviarFoto(), await enviarFoto()];
    const t = torta();
    const id = await criar({
      ...t,
      photos: fotos([doProduto]),
      groups: [{ ...t.groups[0]!, options: t.groups[0]!.options.map((o) => ({ ...o, photos: fotos([daOpcao]) })) }],
    });
    await op('DELETE', `/api/painel/catalogo/produtos/${id}`, {});
    expect(await existe(doProduto)).toBe(false);
    expect(await existe(daOpcao)).toBe(false);
  });
});

describe('Novo produto', () => {
  it('C60: modelos disponíveis para criar produto', async () => {
    const modelos = (await op('GET', '/api/painel/catalogo/modelos')).body;
    expect(modelos.map((m: { name: string }) => m.name)).toEqual(['Unidade simples', 'Quilo com tamanho']);
    expect(modelos[1]).toMatchObject({ saleUnit: 'KG', groups: [{ name: 'Tamanho', hasWeight: true }] });
  });

  it('C61: duplicar copia grupos e preços, indisponível e sem códigos, logo depois do original', async () => {
    const id = await criar({ ...torta(), pdvCode: '3001' });
    await criar({ ...coxinha(), categoryIds: [tortas], name: 'Torta de Nozes' });
    const res = await op('POST', `/api/painel/catalogo/produtos/${id}/duplicar`, {});
    expect(res.status).toBe(201);
    const copia = await cadastro(res.body.id);
    expect(copia).toMatchObject({ name: 'Torta Macron (cópia)', pdvCode: null, available: false, basePrice: 80 });
    expect(copia.groups[0]!.options.map((o) => o.name)).toEqual(['Mini', 'Grande']);
    const ordem = (await op('GET', '/api/painel/catalogo/produtos')).body
      .filter((p: { categoryIds: number[] }) => p.categoryIds.includes(tortas))
      .sort((a: { posicoes: Record<number, number> }, b: { posicoes: Record<number, number> }) => a.posicoes[tortas]! - b.posicoes[tortas]!)
      .map((p: { name: string }) => p.name);
    expect(ordem).toEqual(['Torta Macron', 'Torta Macron (cópia)', 'Torta de Nozes']);
  });
});

describe('Preço oculto por produto (RF69, RN79; C146, C150)', () => {
  const vulcao = (): ProductForm => ({ ...coxinha(), name: 'Bolo Vulcão', basePrice: 120, minQuantity: 1, priceHidden: true });

  it('C146: o site não recebe o preço do produto nem o das opções; o painel continua com ele e a lista marca', async () => {
    const id = await criar({
      ...vulcao(),
      groups: [{ ...emptyGroup(), name: 'Tamanho', priceMode: 'replace', options: [opt('Grande', { price: 150 })] }],
    });
    const outro = await criar(coxinha());

    const noSiteVulcao = await noSite(id);
    expect(noSiteVulcao).toMatchObject({ basePrice: null, priceHidden: true });
    expect(noSiteVulcao.groups[0].options[0].price).toBeNull();
    expect(JSON.stringify(await site())).not.toContain('150');
    expect(await noSite(outro)).toMatchObject({ basePrice: 1.6 });
    expect(await noSite(outro)).not.toHaveProperty('priceHidden');

    expect(await cadastro(id)).toMatchObject({ basePrice: 120, priceHidden: true });
    expect((await cadastro(id)).groups[0]!.options[0]!.price).toBe(150);
    const lista = (await op('GET', '/api/painel/catalogo/produtos')).body as { id: number; priceHidden: boolean }[];
    expect(lista.find((p) => p.id === id)?.priceHidden).toBe(true);
    expect(lista.find((p) => p.id === outro)?.priceHidden).toBe(false);
  });

  it('desligar a opção volta a mostrar o preço; produto salvo sem o campo fica visível', async () => {
    const id = await criar(vulcao());
    await op('PUT', `/api/painel/catalogo/produtos/${id}`, { ...vulcao(), priceHidden: false });
    expect(await noSite(id)).toMatchObject({ basePrice: 120 });
    const { priceHidden: _, ...semCampo } = coxinha();
    const antigo = await criar(semCampo as ProductForm);
    expect(await cadastro(antigo)).toMatchObject({ priceHidden: false });
  });

  it('C150: com todos os preços ocultos (RF39), nenhum preço sai e nenhum produto fica marcado', async () => {
    const id = await criar(vulcao());
    const outro = await criar(coxinha());
    await op('PUT', '/api/painel/status', { pricesHidden: true });
    try {
      const catalogo = await site();
      expect(catalogo.pricesHidden).toBe(true);
      for (const pid of [id, outro]) {
        const p = catalogo.produtos.find((x: { id: number }) => x.id === pid);
        expect(p.basePrice).toBeNull();
        expect(p).not.toHaveProperty('priceHidden');
      }
    } finally {
      await op('PUT', '/api/painel/status', { pricesHidden: false });
    }
  });

  it('duplicar mantém o preço oculto', async () => {
    const id = await criar(vulcao());
    const res = await op('POST', `/api/painel/catalogo/produtos/${id}/duplicar`, {});
    expect(await cadastro(res.body.id)).toMatchObject({ priceHidden: true, basePrice: 120 });
  });
});

