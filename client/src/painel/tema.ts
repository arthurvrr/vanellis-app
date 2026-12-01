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

export function aplicarModo(modo: ModoPainel = modoGuardado()) {
  document.documentElement.dataset.modo = modoEfetivo(modo, aparelho().matches);
}

export function guardarModo(modo: ModoPainel) {
  try {
    localStorage.setItem(CHAVE_MODO_PAINEL, modo);
  } catch {
    // Navegador sem armazenamento (aba anônima restrita): o modo vale só até recarregar.
  }
  aplicarModo(modo);
}

/** No automático, o painel muda junto quando o aparelho troca de modo com a tela aberta. */
export function acompanharAparelho() {
  aparelho().addEventListener('change', () => aplicarModo());
}
