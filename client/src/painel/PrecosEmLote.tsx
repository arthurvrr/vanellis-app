import {
  formatBRL,
  mostrarPreco,
  parsePreco,
  problemaPreco,
  type PrecoCategoriaDTO,
  type PrecoProdutoDTO,
  type PriceMode,
} from '@vanellis/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { avisarAoSair } from './saida';

// Reajuste de preços em lote (RF31; C62–C66), agora dentro da Lista de produtos (RF97): cada
// produto aberto mostra os seus preços editáveis; as alterações se somam e são salvas juntas pela
// barra do rodapé. A estrutura (quais opções têm preço, se trocam ou somam) continua no cadastro.

type Msg = { ok: boolean; text: string } | null;
/** Linha editável: 'p12' = preço do produto 12, 'o40' = preço da opção 40. */
export type Chave = `p${number}` | `o${number}`;
interface Linha {
  chave: Chave;
  original: number;
  priceMode: PriceMode | null;
}

function linhasDe(cats: PrecoCategoriaDTO[]): Map<Chave, Linha> {
  const m = new Map<Chave, Linha>();
  for (const c of cats)
    for (const p of c.produtos) {
      if (p.price !== null) m.set(`p${p.id}`, { chave: `p${p.id}`, original: p.price, priceMode: null });
      for (const o of p.options) m.set(`o${o.id}`, { chave: `o${o.id}`, original: o.price, priceMode: o.priceMode });
    }
  return m;
}

const SAIR = 'Há preços alterados que ainda não foram salvos. Sair e perder as alterações?';

/**
 * Os preços da loja e as alterações ainda não salvas. `aoSalvar` recebe a mensagem de sucesso;
 * os erros vão para `erro`.
 */
export function usePrecosEmLote(erro: (e: unknown) => void, aoSalvar: (msg: Msg) => void) {
  const [cats, setCats] = useState<PrecoCategoriaDTO[] | null>(null);
  const [edits, setEdits] = useState<Partial<Record<Chave, string>>>({});
  const [salvando, setSalvando] = useState(false);

  const recarregar = useCallback(() => {
    api.precos().then(setCats).catch(erro);
  }, [erro]);
  useEffect(recarregar, [recarregar]);

  const linhas = useMemo(() => (cats ? linhasDe(cats) : new Map<Chave, Linha>()), [cats]);
  /** Os preços de cada produto, pelo id (um produto aparece em cada cardápio dele, com os mesmos preços). */
  const porProduto = useMemo(() => {
    const m = new Map<number, PrecoProdutoDTO>();
    for (const c of cats ?? []) for (const p of c.produtos) m.set(p.id, p);
    return m;
  }, [cats]);

  /** Linhas com valor diferente do salvo, e o problema de cada uma (C63, C64). */
  const alteradas = useMemo(() => {
    const out: { linha: Linha; price: number | null; problema: string | null }[] = [];
    for (const [chave, texto] of Object.entries(edits) as [Chave, string][]) {
      const linha = linhas.get(chave);
      if (!linha) continue;
      const price = parsePreco(texto);
      if (price === linha.original) continue;
      out.push({ linha, price, problema: problemaPreco(price, linha.priceMode) });
    }
    return out;
  }, [edits, linhas]);
  const comProblema = alteradas.filter((a) => a.problema).length;
  const sujo = alteradas.length > 0;

  // C65: avisa antes de sair da tela, ou fechar a aba, com alterações não salvas.
  useEffect(() => {
    avisarAoSair(sujo ? SAIR : null);
    return () => avisarAoSair(null);
  }, [sujo]);

  const set = (chave: Chave, texto: string) => setEdits((e) => ({ ...e, [chave]: texto }));

  const salvar = async () => {
    if (comProblema || !sujo) return;
    setSalvando(true);
    const pick = (k: 'p' | 'o') =>
      alteradas
        .filter((a) => a.linha.chave.startsWith(k))
        .map((a) => ({ id: Number(a.linha.chave.slice(1)), price: a.price! }));
    try {
      const novo = await api.salvaPrecos({ produtos: pick('p'), opcoes: pick('o') });
      const n = alteradas.length;
      setCats(novo);
      setEdits({});
      aoSalvar({
        ok: true,
        text:
          n === 1
            ? '1 preço salvo. O cardápio já mostra o valor novo.'
            : `${n} preços salvos. O cardápio já mostra os valores novos.`,
      });
    } catch (e) {
      erro(e);
    } finally {
      setSalvando(false);
    }
  };

  return {
    porProduto,
    edits,
    set,
    recarregar,
    barra: (
      <BarraPrecos
        alteradas={alteradas.length}
        comProblema={comProblema}
        salvando={salvando}
        onDesfazer={() => setEdits({})}
        onSalvar={() => void salvar()}
      />
    ),
  };
}

