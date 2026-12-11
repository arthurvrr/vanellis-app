// Marca do cliente (RNF16): tudo o que identifica a empresa no cardápio fica nesta pasta, e o
// resto do site não sabe qual é o cliente. Para outro cliente, troque esta pasta: marca.json
// (nome, cores, fontes, cantos), marca.css (arquivos das fontes) e as imagens.
//
// marca.json fica separado porque o vite.config.ts também o lê, para o título da página.
import type { VisualDaMarca } from '@vanellis/shared';
import dados from './marca.json';
import destaque1600 from './imagens/salgados-1600.webp';
import destaque800 from './imagens/salgados-800.webp';
import './marca.css';

export interface Marca extends VisualDaMarca {
  /** Identificador curto, usado nas chaves guardadas no navegador. Não mude depois de no ar. */
  id: string;
  nome: string;
  /** Título da aba do navegador. */
  titulo: string;
  /** Logotipo em imagem; sem ele, o topo mostra o nome em texto (RN94). */
  logotipo?: string;
  /** Foto grande da tela de entrada. */
  fotoDeDestaque: { src: string; srcSet: string; alt: string };
}

export const marca: Marca = {
  ...dados,
  fotoDeDestaque: {
    src: destaque1600,
    srcSet: `${destaque800} 800w, ${destaque1600} 1600w`,
    alt: dados.fotoDeDestaque.alt,
  },
};
