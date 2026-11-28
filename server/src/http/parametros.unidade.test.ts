// Parâmetros do endereço e respostas de erro (RNF15; G13, G14; C165–C168): regras puras, sem banco.

import { describe, expect, it } from 'vitest';
import { dataValida, idValido, respostaDeErro } from './parametros';

describe('id no endereço (C165)', () => {
  it('aceita um inteiro positivo', () => {
    expect(idValido('1')).toBe(1);
    expect(idValido('42')).toBe(42);
    expect(idValido('2147483647')).toBe(2147483647);
  });

  it('recusa texto, zero, negativo, decimal, espaço e números maiores que o serial do banco', () => {
    for (const s of ['abc', '', '0', '-1', '1.5', ' 1', '1 ', '1e3', '0x1', '01', '2147483648', '99999999999']) {
      expect(idValido(s), s).toBeNull();
    }
  });
});

describe('data no endereço (C166)', () => {
  it('aceita AAAA-MM-DD de um dia que existe', () => {
    expect(dataValida('2026-12-24')).toBe(true);
    expect(dataValida('2028-02-29')).toBe(true);
  });

  it('recusa formato errado e dia que não existe', () => {
    for (const s of ['amanha', '', '+002026-12-24', '20261224', '2026-13-01', '2026-12-32', '2026-02-29', '2026-1-01', '2026-12-24T00:00', ' 2026-12-24', '2026-00-10', '2026-12-00']) {
      expect(dataValida(s), s).toBe(false);
    }
  });
});

describe('resposta de erro (C167, C168)', () => {
  it('JSON malformado vira 400 com mensagem, sem log de erro interno', () => {
    expect(respostaDeErro({ type: 'entity.parse.failed', status: 400 })).toEqual({
      status: 400,
      error: 'Os dados enviados não são um JSON válido',
      interno: false,
    });
  });

  it('corpo grande demais vira 413 com mensagem, sem log de erro interno', () => {
    expect(respostaDeErro({ type: 'entity.too.large', status: 413 })).toEqual({
      status: 413,
      error: 'Os dados enviados são grandes demais',
      interno: false,
    });
  });

  it('outro erro de quem chama (4xx com mensagem pública) mantém o status, sem log', () => {
    expect(respostaDeErro({ status: 415, expose: true, message: 'Tipo não aceito' })).toEqual({
      status: 415,
      error: 'Tipo não aceito',
      interno: false,
    });
    expect(respostaDeErro({ statusCode: 400, expose: true, message: 'Ruim' })).toEqual({
      status: 400,
      error: 'Ruim',
      interno: false,
    });
  });

  it('falha interna continua 500 genérico e vai para o log', () => {
    const interno = { status: 500, error: 'Erro interno', interno: true };
    expect(respostaDeErro(new Error('banco caiu'))).toEqual(interno);
    expect(respostaDeErro('texto')).toEqual(interno);
    expect(respostaDeErro(null)).toEqual(interno);
    expect(respostaDeErro({ status: 503, expose: true, message: 'x' })).toEqual(interno);
    expect(respostaDeErro({ status: 500, expose: true, message: 'x' })).toEqual(interno);
    expect(respostaDeErro({ status: 499, expose: true, message: 'Quase' })).toEqual({ status: 499, error: 'Quase', interno: false });
    expect(respostaDeErro({ status: 404 })).toEqual(interno);
    expect(respostaDeErro({ status: 400, expose: false, message: 'segredo' })).toEqual(interno);
    expect(respostaDeErro({ status: 399, expose: true, message: 'x' })).toEqual(interno);
    expect(respostaDeErro({ status: 400, expose: true })).toEqual(interno);
    expect(respostaDeErro({ status: 400, expose: true, message: 42 })).toEqual(interno);
    expect(respostaDeErro(undefined)).toEqual(interno);
    expect(respostaDeErro(500)).toEqual(interno);
  });
});