/** Barra do rodapé com as alterações não salvas (C64, C65); some quando não há nenhuma. */
function BarraPrecos({
  alteradas,
  comProblema,
  salvando,
  onDesfazer,
  onSalvar,
}: {
  alteradas: number;
  comProblema: number;
  salvando: boolean;
  onDesfazer: () => void;
  onSalvar: () => void;
}) {
  if (alteradas === 0) return null;
  return (
    <div className="precos__barra" role="region" aria-label="Alterações não salvas">
      <span>
        {alteradas === 1 ? '1 preço alterado' : `${alteradas} preços alterados`}
        {comProblema > 0 && (
          <strong className="precos__problemas">
            {' · '}
            {comProblema === 1 ? 'corrija 1 preço' : `corrija ${comProblema} preços`}
          </strong>
        )}
      </span>
      <button type="button" className="link" onClick={onDesfazer} disabled={salvando}>
        Desfazer
      </button>
      <button type="button" className="add" onClick={onSalvar} disabled={salvando || comProblema > 0}>
        {salvando ? 'Salvando…' : alteradas === 1 ? 'Salvar 1 alteração' : `Salvar ${alteradas} alterações`}
      </button>
    </div>
  );
}

/** Um preço editável, com o valor de antes quando muda e o problema quando há (C63). */
export function CampoPreco({
  rotulo,
  unidade,
  chave,
  original,
  texto,
  priceMode,
  onChange,
}: {
  rotulo: string;
  unidade: string;
  chave: Chave;
  original: number;
  texto: string | undefined;
  priceMode: PriceMode | null;
  onChange: (chave: Chave, texto: string) => void;
}) {
  const valor = texto ?? mostrarPreco(original);
  const price = parsePreco(valor);
  const mudou = texto !== undefined && price !== original;
  const problema = mudou ? problemaPreco(price, priceMode) : null;
  const id = `preco-${chave}`;
  return (
    <div className={problema ? 'preco-campo preco-campo--erro' : mudou ? 'preco-campo preco-campo--mudou' : 'preco-campo'}>
      <span className="nfield__box">
        <span className="nfield__suffix">R$</span>
        <input
          id={id}
          inputMode="decimal"
          aria-label={rotulo}
          aria-invalid={problema ? true : undefined}
          aria-describedby={mudou ? `${id}-info` : undefined}
          value={valor}
          onChange={(e) => onChange(chave, e.target.value)}
          onBlur={() => {
            // Arruma a escrita (1,8 → 1,80) sem mudar o valor.
            if (texto !== undefined && price !== null && !problemaPreco(price, priceMode))
              onChange(chave, mostrarPreco(price));
          }}
        />
        <span className="nfield__suffix">{unidade}</span>
      </span>
      {mudou && (
        <span id={`${id}-info`} className={problema ? 'field__error preco-campo__info' : 'preco-campo__info'}>
          {problema ?? `antes ${formatBRL(original)}`}
        </span>
      )}
    </div>
  );
}
