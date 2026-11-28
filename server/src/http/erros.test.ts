// Respostas de erro da API de ponta a ponta no servidor (RNF15; G13, G14; C165–C168).

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { startTestApp } from '../test/app';
import { blockedDate, specialDate } from '../db/schema';

let app: Awaited<ReturnType<typeof startTestApp>>;
let op: ReturnType<typeof app.browser>;
const erroInterno = vi.spyOn(console, 'error');

beforeAll(async () => {
  app = await startTestApp({ now: () => '2026-12-10T10:00' });
  op = app.browser();
  await op('POST', '/api/auth/login', { usuario: 'padaria', senha: 'senha-operador' });
});
afterAll(() => app.stop());
afterEach(() => erroInterno.mockClear());

const naoEncontrado = { status: 404, body: { error: 'Não encontrado' } };

describe('C165: id inválido no endereço', () => {
  it('rotas do painel respondem 404, sem erro interno', async () => {
    for (const id of ['abc', '0', '99999999999', '1.5']) {
      const r = await op('GET', `/api/painel/catalogo/produtos/${id}/cadastro`);
      expect({ status: r.status, body: r.body }, id).toEqual(naoEncontrado);
    }
    for (const [m, url] of [
      ['PUT', '/api/painel/catalogo/produtos/abc/disponivel'],
      ['DELETE', '/api/painel/catalogo/categorias/abc'],
      ['POST', '/api/painel/catalogo/secoes/abc/mover'],
      ['DELETE', '/api/painel/agenda/restricoes/abc'],
      ['DELETE', '/api/painel/agenda/mudancas/abc'],
      ['DELETE', '/api/painel/agenda/horarios-fechados/abc'],
      ['POST', '/api/painel/avisos/abc/ciente'],
    ] as const) {
      const r = await op(m, url, {});
      expect({ status: r.status, body: r.body }, url).toEqual(naoEncontrado);
    }
    expect(erroInterno).not.toHaveBeenCalled();
  });

  it('a foto com id inválido responde 404 no site', async () => {
    const r = await app.browser()('GET', '/api/imagens/xyz');
    expect(r.status).toBe(404);
    expect(erroInterno).not.toHaveBeenCalled();
  });

  it('um id válido que não existe continua com a resposta de antes', async () => {
    expect((await op('GET', '/api/painel/catalogo/produtos/12345/cadastro')).status).toBe(404);
  });
});

describe('C166: data inválida no endereço', () => {
  it('remover data bloqueada ou especial com data inválida responde 404 e não remove nada', async () => {
    await app.db.insert(blockedDate).values({ date: '2026-12-20', reason: 'teste' });
    await app.db.insert(specialDate).values({ date: '2026-12-24', name: 'Véspera' });
    for (const d of ['2026-13-45', 'amanha']) {
      for (const url of [`/api/painel/agenda/datas-bloqueadas/${d}`, `/api/painel/agenda/datas-especiais/${d}`]) {
        const r = await op('DELETE', url, {});
        expect({ status: r.status, body: r.body }, url).toEqual(naoEncontrado);
      }
    }
    expect(await app.db.select().from(blockedDate)).toHaveLength(1);
    expect(await app.db.select().from(specialDate)).toHaveLength(1);
    expect(erroInterno).not.toHaveBeenCalled();
  });
});

describe('C167 e C168: corpo inválido', () => {
  const enviar = (body: string) =>
    fetch(`${app.base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });

  it('C167: JSON malformado responde 400 com mensagem, inclusive no login', async () => {
    const r = await enviar('{"usuario": "padaria",');
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: 'Os dados enviados não são um JSON válido' });
    expect(erroInterno).not.toHaveBeenCalled();
  });

  it('C168: corpo acima do limite responde 413 com mensagem', async () => {
    const r = await enviar(JSON.stringify({ usuario: 'x'.repeat(200 * 1024), senha: 'y' }));
    expect(r.status).toBe(413);
    expect(await r.json()).toEqual({ error: 'Os dados enviados são grandes demais' });
    expect(erroInterno).not.toHaveBeenCalled();
  });
});
