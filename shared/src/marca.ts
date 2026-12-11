// Marca do cardápio (RNF16, RNF17, RN93, RN94). Cada cliente define 4 cores-base, as fontes e o
// arredondamento dos cards na pasta da marca (client/src/marca); daqui saem os outros tons, a cor
// do texto sobre cada cor e as variáveis de CSS que o site usa. O painel não usa nada disto (RN87).
import { canaisDaCor, razaoDeContraste } from './temaPainel';

/** As cores que cada marca escolhe. O resto é calculado a partir delas. */
export interface CoresDaMarca {
  /** Botões, preços, aba ativa: a cor principal. */
  destaque: string;
  /** Faixa do topo, selos e detalhes. */
  apoio: string;
  /** Fundo da página. */
  fundo: string;
  /** Texto corrido, escuro. */
  texto: string;
}

export type TonsDaMarca = ReturnType<typeof calcularTons>;
export type TomDaMarca = keyof TonsDaMarca;

/** O que a marca define para o visual do cardápio. */
export interface VisualDaMarca {
  cores: CoresDaMarca;
  /** Tons fixados à mão quando o calculado não agradar; o contraste continua conferido. */
  ajustes?: Partial<Record<TomDaMarca, string>>;
  /** Nomes das famílias de fonte, já carregadas pela pasta da marca. */
  fontes?: { texto?: string; titulo?: string };
  /** Arredondamento dos cards, em qualquer unidade de CSS ('16px', '0'). */
  raioDoCard?: string;
}

const BRANCO = '#ffffff';
const PRETO = '#000000';
/** Contraste mínimo para texto comum (WCAG AA, RNF08). */
const CONTRASTE_MINIMO = 4.5;
const RAIO_PADRAO = '16px';

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0');

/** Mistura duas cores canal por canal: peso 0 dá `a`, peso 1 dá `b`. */
export function misturar(a: string, b: string, peso: number): string {
  const ca = canaisDaCor(a);
  const cb = canaisDaCor(b);
  return `#${ca.map((c, i) => hex2(c + (cb[i]! - c) * peso)).join('')}`;
}

/** Texto sobre uma cor: branco ou a cor escura da marca, o que der mais contraste (RN93). */
export function textoSobre(cor: string, escura: string): string {
  // Stryker disable next-line EqualityOperator: empate exato entre os dois contrastes não acontece com cores reais
  return razaoDeContraste(BRANCO, cor) >= razaoDeContraste(escura, cor) ? BRANCO : escura;
}

function calcularTons({ destaque, apoio, fundo, texto }: CoresDaMarca) {
  return {
    destaque,
    destaqueEscuro: misturar(destaque, PRETO, 0.15),
    destaqueForte: misturar(destaque, PRETO, 0.43),
    sobreDestaque: textoSobre(destaque, texto),
    apoio,
    apoioClaro: misturar(apoio, BRANCO, 0.2),
    apoioSuave: misturar(apoio, BRANCO, 0.75),
    apoioEscuro: misturar(apoio, PRETO, 0.15),
    sobreApoio: textoSobre(apoio, texto),
    fundo,
    fundoClaro: misturar(fundo, BRANCO, 0.5),
    fundoProfundo: misturar(fundo, apoio, 0.2),
    borda: misturar(fundo, apoio, 0.4),
    texto,
    textoSuave: misturar(texto, fundo, 0.3),
    textoApagado: misturar(texto, fundo, 0.55),
  };
}

/** Todos os tons da marca: as cores-base, os calculados e os fixados à mão (RN93). */
export function tonsDaMarca(cores: CoresDaMarca, ajustes: Partial<Record<TomDaMarca, string>> = {}): TonsDaMarca {
  return { ...calcularTons(cores), ...ajustes };
}

/** Pares de texto e fundo que a marca precisa garantir, na ordem em que são conferidos. */
const PARES: [TomDaMarca, TomDaMarca][] = [
  ['sobreDestaque', 'destaque'],
  ['sobreApoio', 'apoio'],
  ['texto', 'fundo'],
  ['textoSuave', 'fundo'],
  ['destaque', 'fundo'],
];

