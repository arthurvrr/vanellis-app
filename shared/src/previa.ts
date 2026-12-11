// Prévia do produto no editor do painel (RF91; C200): o formulário, ainda sem salvar, vira o
// produto que o card do site recebe, com as mesmas regras de exibição que o servidor aplica.

import type { OptionDTO, OptionGroupDTO, ProductDTO } from './catalogo';
import { applyHiddenPrices } from './precoOculto';
import type { GroupForm, ProductForm } from './produtoForm';

/** Nome mostrado enquanto o operador ainda não digitou nenhum. */
export const NOME_DA_PREVIA = 'Nome do produto';

/** Número digitado que não é número (ex.: "1,2,3") não aparece na prévia: fica sem valor. */
// Number.isFinite já é falso para null: não precisa conferir null antes.
const valor = (n: number | null): number | null => (Number.isFinite(n) ? n : null);

/** Texto em branco = sem texto, como o site trata uma descrição vazia. */
const texto = (s: string | null): string | null => s?.trim() || null;

/**
 * Grupos e opções novos ainda não têm id; a prévia dá a cada um um id negativo, que não colide
 * com os salvos (sempre positivos) e é estável enquanto a ordem não muda.
 */
const idDoGrupo = (g: GroupForm, gi: number) => g.id ?? -(gi + 1);
const idDaOpcao = (id: number | undefined, gi: number, oi: number) => id ?? -((gi + 1) * 1000 + oi + 1);

function grupo(g: GroupForm, gi: number, kg: boolean): OptionGroupDTO {
  const peso = g.hasWeight && kg;
  return {
    id: idDoGrupo(g, gi),
    name: g.name,
    minSelect: g.minSelect,
    maxSelect: g.maxSelect,
    controlsImage: g.controlsImage,
    options: g.options.map(
      (o, oi): OptionDTO => ({
        id: idDaOpcao(o.id, gi, oi),
        name: o.name,
        pdvCode: g.hasPdv ? o.pdvCode : null,
        description: texto(o.description),
        // Fotos da opção só no grupo que troca a foto, como o site trata (RN85).
        imageUrl: g.controlsImage ? (o.photos[0]?.url ?? null) : null,
        photos: g.controlsImage ? o.photos : [],
        priceMode: g.priceMode,
        price: g.priceMode ? valor(o.price) : null,
        weightMinKg: peso ? valor(o.weightMinKg) : null,
        weightMaxKg: peso ? valor(o.weightMaxKg) : null,
        available: o.available,
      }),
    ),
  };
}

/** O produto como o cliente veria agora, a partir do que está no formulário do editor. */
export function produtoDaPrevia(form: ProductForm): ProductDTO {
  const kg = form.saleUnit === 'KG';
  const produto: ProductDTO = {
    id: 0,
    categoryIds: form.categoryIds,
    pdvCode: form.pdvCode,
    name: form.name.trim() || NOME_DA_PREVIA,
    description: texto(form.description),
    imageUrl: form.photos[0]?.url ?? null,
    imageAlt: form.photos[0]?.alt ?? null,
    photos: form.photos,
    saleUnit: form.saleUnit,
    basePrice: valor(form.basePrice),
    weightMinKg: kg ? valor(form.weightMinKg) : null,
    weightMaxKg: kg ? valor(form.weightMaxKg) : null,
    // O mínimo do seletor de quantidade: sem número válido, 1.
    minQuantity: Math.max(1, valor(form.minQuantity) ?? 1),
    leadTimeHours: valor(form.leadTimeHours),
    available: form.available,
    groups: form.groups.map((g, gi) => grupo(g, gi, kg)),
  };
  // Preço oculto do produto (RF69): os preços saem, como no site.
  if (!form.priceHidden) return produto;
  return applyHiddenPrices({ pricesHidden: false, produtos: [{ ...produto, priceHidden: true }] }).produtos[0]!;
}
