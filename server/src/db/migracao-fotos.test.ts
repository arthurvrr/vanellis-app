// C228: a migração 0024 (várias fotos, RF76) leva a foto de hoje do produto e da opção para as
// tabelas novas, como principal, com o mesmo texto alternativo. Aplica as migrações até a 0023,
// grava um produto no formato antigo e só então aplica a 0024.

import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const pasta = fileURLToPath(new URL('../../drizzle/', import.meta.url));
const journal = JSON.parse(readFileSync(`${pasta}meta/_journal.json`, 'utf8')) as { entries: { tag: string }[] };

async function aplicar(db: PGlite, tag: string) {
  for (const comando of readFileSync(`${pasta}${tag}.sql`, 'utf8').split('--> statement-breakpoint')) {
    if (comando.trim()) await db.exec(comando);
  }
}

describe('migração 0024: várias fotos (C228)', () => {
  it('a foto de hoje vira a principal, com o mesmo texto; sem foto, nada é criado', async () => {
    const db = new PGlite();
    const tags = journal.entries.map((e) => e.tag);
    const fotos = tags.indexOf('0024_varias_fotos');
    for (const tag of tags.slice(0, fotos)) await aplicar(db, tag);

    await db.exec(`
      INSERT INTO product (id, name, sale_unit, image_url, image_alt) VALUES
        (1, 'Torta', 'UN', '/api/imagens/7', 'Torta inteira'),
        (2, 'Pão', 'UN', NULL, NULL);
      INSERT INTO option_group (id, product_id, name) VALUES (1, 1, 'Sabor');
      INSERT INTO option (id, group_id, name, image_url) VALUES (1, 1, 'Limão', '/api/imagens/8'), (2, 1, 'Morango', NULL);
    `);
    await aplicar(db, '0024_varias_fotos');

    const produto = await db.query('SELECT product_id, url, alt, position FROM product_photo ORDER BY id');
    expect(produto.rows).toEqual([{ product_id: 1, url: '/api/imagens/7', alt: 'Torta inteira', position: 0 }]);
    const opcao = await db.query('SELECT option_id, url, alt, position FROM option_photo ORDER BY id');
    expect(opcao.rows).toEqual([{ option_id: 1, url: '/api/imagens/8', alt: null, position: 0 }]);
    const colunas = await db.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name IN ('product', 'option') AND column_name LIKE 'image%'",
    );
    expect(colunas.rows).toEqual([]);
    await db.close();
  });
});
