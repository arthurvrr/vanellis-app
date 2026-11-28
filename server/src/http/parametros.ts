// Parâmetros do endereço e respostas de erro (RNF15; itens G13 e G14 da revisão do Gemini).
// Um pedido errado de quem chama recebe 4xx com mensagem; o 500 fica para falha interna.

/** Maior valor de uma coluna serial do Postgres. */
const MAIOR_ID = 2147483647;

/** O id do endereço como número, ou null se não for um inteiro positivo que cabe no banco (C165). */
export function idValido(s: string): number | null {
  if (!/^[1-9]\d*$/.test(s)) return null;
  const n = Number(s);
  return n <= MAIOR_ID ? n : null;
}

/** Data AAAA-MM-DD de um dia que existe (C166). */
export function dataValida(s: string): boolean {
  // Só passa o texto que volta igual depois de virar data: isso já recusa formato e dia inexistentes.
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export interface RespostaDeErro {
  status: number;
  error: string;
  /** Falha interna: vai para o log. Erro de quem chama não polui o log. */
  interno: boolean;
}

const INTERNO: RespostaDeErro = { status: 500, error: 'Erro interno', interno: true };

/**
 * O que responder a um erro que chegou ao tratador geral (C167, C168). Os erros do leitor de JSON
 * do Express trazem `type`; outros erros de quem chama trazem um status 4xx e `expose`.
 */
export function respostaDeErro(err: unknown): RespostaDeErro {
  // Um texto ou número jogado como erro não tem essas propriedades e cai no 500.
  const e = (err ?? {}) as { type?: unknown; status?: unknown; statusCode?: unknown; expose?: unknown; message?: unknown };
  if (e.type === 'entity.parse.failed') {
    return { status: 400, error: 'Os dados enviados não são um JSON válido', interno: false };
  }
  if (e.type === 'entity.too.large') {
    return { status: 413, error: 'Os dados enviados são grandes demais', interno: false };
  }
  const status = Number(e.status ?? e.statusCode);
  if (status >= 400 && status < 500 && e.expose === true && typeof e.message === 'string') {
    return { status, error: e.message, interno: false };
  }
  return INTERNO;
}
