// Modo do painel (RF78, RN88): guardado no navegador de cada aparelho e aplicado no atributo
// data-modo do <html>, que o tema.css usa. O index.html do painel aplica o mesmo modo antes de
// carregar este código, para a tela não piscar no modo errado.
import { CHAVE_MODO_PAINEL, lerModoPainel, modoEfetivo, type ModoPainel } from '@vanellis/shared';

const aparelho = () => window.matchMedia('(prefers-color-scheme: dark)');

export function modoGuardado(): ModoPainel {
  try {
    return lerModoPainel(localStorage.getItem(CHAVE_MODO_PAINEL));
  } catch {
    return 'automatico';
  }
}

/** Avisa a tela (o interruptor) que o modo aplicado mudou. */
export const EVENTO_MODO = 'painel:modo';

export function aplicarModo(modo: ModoPainel = modoGuardado()) {
  document.documentElement.dataset.modo = modoEfetivo(modo, aparelho().matches);
  window.dispatchEvent(new Event(EVENTO_MODO));
}

export function guardarModo(modo: ModoPainel) {
  try {
    localStorage.setItem(CHAVE_MODO_PAINEL, modo);
  } catch {
    // Navegador sem armazenamento (aba anônima restrita): o modo vale só até recarregar.
  }
  aplicarModo(modo);
}

/** Sem escolha guardada, o painel muda junto quando o aparelho troca de modo com a tela aberta. */
export function acompanharAparelho() {
  aparelho().addEventListener('change', () => aplicarModo());
}

/** Barra lateral recolhida no computador (RF80, RN91), guardada no navegador do aparelho. */
const CHAVE_BARRA = 'painel:barra';

export function barraRecolhida(): boolean {
  try {
    return localStorage.getItem(CHAVE_BARRA) === 'recolhida';
  } catch {
    return false;
  }
}

export function guardarBarra(recolhida: boolean) {
  try {
    if (recolhida) localStorage.setItem(CHAVE_BARRA, 'recolhida');
    else localStorage.removeItem(CHAVE_BARRA);
  } catch {
    // Sem armazenamento, vale só até recarregar.
  }
}
