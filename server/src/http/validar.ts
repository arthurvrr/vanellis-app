// Liga as regras de parâmetros (parametros.ts) aos routers do Express. Coberto pelos testes de API
// (erros.test.ts); as regras em si têm testes de unidade e de mutação.

import type { Router } from 'express';
import { dataValida, idValido } from './parametros';

/**
 * Recusa com 404 os endereços com :id ou :date inválidos antes de chegar à rota (C165, C166), em vez
 * de deixar o banco falhar com 500. Chame logo depois de criar o router.
 */
export function validarParametros(router: Router): void {
  const naoEncontrado = { error: 'Não encontrado' };
  router.param('id', (_req, res, next, valor: string) => {
    if (idValido(valor) === null) return void res.status(404).json(naoEncontrado);
    next();
  });
  router.param('date', (_req, res, next, valor: string) => {
    if (!dataValida(valor)) return void res.status(404).json(naoEncontrado);
    next();
  });
}