/** Os pares de texto que ficam abaixo de 4,5:1, com a razão de cada um (RN93, C215). */
export function problemasDeContraste(tons: TonsDaMarca): string[] {
  return PARES.flatMap(([frente, atras]) => {
    const razao = razaoDeContraste(tons[frente], tons[atras]);
    // Stryker disable next-line EqualityOperator: um par de cores com exatamente 4,5:1 é raríssimo; o teste usa 4,54:1
    return razao >= CONTRASTE_MINIMO ? [] : [`${frente} sobre ${atras}: ${razao.toFixed(1)}:1, o mínimo é 4,5:1`];
  });
}

/** Fonte da marca com a do sistema de reserva; sem fonte própria, só a do sistema (RN94). */
export function pilhaDeFonte(fonte: string | undefined): string {
  const sistema = 'system-ui, sans-serif';
  return fonte?.trim() ? `'${fonte}', ${sistema}` : sistema;
}

const kebab = (nome: string) => nome.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`);
const rgb = (cor: string) => canaisDaCor(cor).join(' ');

/**
 * As variáveis de CSS do cardápio (RNF16): um --tom para cada tom, versões em "r g b" para usar
 * com transparência (`rgb(var(--texto-rgb) / 0.1)`), as duas fontes e o arredondamento dos cards.
 */
export function variaveisDaMarca(visual: VisualDaMarca): Record<string, string> {
  const tons = tonsDaMarca(visual.cores, visual.ajustes);
  const fonteTexto = visual.fontes?.texto;
  return {
    ...Object.fromEntries(Object.entries(tons).map(([nome, cor]) => [`--${kebab(nome)}`, cor])),
    '--destaque-rgb': rgb(tons.destaque),
    '--apoio-rgb': rgb(tons.apoio),
    '--borda-rgb': rgb(tons.borda),
    '--texto-rgb': rgb(tons.texto),
    '--fonte-texto': pilhaDeFonte(fonteTexto),
    '--fonte-titulo': pilhaDeFonte(visual.fontes?.titulo ?? fonteTexto),
    '--raio-card': visual.raioDoCard ?? RAIO_PADRAO,
  };
}

// --- RNF17: nada da marca fora da pasta da marca -------------------------------------------

export interface ArquivoDoSite {
  /** Caminho a partir da raiz do projeto, com barras normais. */
  caminho: string;
  conteudo: string;
}

export interface MarcaFixa {
  caminho: string;
  linha: number;
  motivo: string;
  trecho: string;
}

export interface RegrasDaMarca {
  /** Pastas (terminadas em /) ou arquivos onde cor e nome podem aparecer. */
  permitidos: string[];
  /** Nomes do cliente que não podem aparecer fora deles. */
  nomes: string[];
}

const COR_EM_CSS = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(\s*\d/i;
// Em TS e TSX, só a cor entre aspas: âncoras como '#tortas' não são cor.
const COR_EM_CODIGO = /(['"`])#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})\1|\b(?:rgba?|hsla?)\(\s*\d/i;
const PACOTE_DO_PROJETO = /@vanellis\//gi;

function corDoArquivo(caminho: string): RegExp | null {
  if (caminho.endsWith('.css')) return COR_EM_CSS;
  if (/\.(?:tsx?|html|json)$/.test(caminho)) return COR_EM_CODIGO;
  return null;
}

/**
 * Cores escritas direto e o nome do cliente fora dos lugares permitidos (RNF17, C212). Cada
 * achado traz arquivo, linha e o trecho, para o teste apontar onde corrigir.
 */
export function acharMarcaFixa(arquivos: ArquivoDoSite[], regras: RegrasDaMarca): MarcaFixa[] {
  const achados: MarcaFixa[] = [];
  for (const { caminho, conteudo } of arquivos) {
    const cor = corDoArquivo(caminho);
    if (!cor || regras.permitidos.some((p) => caminho.startsWith(p))) continue;
    conteudo.split('\n').forEach((texto, i) => {
      const linha = { caminho, linha: i + 1, trecho: texto.trim() };
      if (cor.test(texto)) achados.push({ ...linha, motivo: 'cor escrita direto' });
      // Stryker disable next-line StringLiteral: o que entra no lugar do pacote não muda a busca do nome
      const semPacotes = texto.replace(PACOTE_DO_PROJETO, '');
      for (const nome of regras.nomes) {
        if (semPacotes.toLowerCase().includes(nome.toLowerCase())) achados.push({ ...linha, motivo: `nome "${nome}"` });
      }
    });
  }
  return achados;
}
