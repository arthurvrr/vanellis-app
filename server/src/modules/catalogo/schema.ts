// Esquema do catálogo: categoria, produto, grupo de opção, opção e modelo de produto.
// Regras e validações: doc de requisitos, seção "Modelo de produtos e banco de dados".

import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  unique,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

export const category = pgTable('category', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 50 }).notNull().unique(),
  slug: varchar('slug', { length: 50 }).notNull().unique(),
  /** Frase curta da categoria, na entrada e no topo do cardápio (RF52). */
  description: varchar('description', { length: 160 }),
  /** Foto de capa do cartão da entrada; sem capa, vale a do primeiro produto (RF52). */
  coverImageUrl: varchar('cover_image_url', { length: 255 }),
  /** Foto larga no topo da aba (RF102); sem ela, vale a capa (RN98). */
  openingImageUrl: varchar('opening_image_url', { length: 255 }),
  position: integer('position').notNull().default(0),
  /**
   * Cardápio especial (RF16–RF19, RN16–RN19): aparece no site a partir de `visibleFrom`, se não
   * estiver oculto, enquanto alguma das `pickupDates` aceitar pedidos (RF60, RN63); seus produtos
   * só podem ser retirados nessas datas. Validado na API: especial exige início e uma data.
   */
  special: boolean('special').notNull().default(false),
  visibleFrom: date('visible_from', { mode: 'string' }),
  hidden: boolean('hidden').notNull().default(false),
  pickupDates: date('pickup_dates', { mode: 'string' }).array().notNull().default(sql`'{}'::date[]`),
});

export const product = pgTable(
  'product',
  {
    id: serial('id').primaryKey(),
    // Obrigatório conforme o tipo de produto (RN41): validado no painel, não no banco.
    pdvCode: varchar('pdv_code', { length: 20 }).unique(),
    name: varchar('name', { length: 100 }).notNull(),
    description: text('description'),
    saleUnit: varchar('sale_unit', { length: 2 }).notNull(),
    basePrice: numeric('base_price', { precision: 10, scale: 2 }),
    weightMinKg: numeric('weight_min_kg', { precision: 6, scale: 3 }),
    weightMaxKg: numeric('weight_max_kg', { precision: 6, scale: 3 }),
    minQuantity: integer('min_quantity').notNull().default(1),
    leadTimeHours: integer('lead_time_hours'),
    available: boolean('available').notNull().default(true),
    // Preço oculto só deste produto (RF69): o preço fica no banco, mas não vai para o site.
    priceHidden: boolean('price_hidden').notNull().default(false),
  },
  (t) => [
    check('product_sale_unit_check', sql`${t.saleUnit} in ('UN', 'KG')`),
    check('product_min_quantity_check', sql`${t.minQuantity} > 0`),
    check('product_weight_check', sql`${t.weightMaxKg} >= ${t.weightMinKg}`),
  ],
);

/**
 * Seção dentro de um cardápio (RF71, RN81): só organiza o que o cliente vê. O nome não se repete
 * no mesmo cardápio, sem diferenciar maiúsculas; excluir o cardápio exclui as seções dele.
 */
export const menuSection = pgTable(
  'menu_section',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => category.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 50 }).notNull(),
    position: integer('position').notNull().default(0),
  },
  (t) => [
    // Alvo da chave composta de product_category: a seção é sempre do mesmo cardápio do vínculo.
    unique('menu_section_id_category_unique').on(t.id, t.categoryId),
    uniqueIndex('menu_section_category_name_unique').on(t.categoryId, sql`lower(${t.name})`),
  ],
);

/**
 * Produto num cardápio (RF64): um produto pode estar em vários, ou em nenhum, cada um com a sua
 * ordem. É a única ligação entre produto e cardápio (o cardápio principal saiu na migração 0020).
 */
export const productCategory = pgTable(
  'product_category',
  {
    productId: integer('product_id')
      .notNull()
      .references(() => product.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => category.id, { onDelete: 'restrict' }),
    position: integer('position').notNull().default(0),
    /** Seção do produto neste cardápio (RF72); vazio = sem seção (RN80). */
    sectionId: integer('section_id'),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.categoryId] }),
    // A seção é do mesmo cardápio do vínculo. Ao excluir uma seção, a API tira os produtos dela antes.
    foreignKey({
      name: 'product_category_section_fk',
      columns: [t.sectionId, t.categoryId],
      foreignColumns: [menuSection.id, menuSection.categoryId],
    }),
  ],
);

