// Cadastro de produto no painel (etapa 3: RF14, RF29, RF30, RF40, RN41). O mesmo formato e as
// mesmas validações valem na tela (aviso na hora) e no servidor (que recusa o que é erro).
//
// Cada grupo de opção tem três características, como nos modelos de produto:
//  - priceMode: as opções trocam o preço ('replace'), somam ('add') ou não mexem (null);
//  - hasWeight: as opções têm faixa de peso (tamanhos de produto por quilo);
//  - hasPdv: as opções têm código PDV próprio (ex: Cupcake Mini e Tradicional).

import type { PriceMode, SaleUnit } from './catalogo';
import { problemaPreco } from './precos';

/** Uma foto do produto ou da opção (RF76): a primeira da lista é a principal (RN86). */
export interface PhotoForm {
  url: string;
  /** Texto alternativo; sem ele, o site usa o nome do produto. */
  alt: string | null;
}

/** Limites de fotos (RN86): as fotos ficam no próprio banco e no backup. */
export const MAX_FOTOS_PRODUTO = 5;
export const MAX_FOTOS_OPCAO = 3;

/** A lista com a foto `de` levada para a posição `para`; posição fora da lista não muda nada. */
export function moverFoto<T>(fotos: T[], de: number, para: number): T[] {
  if (para < 0 || para >= fotos.length || de === para) return fotos;
  const nova = [...fotos];
  const [foto] = nova.splice(de, 1);
  nova.splice(para, 0, foto!);
  return nova;
}

export interface OptionForm {
  /** Ausente em opção nova. Manter o id preserva os carrinhos dos clientes. */
  id?: number;
  name: string;
  description: string | null;
  /** Fotos da opção que troca a foto, a principal primeiro (RF76). */
  photos: PhotoForm[];
  price: number | null;
  weightMinKg: number | null;
  weightMaxKg: number | null;
  pdvCode: string | null;
  available: boolean;
}

export interface GroupForm {
  id?: number;
  name: string;
  minSelect: number;
  maxSelect: number;
  controlsImage: boolean;
  priceMode: PriceMode | null;
  hasWeight: boolean;
  hasPdv: boolean;
  options: OptionForm[];
}

export interface ProductForm {
  /**
   * Cardápios do produto (RF64). Pode ficar vazio: o produto continua cadastrado, mas fora do
   * site, até ser vinculado (decidido em 26/11/2026). O primeiro é o principal, o que o banco
   * guarda em product.category_id até o PR E4.
   */
  categoryIds: number[];
  /**
   * Seção do produto em cada cardápio dele, pelo id do cardápio (RF72); cardápio ausente = sem
   * seção (RN80). Ausente = nenhuma seção.
   */
  sectionIds?: Record<number, number>;
  name: string;
  description: string | null;
  /** Fotos do produto, a principal primeiro (RF76). */
  photos: PhotoForm[];
  pdvCode: string | null;
  saleUnit: SaleUnit;
  basePrice: number | null;
  weightMinKg: number | null;
  weightMaxKg: number | null;
  minQuantity: number;
  leadTimeHours: number | null;
  available: boolean;
  /** "Ocultar o preço no site" (RF69): o preço continua cadastrado, só não vai para o site. */
  priceHidden: boolean;
  groups: GroupForm[];
}

/** Grupo de um modelo de produto (product_template.groups). */
export interface TemplateGroup {
  name: string;
  minSelect: number;
  maxSelect: number;
  priceMode: PriceMode | null;
  controlsImage: boolean;
  hasWeight: boolean;
  definesPdvCode: boolean;
}

export interface TemplateDTO {
  id: number;
  name: string;
  saleUnit: SaleUnit;
  groups: TemplateGroup[];
}

export const emptyOption = (): OptionForm => ({
  name: '',
  description: null,
  photos: [],
  price: null,
  weightMinKg: null,
  weightMaxKg: null,
  pdvCode: null,
  available: true,
});

export const emptyGroup = (): GroupForm => ({
  name: '',
  minSelect: 1,
  maxSelect: 1,
  controlsImage: false,
  priceMode: null,
  hasWeight: false,
  hasPdv: false,
  options: [],
});

