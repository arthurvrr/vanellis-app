// Tema do painel (RF77, RF78, RN87–RN89): o modo que o operador escolhe, o modo que vale na tela
// e a conta de contraste do WCAG usada para conferir as cores do tema neutro.

export type ModoPainel = 'claro' | 'escuro' | 'automatico';

/** Onde o navegador de cada aparelho guarda o modo escolhido (RN88). */
export const CHAVE_MODO_PAINEL = 'painel:modo';

const MODOS: readonly string[] = ['claro', 'escuro', 'automatico'];

/** O modo guardado; sem escolha, ou com um valor que não é um dos três, vale o automático. */
export function lerModoPainel(salvo: unknown): ModoPainel {
  return MODOS.includes(salvo as string) ? (salvo as ModoPainel) : 'automatico';
}

/** O modo que vale na tela: o escolhido, ou o do aparelho no automático. */
export function modoEfetivo(modo: ModoPainel, aparelhoEscuro: boolean): 'claro' | 'escuro' {
  if (modo !== 'automatico') return modo;
  return aparelhoEscuro ? 'escuro' : 'claro';
}

/** Os três canais (0–255) de uma cor #rgb ou #rrggbb. */
export function canaisDaCor(cor: string): [number, number, number] {
  const hex = cor.trim();
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Cor inválida: ${cor}`);
  const h = m[1]!.length === 3 ? m[1]!.replace(/./g, (c) => c + c) : m[1]!;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/** Luminância relativa do WCAG 2: cada canal linearizado pela curva sRGB, com pesos diferentes. */
function luminancia(cor: string): number {
  const [r, g, b] = canaisDaCor(cor).map((c) => {
    const s = c / 255;
    // Stryker disable next-line EqualityOperator: equivalente, nenhum canal inteiro (0–255) cai exatamente em 0,04045
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Razão de contraste entre duas cores (1 a 21), na ordem que for (RN89). */
export function razaoDeContraste(cor1: string, cor2: string): number {
  const [clara, escura] = [luminancia(cor1), luminancia(cor2)].sort((a, b) => b - a);
  return (clara! + 0.05) / (escura! + 0.05);
}
