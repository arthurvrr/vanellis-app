import { sql } from 'drizzle-orm';
import type { DB } from '../client';
import { kg, money } from '../conversao';
import { category, option, optionGroup, optionPhoto, product, productCategory, productPhoto, productTemplate } from '../schema';
import type { SeedCatalogo } from './types';


/** Apaga e recria categorias, produtos, grupos, opções e modelos numa transação. */
export async function loadCatalogo(db: DB, seed: SeedCatalogo): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`TRUNCATE ${option}, ${optionGroup}, ${product}, ${category}, ${productTemplate} RESTART IDENTITY CASCADE`,
    );

    const categoryIds = new Map<number, number>();
    for (const c of seed.categorias) {
      const [row] = await tx
        .insert(category)
        .values({ name: c.name, slug: c.slug, description: c.description ?? null, position: c.position })
        .returning({ id: category.id });
      categoryIds.set(c.protoId, row!.id);
    }

    for (const p of seed.produtos) {
      const [row] = await tx
        .insert(product)
        .values({
          pdvCode: p.pdvCode ?? null,
          name: p.name,
          description: p.description,
          saleUnit: p.saleUnit,
          basePrice: money(p.basePrice),
          weightMinKg: kg(p.weightMinKg),
          weightMaxKg: kg(p.weightMaxKg),
          minQuantity: p.minQuantity,
        })
        .returning({ id: product.id });
      // O arquivo de carga tem uma foto por produto e por opção: vira a principal (RF76).
      if (p.imageUrl) await tx.insert(productPhoto).values({ productId: row!.id, url: p.imageUrl, alt: p.imageAlt });
      await tx
        .insert(productCategory)
        .values({ productId: row!.id, categoryId: categoryIds.get(p.categoryProtoId)!, position: p.position });

      for (const [gi, g] of p.groups.entries()) {
        const [group] = await tx
          .insert(optionGroup)
          .values({
            productId: row!.id,
            name: g.name,
            minSelect: g.minSelect,
            maxSelect: g.maxSelect,
            controlsImage: g.controlsImage,
            // Características do grupo tiradas das opções (o editor do painel usa estas colunas).
            priceMode: g.options.find((o) => o.priceMode)?.priceMode ?? null,
            hasWeight: g.options.some((o) => o.weightMinKg != null),
            hasPdv: g.options.some((o) => o.pdvCode),
            position: gi,
          })
          .returning({ id: optionGroup.id });

        if (g.options.length) {
          const opcoes = await tx.insert(option).values(
            g.options.map((o, oi) => ({
              groupId: group!.id,
              name: o.name,
              pdvCode: o.pdvCode ?? null,
              description: o.description ?? null,
              priceMode: o.priceMode ?? null,
              price: money(o.price),
              weightMinKg: kg(o.weightMinKg),
              weightMaxKg: kg(o.weightMaxKg),
              position: oi,
            })),
          ).returning({ id: option.id });
          const fotos = g.options.flatMap((o, oi) => (o.imageUrl ? [{ optionId: opcoes[oi]!.id, url: o.imageUrl }] : []));
          if (fotos.length) await tx.insert(optionPhoto).values(fotos);
        }
      }
    }

    if (seed.modelos.length) {
      await tx.insert(productTemplate).values(seed.modelos);
    }
  });
}
