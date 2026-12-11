/// <reference types="node" />
// RNF17 (C212): no código do site, cor escrita direto e o nome do cliente só aparecem na pasta da
// marca e na paleta fixa (styles/cores.css). O painel tem o próprio tema neutro (RN87) e fica de
// fora. Se este teste falhar, troque a cor por uma variável (--destaque, --texto…) ou leve o
// texto para client/src/marca.
import { acharMarcaFixa, problemasDeContraste, tonsDaMarca } from '@vanellis/shared';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import marca from './marca/marca.json';

const RAIZ = join(import.meta.dirname, '..', '..');

function arquivos(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? arquivos(join(pasta, e.name)) : [join(pasta, e.name)],
  );
}

describe('marca do cardápio', () => {
  it('nenhuma cor nem o nome do cliente fora da pasta da marca (RNF17)', () => {
    const caminhos = [...arquivos(join(RAIZ, 'client', 'src')), join(RAIZ, 'client', 'index.html')];
    const achados = acharMarcaFixa(
      caminhos.map((c) => ({ caminho: relative(RAIZ, c).split('\\').join('/'), conteudo: readFileSync(c, 'utf8') })),
      {
        permitidos: ['client/src/marca/', 'client/src/painel/', 'client/src/styles/cores.css'],
        // Nome e id costumam ser a mesma palavra: um achado só por linha.
        nomes: [...new Set([marca.nome, marca.id].map((n) => n.toLowerCase()))],
      },
    );
    expect(achados.map((a) => `${a.caminho}:${a.linha} ${a.motivo}: ${a.trecho}`)).toEqual([]);
  });

  it('as cores da marca têm contraste de pelo menos 4,5:1 nos textos (RN93)', () => {
    expect(problemasDeContraste(tonsDaMarca(marca.cores, marca.ajustes))).toEqual([]);
  });
});
