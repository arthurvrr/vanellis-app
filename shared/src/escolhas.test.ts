// Grupos de escolha nos detalhes do produto (RN95, RN96): a pista de cada grupo e a frase do
// grupo que falta.
import { describe, expect, it } from 'vitest';
import { fraseDaFalta, pistaDoGrupo } from './escolhas';

const grupo = (name: string, minSelect: number, maxSelect: number) => ({ name, minSelect, maxSelect });

describe('pistaDoGrupo (RN95, C220)', () => {
  it('obrigatório com mínimo igual ao máximo: quantas escolher', () => {
    expect(pistaDoGrupo(grupo('Tamanho', 1, 1))).toBe('Obrigatório · escolha 1');
    expect(pistaDoGrupo(grupo('Sabores', 2, 2))).toBe('Obrigatório · escolha 2');
  });

  it('obrigatório com espaço para mais: a faixa', () => {
    expect(pistaDoGrupo(grupo('Sabores', 2, 3))).toBe('Obrigatório · escolha de 2 a 3');
    expect(pistaDoGrupo(grupo('Sabores', 1, 4))).toBe('Obrigatório · escolha de 1 a 4');
  });

  it('opcional: só "Opcional", ou até quantas', () => {
    expect(pistaDoGrupo(grupo('Vela', 0, 1))).toBe('Opcional');
    expect(pistaDoGrupo(grupo('Decoração', 0, 2))).toBe('Opcional · até 2');
  });
});

describe('fraseDaFalta (RN96, C218)', () => {
  it('uma escolha: "uma opção", com o nome do grupo em minúsculas', () => {
    expect(fraseDaFalta(grupo('Tamanho', 1, 1))).toBe('Escolha uma opção de tamanho para continuar');
    expect(fraseDaFalta(grupo('Tamanho', 1, 3))).toBe('Escolha uma opção de tamanho para continuar');
  });

  it('mínimo maior que 1: quantas opções', () => {
    expect(fraseDaFalta(grupo('Sabores', 2, 3))).toBe('Escolha 2 opções de sabores para continuar');
  });
});