/** Produto novo a partir de um modelo (RF40): grupos montados, faltando as opções. */
export function productFromTemplate(
  t: Pick<TemplateDTO, 'saleUnit' | 'groups'> | null,
  /** Cardápio inicial; `null` = sem cardápio por enquanto. */
  categoryId: number | null,
): ProductForm {
  return {
    categoryIds: categoryId === null ? [] : [categoryId],
    name: '',
    description: null,
    photos: [],
    pdvCode: null,
    saleUnit: t?.saleUnit ?? 'UN',
    basePrice: null,
    weightMinKg: null,
    weightMaxKg: null,
    minQuantity: 1,
    leadTimeHours: null,
    available: true,
    priceHidden: false,
    groups: (t?.groups ?? []).map((g) => ({
      name: g.name,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      controlsImage: g.controlsImage,
      priceMode: g.priceMode,
      hasWeight: g.hasWeight,
      hasPdv: g.definesPdvCode,
      options: [],
    })),
  };
}

/** Cópia para o RF46: mesmos grupos e preços, indisponível, sem ids nem códigos PDV. */
export function duplicateProduct(p: ProductForm): ProductForm {
  return {
    ...p,
    name: `${p.name} (cópia)`.slice(0, 100),
    pdvCode: null,
    available: false,
    groups: p.groups.map(({ id: _g, ...g }) => ({
      ...g,
      options: g.options.map(({ id: _o, ...o }) => ({ ...o, pdvCode: null })),
    })),
  };
}

export interface FormProblems {
  /** Impedem salvar: estrutura do produto. */
  errors: string[];
  /** Não impedem: código PDV ou foto faltando. */
  warnings: string[];
}

const PDV = /^[A-Za-z0-9.-]{1,20}$/;
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const weight = (min: number | null, max: number | null) =>
  // Stryker disable next-line ConditionalExpression,LogicalOperator: null já falha em min > 0 ou max >= min (mutação equivalente)
  min !== null && max !== null &&
  (min > 0 && max >= min && max <= 100);

