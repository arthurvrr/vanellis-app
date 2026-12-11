import { variaveisDaMarca } from '@vanellis/shared';
import { marca } from '../marca/marca';

/** Põe as cores, fontes e cantos da marca nas variáveis de CSS do site, antes da primeira tela (RNF16). */
export function aplicarMarca(raiz: HTMLElement = document.documentElement) {
  for (const [nome, valor] of Object.entries(variaveisDaMarca(marca))) raiz.style.setProperty(nome, valor);
}