export const optionGroup = pgTable(
  'option_group',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => product.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 50 }).notNull(),
    minSelect: integer('min_select').notNull().default(0),
    maxSelect: integer('max_select').notNull().default(1),
    controlsImage: boolean('controls_image').notNull().default(false),
    /** As opções trocam o preço ('replace'), somam ('add') ou não mexem (null). */
    priceMode: varchar('price_mode', { length: 7 }),
    /** As opções têm faixa de peso (tamanhos de produto por quilo). */
    hasWeight: boolean('has_weight').notNull().default(false),
    /** As opções têm código PDV próprio (produto por unidade com variações, RN41). */
    hasPdv: boolean('has_pdv').notNull().default(false),
    position: integer('position').notNull().default(0),
  },
  (t) => [
    check('option_group_price_mode_check', sql`${t.priceMode} in ('replace', 'add')`),
    check('option_group_select_check', sql`${t.minSelect} >= 0 and ${t.maxSelect} >= 1 and ${t.maxSelect} >= ${t.minSelect}`),
  ],
);

export const option = pgTable(
  'option',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .notNull()
      .references(() => optionGroup.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 50 }).notNull(),
    pdvCode: varchar('pdv_code', { length: 20 }).unique(),
    description: text('description'),
    priceMode: varchar('price_mode', { length: 7 }),
    price: numeric('price', { precision: 10, scale: 2 }),
    weightMinKg: numeric('weight_min_kg', { precision: 6, scale: 3 }),
    weightMaxKg: numeric('weight_max_kg', { precision: 6, scale: 3 }),
    available: boolean('available').notNull().default(true),
    position: integer('position').notNull().default(0),
  },
  (t) => [
    unique('option_group_name_unique').on(t.groupId, t.name),
    check('option_price_mode_check', sql`${t.priceMode} in ('replace', 'add')`),
    check('option_price_check', sql`(${t.priceMode} is null) = (${t.price} is null)`),
    check('option_weight_check', sql`${t.weightMaxKg} >= ${t.weightMinKg}`),
  ],
);

/** Fotos do produto (RF76): a de menor posição é a principal (RN86); até 5, validado no painel. */
export const productPhoto = pgTable('product_photo', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .notNull()
    .references(() => product.id, { onDelete: 'cascade' }),
  url: varchar('url', { length: 255 }).notNull(),
  alt: text('alt'),
  position: integer('position').notNull().default(0),
});

/** Fotos da opção que troca a foto (RF76): até 3, validado no painel. */
export const optionPhoto = pgTable('option_photo', {
  id: serial('id').primaryKey(),
  optionId: integer('option_id')
    .notNull()
    .references(() => option.id, { onDelete: 'cascade' }),
  url: varchar('url', { length: 255 }).notNull(),
  alt: text('alt'),
  position: integer('position').notNull().default(0),
});

/** Modelo de produto: grupos copiados para o produto na criação (RF40). */
export const productTemplate = pgTable('product_template', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 80 }).notNull().unique(),
  saleUnit: varchar('sale_unit', { length: 2 }).notNull(),
  groups: jsonb('groups').notNull(),
});

export const productRelations = relations(product, ({ many }) => ({
  groups: many(optionGroup),
  photos: many(productPhoto),
}));

export const productPhotoRelations = relations(productPhoto, ({ one }) => ({
  product: one(product, { fields: [productPhoto.productId], references: [product.id] }),
}));

export const optionPhotoRelations = relations(optionPhoto, ({ one }) => ({
  option: one(option, { fields: [optionPhoto.optionId], references: [option.id] }),
}));

export const optionGroupRelations = relations(optionGroup, ({ one, many }) => ({
  product: one(product, { fields: [optionGroup.productId], references: [product.id] }),
  options: many(option),
}));

export const optionRelations = relations(option, ({ one, many }) => ({
  group: one(optionGroup, { fields: [option.groupId], references: [optionGroup.id] }),
  photos: many(optionPhoto),
}));