export function validateProduct(p: ProductForm): FormProblems {
  const errors: string[] = [];
  const warnings: string[] = [];
  const g = (i: number, grp: GroupForm) => `Grupo ${i + 1}${grp.name.trim() ? ` (${grp.name.trim()})` : ''}`;

  // Dados gerais
  // Sem cardápio é permitido (C135); o mesmo cardápio duas vezes, não.
  if (new Set(p.categoryIds).size !== p.categoryIds.length) errors.push('O mesmo cardápio foi escolhido duas vezes');
  if (!p.name.trim()) errors.push('Informe o nome do produto');
  if (p.name.trim().length > 100) errors.push('Nome: até 100 caracteres');
  if (!Number.isInteger(p.minQuantity) || p.minQuantity < 1 || p.minQuantity > 999)
    errors.push('Quantidade mínima: de 1 a 999');
  if (p.leadTimeHours !== null && (!Number.isInteger(p.leadTimeHours) || p.leadTimeHours < 0 || p.leadTimeHours > 720))
    errors.push('Antecedência: de 0 a 720 horas');

  const replaceGroups = p.groups.filter((x) => x.priceMode === 'replace');
  const weightGroups = p.groups.filter((x) => x.hasWeight);
  if (replaceGroups.length > 1) errors.push('Só um grupo pode trocar o preço');
  if (weightGroups.length > 1) errors.push('Só um grupo pode ter faixa de peso');
  if (p.groups.filter((x) => x.controlsImage).length > 1) errors.push('Só um grupo pode trocar a foto');
  if (p.photos.length > MAX_FOTOS_PRODUTO) errors.push(`Até ${MAX_FOTOS_PRODUTO} fotos por produto`);
  // G18: com dois, a mensagem do pedido levaria só o código do primeiro grupo escolhido.
  if (p.groups.filter((x) => x.hasPdv).length > 1) errors.push('Só um grupo pode ter código PDV');

  // Preço base: obrigatório, a menos que um grupo troque o preço. A regra é a mesma da tela de
  // Preços (problemaPreco, G03): maior que zero, até 99999 e no máximo dois dígitos.
  if (p.basePrice === null) {
    if (replaceGroups.length === 0) errors.push('Informe o preço do produto');
  } else {
    const problema = problemaPreco(p.basePrice);
    if (problema) errors.push(`Preço do produto: ${minuscula(problema)}`);
  }

  // Peso (RN23): só por quilo; por quilo precisa no produto ou num grupo
  if (p.saleUnit === 'UN') {
    if (weightGroups.length) errors.push('Faixa de peso só vale para produto vendido por quilo');
  } else {
    const productWeight = p.weightMinKg !== null || p.weightMaxKg !== null;
    if (productWeight && !weight(p.weightMinKg, p.weightMaxKg))
      errors.push('Faixa de peso do produto inválida (mínimo maior que zero e máximo maior ou igual)');
    if (!productWeight && !weightGroups.length)
      errors.push('Produto por quilo precisa de faixa de peso no produto ou num grupo de tamanhos, para a estimativa');
  }

  // Grupos e opções
  const groupNames = new Set<string>();
  p.groups.forEach((grp, i) => {
    const label = g(i, grp);
    // Stryker disable next-line MethodExpression: maiúsculas ou minúsculas dão a mesma comparação sem distinguir caixa
    const key = grp.name.trim().toLowerCase();
    if (!key) errors.push(`${label}: informe o nome`);
    else if (groupNames.has(key)) errors.push(`${label}: já existe outro grupo com esse nome`);
    groupNames.add(key);
    if (!grp.options.length) errors.push(`${label}: adicione ao menos uma opção`);
    if (!Number.isInteger(grp.minSelect) || grp.minSelect < 0) errors.push(`${label}: mínimo de escolhas inválido`);
    if (!Number.isInteger(grp.maxSelect) || grp.maxSelect < 1) errors.push(`${label}: o máximo de escolhas precisa ser ao menos 1`);
    if (grp.minSelect > grp.maxSelect) errors.push(`${label}: o mínimo de escolhas é maior que o máximo`);
    if (grp.options.length && grp.minSelect > grp.options.length)
      errors.push(`${label}: o mínimo de escolhas é maior que o número de opções`);
    if (p.saleUnit === 'KG' && grp.hasPdv) errors.push(`${label}: produto por quilo usa um código só, no produto`);

    const optionNames = new Set<string>();
    grp.options.forEach((o, j) => {
      const ol = `${label}, opção ${o.name.trim() || j + 1}`;
      // Stryker disable next-line MethodExpression: maiúsculas ou minúsculas dão a mesma comparação sem distinguir caixa
      const ok = o.name.trim().toLowerCase();
      if (!ok) errors.push(`${label}: opção ${j + 1} sem nome`);
      else if (optionNames.has(ok)) errors.push(`${label}: duas opções com o nome "${o.name.trim()}"`);
      optionNames.add(ok);
      // Zero só no grupo que soma (um adicional grátis); a mesma regra da tela de Preços.
      const problema = grp.priceMode && problemaPreco(o.price, grp.priceMode);
      if (problema) errors.push(`${ol}: ${minuscula(problema)}`);
      if (grp.hasWeight && !weight(o.weightMinKg, o.weightMaxKg)) errors.push(`${ol}: informe a faixa de peso`);
      if (o.photos.length > MAX_FOTOS_OPCAO) errors.push(`${ol}: até ${MAX_FOTOS_OPCAO} fotos`);
      if (grp.controlsImage && !o.photos.length) warnings.push(`${ol}: sem foto (o cliente vê "Foto em breve")`);
    });
  });

  // Códigos PDV (RN41): formato e repetição dentro do produto; falta é só aviso
  const codes = [p.pdvCode, ...p.groups.flatMap((x) => x.options.map((o) => o.pdvCode))].filter(
    (c): c is string => !!c,
  );
  for (const c of codes) if (!PDV.test(c)) errors.push(`Código PDV "${c}" inválido: use letras, números, ponto ou hífen`);
  const dup = codes.find((c, i) => codes.indexOf(c) !== i);
  if (dup) errors.push(`Código PDV ${dup} repetido neste produto`);

  const pdv = pdvWarning(p);
  if (pdv) warnings.push(pdv);
  if (!p.photos.length) warnings.push('Produto sem foto');

  return { errors, warnings };
}

/** O que o código PDV precisa para um produto: o mínimo para ler os dados do banco também. */
export interface PdvShape {
  saleUnit: SaleUnit;
  pdvCode: string | null;
  groups: { name: string; hasPdv: boolean; options: { pdvCode: string | null }[] }[];
}

/**
 * Falta de código PDV (RN41), ou `null` se o caixa tem código para tudo. Uma regra só para o
 * aviso do editor e para o Início e a lista do painel (G35): com um grupo de código próprio,
 * toda opção dele precisa de código; sem ele (ou por quilo), o produto precisa do seu.
 */
export function pdvWarning(p: PdvShape): string | null {
  const pdvGroup = p.groups.find((x) => x.hasPdv);
  if (p.saleUnit === 'UN' && pdvGroup) {
    const missing = pdvGroup.options.filter((o) => !o.pdvCode).length;
    return missing ? `${missing} ${missing === 1 ? 'opção' : 'opções'} de ${pdvGroup.name || 'grupo'} sem código PDV` : null;
  }
  return p.pdvCode ? null : 'Produto sem código PDV';
}
