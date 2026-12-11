import { describe, expect, it } from 'vitest';
import { NOME_DA_PREVIA, produtoDaPrevia } from './previa';
import { emptyGroup, emptyOption, productFromTemplate, type GroupForm, type ProductForm } from './produtoForm';

const base = (p: Partial<ProductForm> = {}): ProductForm => ({
  ...productFromTemplate(null, 1),
  name: 'Torta Baixa',
  description: 'Base crocante',
  photos: [
    { url: '/p.webp', alt: 'Torta' },
    { url: '/p2.webp', alt: 'Fatia' },
  ],
  pdvCode: '1001',
  basePrice: 159,
  minQuantity: 1,
  ...p,
});
const opt = (name: string, o: Partial<ReturnType<typeof emptyOption>> = {}) => ({ ...emptyOption(), name, ...o });
const grp = (g: Partial<GroupForm>): GroupForm => ({ ...emptyGroup(), name: 'Sabor', ...g });

describe('prévia do produto no editor (RF91, C200)', () => {
  it('copia o que o card mostra, sem esperar salvar', () => {
    const p = produtoDaPrevia(base({ categoryIds: [3, 4], leadTimeHours: 48, available: false }));
    expect(p).toEqual({
      id: 0,
      categoryIds: [3, 4],
      pdvCode: '1001',
      name: 'Torta Baixa',
      description: 'Base crocante',
      imageUrl: '/p.webp',
      imageAlt: 'Torta',
      photos: [
        { url: '/p.webp', alt: 'Torta' },
        { url: '/p2.webp', alt: 'Fatia' },
      ],
      saleUnit: 'UN',
      basePrice: 159,
      weightMinKg: null,
      weightMaxKg: null,
      minQuantity: 1,
      leadTimeHours: 48,
      available: false,
      groups: [],
    });
    expect('priceHidden' in p).toBe(false);
  });

  it('sem nome mostra um nome provisório; nome e descrição vêm sem espaços sobrando', () => {
    expect(produtoDaPrevia(base({ name: '   ' })).name).toBe(NOME_DA_PREVIA);
    expect(NOME_DA_PREVIA).toBe('Nome do produto');
    expect(produtoDaPrevia(base({ name: ' Coxinha ' })).name).toBe('Coxinha');
    expect(produtoDaPrevia(base({ description: '  ' })).description).toBeNull();
    expect(produtoDaPrevia(base({ description: null })).description).toBeNull();
    expect(produtoDaPrevia(base({ description: ' Crocante ' })).description).toBe('Crocante');
  });

  it('número inválido enquanto digita fica sem valor; quantidade mínima vale ao menos 1', () => {
    const p = produtoDaPrevia(base({ basePrice: Number.NaN, leadTimeHours: Number.NaN, minQuantity: Number.NaN }));
    expect(p.basePrice).toBeNull();
    expect(p.leadTimeHours).toBeNull();
    expect(p.minQuantity).toBe(1);
    expect(produtoDaPrevia(base({ basePrice: Number.POSITIVE_INFINITY })).basePrice).toBeNull();
    expect(produtoDaPrevia(base({ basePrice: null })).basePrice).toBeNull();
    expect(produtoDaPrevia(base({ minQuantity: 0 })).minQuantity).toBe(1);
    expect(produtoDaPrevia(base({ minQuantity: 25 })).minQuantity).toBe(25);
  });

  it('faixa de peso do produto só por quilo', () => {
    const kg = produtoDaPrevia(base({ saleUnit: 'KG', weightMinKg: 1.5, weightMaxKg: 2 }));
    expect([kg.weightMinKg, kg.weightMaxKg]).toEqual([1.5, 2]);
    const un = produtoDaPrevia(base({ saleUnit: 'UN', weightMinKg: 1.5, weightMaxKg: 2 }));
    expect([un.weightMinKg, un.weightMaxKg]).toEqual([null, null]);
    expect(produtoDaPrevia(base({ saleUnit: 'KG', weightMinKg: Number.NaN })).weightMinKg).toBeNull();
    expect(produtoDaPrevia(base({ saleUnit: 'KG', weightMaxKg: Number.NaN })).weightMaxKg).toBeNull();
  });

  it('cada opção leva só o que o grupo dela usa', () => {
    const g = grp({
      id: 7,
      minSelect: 0,
      maxSelect: 2,
      controlsImage: false,
      priceMode: null,
      hasWeight: true,
      hasPdv: false,
      options: [
        opt('Mini', {
          id: 70,
          description: '  ',
          photos: [{ url: '/o.webp', alt: null }],
          price: 10,
          weightMinKg: 1,
          weightMaxKg: 2,
          pdvCode: '9',
          available: false,
        }),
      ],
    });
    const [grupo] = produtoDaPrevia(base({ saleUnit: 'UN', groups: [g] })).groups;
    expect(grupo).toEqual({
      id: 7,
      name: 'Sabor',
      minSelect: 0,
      maxSelect: 2,
      controlsImage: false,
      options: [
        {
          id: 70,
          name: 'Mini',
          pdvCode: null,
          description: null,
          imageUrl: null,
          photos: [],
          priceMode: null,
          price: null,
          weightMinKg: null,
          weightMaxKg: null,
          available: false,
        },
      ],
    });
  });

  it('com o grupo usando preço, peso, PDV e foto, a opção leva tudo', () => {
    const g = grp({
      controlsImage: true,
      priceMode: 'add',
      hasWeight: true,
      hasPdv: true,
      options: [opt('Grande', { description: ' 3 kg ', photos: [{ url: '/g.webp', alt: null }, { url: '/g2.webp', alt: null }], price: 5, weightMinKg: 2.6, weightMaxKg: 3, pdvCode: '77' })],
    });
    const o = produtoDaPrevia(base({ saleUnit: 'KG', groups: [g] })).groups[0]!.options[0]!;
    expect(o).toMatchObject({
      description: '3 kg',
      imageUrl: '/g.webp',
      photos: [
        { url: '/g.webp', alt: null },
        { url: '/g2.webp', alt: null },
      ],
      priceMode: 'add',
      price: 5,
      weightMinKg: 2.6,
      weightMaxKg: 3,
      pdvCode: '77',
      available: true,
    });
    const sujo = grp({ priceMode: 'replace', hasWeight: true, options: [opt('X', { price: Number.NaN, weightMinKg: Number.NaN, weightMaxKg: Number.NaN })] });
    const x = produtoDaPrevia(base({ saleUnit: 'KG', groups: [sujo] })).groups[0]!.options[0]!;
    expect([x.price, x.weightMinKg, x.weightMaxKg]).toEqual([null, null, null]);
  });

  it('grupos e opções novos ganham ids negativos e diferentes entre si', () => {
    const p = produtoDaPrevia(
      base({
        groups: [
          grp({ options: [opt('A'), opt('B')] }),
          grp({ id: 5, options: [opt('C'), opt('D', { id: 9 })] }),
        ],
      }),
    );
    expect(p.groups.map((g) => g.id)).toEqual([-1, 5]);
    expect(p.groups.map((g) => g.options.map((o) => o.id))).toEqual([
      [-1001, -1002],
      [-2001, 9],
    ]);
  });

  it('preço oculto do produto: os preços saem, como no site (RF69)', () => {
    const g = grp({ priceMode: 'add', options: [opt('Calda', { price: 3 })] });
    const p = produtoDaPrevia(base({ priceHidden: true, groups: [g] }));
    expect(p.priceHidden).toBe(true);
    expect(p.basePrice).toBeNull();
    expect(p.groups[0]!.options[0]!.price).toBeNull();
    expect(p.name).toBe('Torta Baixa');
  });

  it('C231: o card usa a foto principal, com o texto dela; sem fotos, fica sem foto', () => {
    expect(produtoDaPrevia(base())).toMatchObject({ imageUrl: '/p.webp', imageAlt: 'Torta' });
    expect(produtoDaPrevia(base({ photos: [] }))).toMatchObject({ imageUrl: null, imageAlt: null });
    const g = grp({ controlsImage: true, options: [opt('Grande')] });
    expect(produtoDaPrevia(base({ groups: [g] })).groups[0]!.options[0]!.imageUrl).toBeNull();
  });

  it('C240: a galeria da prévia recebe todas as fotos; a opção só se o grupo troca a foto', () => {
    expect(produtoDaPrevia(base({ photos: [] })).photos).toEqual([]);
    const fotos = [{ url: '/o.webp', alt: 'Banoffee' }];
    const troca = grp({ controlsImage: true, options: [opt('Banoffee', { photos: fotos })] });
    expect(produtoDaPrevia(base({ groups: [troca] })).groups[0]!.options[0]!.photos).toEqual(fotos);
    const naoTroca = grp({ controlsImage: false, options: [opt('Banoffee', { photos: fotos })] });
    expect(produtoDaPrevia(base({ groups: [naoTroca] })).groups[0]!.options[0]!.photos).toEqual([]);
  });
});
