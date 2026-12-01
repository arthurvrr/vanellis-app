// Tema do painel (RF78, RN88, RN89): modo guardado, modo que vale na tela e contraste das cores.
import { describe, expect, it } from 'vitest';
import { CHAVE_MODO_PAINEL, lerModoPainel, modoEfetivo, razaoDeContraste } from './temaPainel';

describe('CHAVE_MODO_PAINEL (RN88)', () => {
  it('é a chave que o index.html do painel lê antes de a tela aparecer', () => {
    expect(CHAVE_MODO_PAINEL).toBe('painel:modo');
  });
});

describe('lerModoPainel (RN88)', () => {
  it('aceita os três modos guardados', () => {
    expect(lerModoPainel('claro')).toBe('claro');
    expect(lerModoPainel('escuro')).toBe('escuro');
    expect(lerModoPainel('automatico')).toBe('automatico');
  });

  it('sem escolha, ou com um valor estranho guardado, vale o automático', () => {
    expect(lerModoPainel(null)).toBe('automatico');
    expect(lerModoPainel(undefined)).toBe('automatico');
    expect(lerModoPainel('')).toBe('automatico');
    expect(lerModoPainel('Escuro')).toBe('automatico');
    expect(lerModoPainel('dark')).toBe('automatico');
    expect(lerModoPainel(1)).toBe('automatico');
  });
});

describe('modoEfetivo (RF78, RN88)', () => {
  it('claro e escuro valem como foram escolhidos, seja qual for o aparelho', () => {
    expect(modoEfetivo('claro', true)).toBe('claro');
    expect(modoEfetivo('claro', false)).toBe('claro');
    expect(modoEfetivo('escuro', true)).toBe('escuro');
    expect(modoEfetivo('escuro', false)).toBe('escuro');
  });

  it('o automático segue o aparelho', () => {
    expect(modoEfetivo('automatico', true)).toBe('escuro');
    expect(modoEfetivo('automatico', false)).toBe('claro');
  });
});

describe('razaoDeContraste (RN89)', () => {
  it('preto no branco é o máximo, 21:1, e a ordem das cores não importa', () => {
    expect(razaoDeContraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(razaoDeContraste('#ffffff', '#000000')).toBeCloseTo(21, 5);
  });

  it('a mesma cor dos dois lados é 1:1', () => {
    expect(razaoDeContraste('#82652f', '#82652f')).toBeCloseTo(1, 5);
  });

  it('confere com valores de referência do WCAG', () => {
    // Cinza #767676 no branco é o cinza mais claro que ainda passa no AA (4,54:1).
    expect(razaoDeContraste('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    // Vermelho puro no branco: 4,00:1 (cada canal pesa diferente na luminância).
    expect(razaoDeContraste('#ff0000', '#ffffff')).toBeCloseTo(4, 2);
    expect(razaoDeContraste('#00ff00', '#000000')).toBeCloseTo(15.3, 1);
    expect(razaoDeContraste('#0000ff', '#ffffff')).toBeCloseTo(8.59, 2);
    // Abaixo e acima do ponto de corte da curva sRGB (0,03928 × 255 ≈ 10).
    expect(razaoDeContraste('#0a0a0a', '#000000')).toBeCloseTo(1.06, 2);
    expect(razaoDeContraste('#0b0b0b', '#000000')).toBeCloseTo(1.07, 2);
  });

  it('aceita a forma curta, letras maiúsculas e espaços em volta, como o navegador devolve', () => {
    expect(razaoDeContraste('#fff', '#000')).toBeCloseTo(21, 5);
    expect(razaoDeContraste(' #FFFFFF ', '#000000')).toBeCloseTo(21, 5);
  });

  it('recusa o que não é cor hexadecimal', () => {
    for (const ruim of ['', 'white', '#ffff', '#fffffff', 'ffffff', '#ggg', 'rgb(0, 0, 0)', '#fff #000']) {
      expect(() => razaoDeContraste(ruim, '#000000')).toThrow(`Cor inválida: ${ruim}`);
      expect(() => razaoDeContraste('#000000', ruim)).toThrow(`Cor inválida: ${ruim}`);
    }
  });
});
