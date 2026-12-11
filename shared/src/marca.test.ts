// Marca do cardápio (RNF16, RNF17, RN93, RN94): tons calculados das cores-base, contraste,
// variáveis de CSS e o teste que barra cor ou nome fixo fora da pasta da marca.
import { describe, expect, it } from 'vitest';
import {
  acharMarcaFixa,
  misturar,
  pilhaDeFonte,
  problemasDeContraste,
  textoSobre,
  tonsDaMarca,
  variaveisDaMarca,
  type CoresDaMarca,
} from './marca';
import { razaoDeContraste } from './temaPainel';

const VANELLIS: CoresDaMarca = {
  destaque: '#82652f',
  apoio: '#d9b167',
  fundo: '#fbf6ec',
  texto: '#3b2f1c',
};

/** Matiz em graus (0–360) de uma cor #rrggbb, para conferir que um tom é da mesma família. */
function matiz(cor: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

describe('misturar', () => {
  it('peso 0 dá a primeira cor, peso 1 a segunda e o meio fica no meio, canal por canal', () => {
    expect(misturar('#000000', '#ffffff', 0)).toBe('#000000');
    expect(misturar('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(misturar('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(misturar('#ff0000', '#0000ff', 0.25)).toBe('#bf0040');
  });

  it('aceita a forma curta e devolve sempre a longa, em minúsculas', () => {
    expect(misturar('#FFF', '#000', 0)).toBe('#ffffff');
    expect(misturar('#abc', '#abc', 0.3)).toBe('#aabbcc');
  });
});

describe('textoSobre (RN93)', () => {
  it('sobre uma cor escura, o texto é branco', () => {
    expect(textoSobre('#82652f', '#3b2f1c')).toBe('#ffffff');
    expect(textoSobre('#000000', '#3b2f1c')).toBe('#ffffff');
  });

  it('sobre uma cor clara, o texto é a cor escura da marca', () => {
    expect(textoSobre('#f5d76e', '#3b2f1c')).toBe('#3b2f1c');
    expect(textoSobre('#ffffff', '#3b2f1c')).toBe('#3b2f1c');
  });
});

describe('tonsDaMarca (RN93)', () => {
  it('as cores-base passam como vieram e o resto sai delas', () => {
    const t = tonsDaMarca(VANELLIS);
    expect(t.destaque).toBe('#82652f');
    expect(t.apoio).toBe('#d9b167');
    expect(t.fundo).toBe('#fbf6ec');
    expect(t.texto).toBe('#3b2f1c');
    expect(t).toEqual({
      destaque: '#82652f',
      destaqueEscuro: misturar('#82652f', '#000000', 0.15),
      destaqueForte: misturar('#82652f', '#000000', 0.43),
      sobreDestaque: '#ffffff',
      apoio: '#d9b167',
      apoioClaro: misturar('#d9b167', '#ffffff', 0.2),
      apoioSuave: misturar('#d9b167', '#ffffff', 0.75),
      apoioEscuro: misturar('#d9b167', '#000000', 0.15),
      sobreApoio: '#3b2f1c',
      fundo: '#fbf6ec',
      fundoClaro: misturar('#fbf6ec', '#ffffff', 0.5),
      fundoProfundo: misturar('#fbf6ec', '#d9b167', 0.2),
      borda: misturar('#fbf6ec', '#d9b167', 0.4),
      texto: '#3b2f1c',
      textoSuave: misturar('#3b2f1c', '#fbf6ec', 0.3),
      textoApagado: misturar('#3b2f1c', '#fbf6ec', 0.55),
    });
  });

  it('C213: de um destaque escuro, a versão clara e a escura ficam no mesmo matiz e o texto sobre ele é branco', () => {
    const t = tonsDaMarca(VANELLIS);
    expect(Math.abs(matiz(t.destaqueEscuro) - matiz('#82652f'))).toBeLessThan(2);
    expect(Math.abs(matiz(t.destaqueForte) - matiz('#82652f'))).toBeLessThan(2);
    expect(Math.abs(matiz(t.apoioClaro) - matiz('#d9b167'))).toBeLessThan(2);
    expect(t.sobreDestaque).toBe('#ffffff');
    expect(razaoDeContraste(t.sobreDestaque, t.destaque)).toBeGreaterThanOrEqual(4.5);
  });

  it('C214: um destaque amarelo-claro ganha texto escuro, com contraste de pelo menos 4,5:1', () => {
    const t = tonsDaMarca({ ...VANELLIS, destaque: '#f5d76e' });
    expect(t.sobreDestaque).toBe('#3b2f1c');
    expect(razaoDeContraste(t.sobreDestaque, t.destaque)).toBeGreaterThanOrEqual(4.5);
  });

  it('a marca pode fixar um tom à mão, e só ele muda', () => {
    const t = tonsDaMarca(VANELLIS, { textoSuave: '#6d5c3d' });
    expect(t.textoSuave).toBe('#6d5c3d');
    expect(t.textoApagado).toBe(tonsDaMarca(VANELLIS).textoApagado);
  });
});

describe('problemasDeContraste (RN93)', () => {
  it('as cores da Vanellis passam', () => {
    expect(problemasDeContraste(tonsDaMarca(VANELLIS))).toEqual([]);
  });

  it('C215: um tom fixado à mão sem contraste aparece com o par e a razão', () => {
    const t = tonsDaMarca(VANELLIS, { sobreDestaque: '#a08050' });
    expect(problemasDeContraste(t)).toEqual([
      `sobreDestaque sobre destaque: ${razaoDeContraste('#a08050', '#82652f').toFixed(1)}:1, o mínimo é 4,5:1`,
    ]);
  });

  it('confere todos os pares de texto: sobre o destaque, sobre o apoio e sobre o fundo', () => {
    const cinza = '#999999';
    const t = tonsDaMarca(VANELLIS, {
      sobreDestaque: '#82652f',
      sobreApoio: '#d9b167',
      texto: '#fbf6ec',
      textoSuave: '#fbf6ec',
      destaque: cinza,
    });
    const pares = problemasDeContraste(t).map((p) => p.split(':')[0]);
    expect(pares).toEqual([
      'sobreDestaque sobre destaque',
      'sobreApoio sobre apoio',
      'texto sobre fundo',
      'textoSuave sobre fundo',
      'destaque sobre fundo',
    ]);
  });

  it('4,54:1, o cinza mais claro que ainda passa sobre branco, não é problema', () => {
    const t = tonsDaMarca({ destaque: '#000000', apoio: '#ffffff', fundo: '#ffffff', texto: '#767676' }, {
      textoSuave: '#767676',
    });
    expect(problemasDeContraste(t)).toEqual([]);
  });
});

describe('pilhaDeFonte (RN94)', () => {
  it('com fonte própria, ela vem primeiro e a do sistema fica de reserva', () => {
    expect(pilhaDeFonte('LouisGeorgeCafe')).toBe("'LouisGeorgeCafe', system-ui, sans-serif");
  });

  it('sem fonte própria, vale a do sistema', () => {
    expect(pilhaDeFonte(undefined)).toBe('system-ui, sans-serif');
    expect(pilhaDeFonte('  ')).toBe('system-ui, sans-serif');
  });
});

describe('variaveisDaMarca (RNF16, C209)', () => {
  it('a Vanellis vira variáveis de CSS: tons, versões em rgb para transparência, fontes e cantos', () => {
    const v = variaveisDaMarca({
      cores: VANELLIS,
      fontes: { texto: 'LouisGeorgeCafe', titulo: 'Fraunces Variable' },
      raioDoCard: '16px',
    });
    expect(v['--destaque']).toBe('#82652f');
    expect(v['--destaque-escuro']).toBe(misturar('#82652f', '#000000', 0.15));
    expect(v['--sobre-destaque']).toBe('#ffffff');
    expect(v['--texto-apagado']).toBe(tonsDaMarca(VANELLIS).textoApagado);
    expect(v['--destaque-rgb']).toBe('130 101 47');
    expect(v['--apoio-rgb']).toBe('217 177 103');
    expect(v['--texto-rgb']).toBe('59 47 28');
    expect(v['--borda-rgb']).toBe(
      [1, 3, 5].map((i) => parseInt(tonsDaMarca(VANELLIS).borda.slice(i, i + 2), 16)).join(' '),
    );
    expect(v['--fonte-texto']).toBe("'LouisGeorgeCafe', system-ui, sans-serif");
    expect(v['--fonte-titulo']).toBe("'Fraunces Variable', system-ui, sans-serif");
    expect(v['--raio-card']).toBe('16px');
    expect(Object.keys(v)).toHaveLength(16 + 4 + 3);
  });

  it('C209: outra marca muda todas as cores, a fonte e os cantos', () => {
    const vanellis = variaveisDaMarca({ cores: VANELLIS, fontes: { titulo: 'Fraunces Variable' } });
    const outra = variaveisDaMarca({
      cores: { destaque: '#1d4ed8', apoio: '#93c5fd', fundo: '#f8fafc', texto: '#0f172a' },
      fontes: { titulo: 'Playfair Display' },
      raioDoCard: '0',
    });
    // Branco sobre o destaque, a fonte do texto (do sistema nas duas) e os cantos ficam de fora.
    const iguais = ['--sobre-destaque', '--fonte-texto', '--raio-card'];
    for (const nome of Object.keys(vanellis).filter((n) => !iguais.includes(n))) {
      expect(outra[nome], nome).not.toBe(vanellis[nome]);
    }
    expect(outra['--fonte-titulo']).toBe("'Playfair Display', system-ui, sans-serif");
    expect(outra['--raio-card']).toBe('0');
  });

  it('C216: sem fontes nem cantos definidos, vale a fonte do sistema e o canto padrão', () => {
    const v = variaveisDaMarca({ cores: VANELLIS });
    expect(v['--fonte-texto']).toBe('system-ui, sans-serif');
    expect(v['--fonte-titulo']).toBe('system-ui, sans-serif');
    expect(v['--raio-card']).toBe('16px');
  });

  it('sem fonte de títulos, os títulos usam a fonte do texto', () => {
    const v = variaveisDaMarca({ cores: VANELLIS, fontes: { texto: 'Inter' } });
    expect(v['--fonte-titulo']).toBe("'Inter', system-ui, sans-serif");
  });

  it('um tom fixado à mão chega à variável e à versão em rgb', () => {
    const v = variaveisDaMarca({ cores: VANELLIS, ajustes: { texto: '#000000' } });
    expect(v['--texto']).toBe('#000000');
    expect(v['--texto-rgb']).toBe('0 0 0');
  });
});

describe('acharMarcaFixa (RNF17, C212)', () => {
  const regras = { permitidos: ['client/src/marca/', 'client/src/styles/cores.css'], nomes: ['Vanellis'] };
  const achar = (caminho: string, conteudo: string) => acharMarcaFixa([{ caminho, conteudo }], regras);

  it('aponta cor escrita direto em CSS, com arquivo, linha e trecho', () => {
    expect(achar('client/src/styles/global.css', '.a {\n  color: #82652f;\n}')).toEqual([
      { caminho: 'client/src/styles/global.css', linha: 2, motivo: 'cor escrita direto', trecho: 'color: #82652f;' },
    ]);
  });

  it('pega as formas curta, longa e com transparência, e rgb, rgba, hsl e hsla com números', () => {
    const css = [
      'color: #fff;',
      'color: #FFFFFF;',
      'color: #ffffff80;',
      'color: rgb(130, 101, 47);',
      'color: rgba(0,0,0,.5);',
      'color: hsl(40 50% 30%);',
      'color: hsla(40, 50%, 30%, 0.5);',
      'color: rgb( 130, 101, 47 );',
    ].join('\n');
    expect(achar('client/src/a.css', css).map((p) => p.linha)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('em CSS, variáveis da marca dentro de rgb() não contam', () => {
    expect(achar('client/src/a.css', 'box-shadow: 0 1px 2px rgb(var(--texto-rgb) / 0.06);')).toEqual([]);
    expect(achar('client/src/a.css', 'color: var(--destaque);')).toEqual([]);
  });

  it('em TS e TSX, só conta a cor entre aspas: âncoras como #tortas e #cafe ficam de fora', () => {
    expect(achar('client/src/A.tsx', "const c = '#82652f';").map((p) => p.motivo)).toEqual(['cor escrita direto']);
    expect(achar('client/src/A.tsx', 'const c = "#fff";')).toHaveLength(1);
    expect(achar('client/src/A.tsx', 'const c = `#abcdef`;')).toHaveLength(1);
    expect(achar('client/src/A.tsx', "window.location.hash = '#tortas';")).toEqual([]);
    expect(achar('client/src/A.tsx', "href='#cafe-da-manha'")).toEqual([]);
    expect(achar('client/src/A.tsx', 'ctx.fillStyle = rgb(0, 0, 0);')).toHaveLength(1);
    expect(achar('client/src/A.tsx', "const c = '#ffffff80';")).toHaveLength(1);
    expect(achar('client/src/A.tsx', "const c = 'hsl( 40 50% 30%)';")).toHaveLength(1);
    expect(achar('client/src/a.ts', "const c = '#fff';")).toHaveLength(1);
    expect(achar('client/src/dados.json', '{ "c": "#fff" }')).toHaveLength(1);
  });

  it('aponta o nome do cliente em qualquer arquivo, sem diferenciar maiúsculas', () => {
    expect(achar('client/src/App.tsx', '<h1>VANELLIS</h1>')).toEqual([
      { caminho: 'client/src/App.tsx', linha: 1, motivo: 'nome "Vanellis"', trecho: '<h1>VANELLIS</h1>' },
    ]);
    expect(achar('client/index.html', '<title>Vanellis Padaria</title>')).toHaveLength(1);
  });

  it('o nome dos pacotes do projeto (@vanellis/shared) não conta', () => {
    expect(achar('client/src/App.tsx', "import { x } from '@vanellis/shared';")).toEqual([]);
  });

  it('a mesma cor ou nome dentro da pasta da marca ou da paleta fixa passa', () => {
    expect(achar('client/src/marca/marca.json', '"destaque": "#82652f", "nome": "Vanellis"')).toEqual([]);
    expect(achar('client/src/styles/cores.css', '--branco: #fff;')).toEqual([]);
  });

  it('arquivos de outros tipos (imagens, fontes) não são lidos', () => {
    expect(achar('client/src/a.svg', '<path fill="#fff"/> Vanellis')).toEqual([]);
    expect(achar('client/src/a.ts.png', "'#fff' Vanellis")).toEqual([]);
  });

  it('linha com cor e nome aparece duas vezes, uma por motivo', () => {
    expect(achar('client/src/a.css', '/* Vanellis */ color: #fff;').map((p) => p.motivo)).toEqual([
      'cor escrita direto',
      'nome "Vanellis"',
    ]);
  });

  it('sem nada fixo, não há problema', () => {
    expect(acharMarcaFixa([], regras)).toEqual([]);
    expect(achar('client/src/a.css', '.a { color: var(--texto); }')).toEqual([]);
  });
});
