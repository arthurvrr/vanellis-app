import { casaBusca, formatBRL, formatDates, sectionNameProblem, shortDate, specialMenuProblem, type Until } from '@vanellis/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { api, type CategoriaPainel, type ProdutoLista } from './api';
import { FotoUpload } from './FotoUpload';
import { Adicionar, Ajuda, Confirmar, Desistir, Grupo, Icone, LAPIS, Linha, Remover, SetaSimples, SetaVazia, Voltar } from './ListaAgrupada';
import { CampoPreco, usePrecosEmLote } from './PrecosEmLote';
import { ProdutoEditor } from './ProdutoEditor';
import { avisarAoSair } from './saida';

// Tela Produtos do painel, parte 1 (etapa 3): lista de produtos (RF15, RF53, RF54, RN41) e
// categorias, que são as abas do cardápio (RF52, RN56). Cenários C43–C51. A edição completa
// de um produto (dados e opções) entra na próxima parte.

/** 'inicio' = a lista agrupada que abre a aba (RF92); 'produtos' = a lista de produtos. */
type Aba = 'inicio' | 'produtos' | 'categorias';

/** '#produto/12' = editar, '#produto/novo' = novo, o resto = lista. */
function editorDoEndereco(): number | 'novo' | null {
  const m = window.location.hash.match(/^#produto\/(novo|\d+)$/);
  if (!m) return null;
  return m[1] === 'novo' ? 'novo' : Number(m[1]);
}
type Msg = { ok: boolean; text: string } | null;

/**
 * A subseção pelo endereço: '#produtos' abre a lista agrupada (RF92); '#produtos/lista' (e o
 * antigo '#produtos-sem-pdv', dos avisos) a lista de produtos; '#categorias' os cardápios.
 */
function abaDoEndereco(): Aba {
  const h = window.location.hash;
  if (h === '#categorias' || h.startsWith('#categorias/')) return 'categorias';
  // '#precos' era a tela Preços, que virou parte da lista (RF97).
  if (h === '#produtos/lista' || h === '#produtos-sem-pdv' || h === '#precos') return 'produtos';
  return 'inicio';
}

/** '#categorias/12' = editar a categoria, '#categorias/nova' = nova, o resto = a lista (RF93). */
function categoriaDoEndereco(): number | 'nova' | null {
  const m = window.location.hash.match(/^#categorias\/(nova|\d+)$/);
  if (!m) return null;
  return m[1] === 'nova' ? 'nova' : Number(m[1]);
}

const ICONES = {
  lista: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  categorias: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  novo: 'M12 5v14M5 12h14',
  foto: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M15.5 9.5h.01',
  precos: 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01',
};

const quantos = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** A aba Produtos abre numa lista agrupada, como a Agenda e Configurações (RF92; C201). */
function InicioProdutos({ produtos, categorias }: { produtos: ProdutoLista[]; categorias: CategoriaPainel[] }) {
  return (
    <section className="painel__page" aria-labelledby="produtos-title">
      <h2 id="produtos-title">Produtos</h2>
      <Grupo id="catalogo" titulo="Catálogo">
        <Linha
          href="#produtos/lista"
          icone={ICONES.lista}
          nome="Lista de produtos"
          valor={quantos(produtos.length, 'produto', 'produtos')}
        />
        <Linha
          href="#categorias"
          icone={ICONES.categorias}
          nome="Categorias"
          valor={quantos(categorias.length, 'cardápio', 'cardápios')}
        />
      </Grupo>
      <Grupo id="edicao" titulo="Edição">
        <Linha href="#produto/novo" icone={ICONES.novo} nome="Novo produto" />
      </Grupo>
    </section>
  );
}

const Thumb = ({ src }: { src: string | null }) =>
  src ? (
    <img className="thumb" src={src} alt="" loading="lazy" />
  ) : (
    <span className="thumb thumb--empty" aria-hidden="true" />
  );

export function Produtos({ onAuthError }: { onAuthError: (e: unknown) => boolean }) {
  const [aba, setAba] = useState<Aba>(abaDoEndereco);
  const [categorias, setCategorias] = useState<CategoriaPainel[] | null>(null);
  const [produtos, setProdutos] = useState<ProdutoLista[] | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [filtroCat, setFiltroCat] = useState<Filtro>('todas');
  const [editor, setEditor] = useState(editorDoEndereco);
  const [categoria, setCategoria] = useState(categoriaDoEndereco);
  // Aviso que deve aparecer na tela para onde se vai (ex.: "Categoria salva." na lista). Trocar de
  // tela limpa o aviso anterior; este entra depois da troca.
  const avisoDaTroca = useRef<Msg>(null);

  useEffect(() => {
    const onHash = () => {
      setEditor(editorDoEndereco());
      setAba(abaDoEndereco());
      setCategoria(categoriaDoEndereco());
      setMsg(avisoDaTroca.current);
      avisoDaTroca.current = null;
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navegar = (hash: string, aviso: Msg) => {
    avisoDaTroca.current = aviso;
    window.location.hash = hash;
  };

  const erro = useCallback(
    (e: unknown) => {
      if (!onAuthError(e)) setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    },
    [onAuthError],
  );
  // Os preços da loja e o reajuste em lote, agora na lista (RF31, RF97).
  const lote = usePrecosEmLote(erro, setMsg);

  useEffect(() => {
    Promise.all([api.categorias(), api.produtos()])
      .then(([c, p]) => {
        setCategorias(c);
        setProdutos(p);
      })
      .catch(erro);
  }, [erro]);

  /** Roda uma ação; em sucesso troca a lista e mostra `ok`. */
  async function act<T>(fn: () => Promise<T>, apply: (v: T) => void, ok?: string) {
    setMsg(null);
    try {
      apply(await fn());
      if (ok) setMsg({ ok: true, text: ok });
      return true;
    } catch (e) {
      erro(e);
      return false;
    }
  }

  // Produtos e cardápios juntos: salvar um produto muda a contagem e a ordem dos cardápios dele, e
  // a confirmação de excluir um cardápio usa essa contagem (RF64, RN70).
  const recarregar = () => {
    void api.produtos().then(setProdutos).catch(erro);
    void api.categorias().then(setCategorias).catch(erro);
    lote.recarregar();
  };

  if (!categorias || !produtos) return <p className="status">{msg?.text ?? 'Carregando…'}</p>;

  if (editor !== null) {
    return (
      <ProdutoEditor
        key={String(editor)}
        produtoId={editor === 'novo' ? null : editor}
        categorias={categorias}
        onAuthError={onAuthError}
        aviso={msg?.ok ? msg.text : null}
        onDone={(text) => {
          recarregar();
          navegar('#produtos/lista', text ? { ok: true, text } : null);
        }}
        onOpen={(id, text) => {
          recarregar();
          navegar(`#produto/${id}`, text ? { ok: true, text } : null);
        }}
      />
    );
  }

  if (aba === 'inicio') return <InicioProdutos produtos={produtos} categorias={categorias} />;

  // Excluir ou mudar um cardápio muda os cardápios dos produtos (RF65, RN70).
  const mudouCategorias = (c: CategoriaPainel[]) => {
    setCategorias(c);
    void api.produtos().then(setProdutos).catch(erro);
  };

  if (aba === 'categorias' && categoria !== null) {
    const atual = categoria === 'nova' ? null : (categorias.find((c) => c.id === categoria) ?? null);
    if (categoria !== 'nova' && !atual) return <p className="status">Categoria não encontrada.</p>;
    return (
      <EditorCategoria
        key={String(categoria)}
        categoria={atual}
        act={act}
        setCategorias={mudouCategorias}
        erro={erro}
        navegar={navegar}
        msg={msg}
      />
    );
  }

  return (
    <section className="painel__page produtos" aria-labelledby="produtos-title">
      <Voltar href="#produtos" para="Produtos" />
      <h2 id="produtos-title">
        {aba === 'produtos' ? `Lista de produtos (${produtos.length})` : `Categorias (${categorias.length})`}
      </h2>
      {msg && (
        <p className={msg.ok ? 'form-ok agenda__msg' : 'field__error agenda__msg'} role={msg.ok ? 'status' : 'alert'}>
          {msg.text}
        </p>
      )}

      {aba === 'produtos' ? (
        <ListaProdutos
          categorias={categorias}
          produtos={produtos}
          filtroCat={filtroCat}
          setFiltroCat={setFiltroCat}
          act={act}
          setProdutos={setProdutos}
          lote={lote}
        />
      ) : (
        <ListaCategorias categorias={categorias} act={act} setCategorias={mudouCategorias} />
      )}
    </section>
  );
}

// ---------- lista de produtos ----------

function ListaProdutos({
  categorias,
  produtos,
  filtroCat,
  setFiltroCat,
  act,
  setProdutos,
  lote,
}: {
  categorias: CategoriaPainel[];
  produtos: ProdutoLista[];
  filtroCat: Filtro;
  setFiltroCat: (v: Filtro) => void;
  act: <T>(fn: () => Promise<T>, apply: (v: T) => void, ok?: string) => Promise<boolean>;
  setProdutos: (p: ProdutoLista[]) => void;
  lote: Lote;
}) {
  // Busca (da antiga tela Preços) e as linhas abertas; várias podem ficar abertas (RF97).
  const [busca, setBusca] = useState('');
  const [abertos, setAbertos] = useState<Set<number>>(() => new Set());
  const alternar = (id: number) =>
    setAbertos((a) => {
      const n = new Set(a);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  // Modo Ordenar (RF89): as setas só aparecem nele, no lugar dos interruptores.
  const [ordenar, setOrdenar] = useState(false);
  // Grupos da lista: um por cardápio e, no fim, os produtos sem cardápio (RF64), para poder
  // vinculá-los de novo.
  const grupos = [
    ...categorias.filter((c) => filtroCat === 'todas' || c.id === filtroCat).map((c) => ({ id: c.id as number | null, name: c.name })),
    ...(filtroCat === 'todas' || filtroCat === 'sem' ? [{ id: null, name: 'Sem cardápio' }] : []),
  ];

  return (
    <>
      <div className="toolbar">
        <div className="field">
          <label htmlFor="f-cat">Cardápio</label>
          <select
            id="f-cat"
            value={filtroCat}
            onChange={(e) =>
              setFiltroCat(e.target.value === 'todas' || e.target.value === 'sem' ? e.target.value : Number(e.target.value))
            }
          >
            <option value="todas">Todos</option>
            <option value="sem">Sem cardápio</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field precos__busca">
          <label htmlFor="f-busca">Buscar produto</label>
          <input id="f-busca" type="search" value={busca} placeholder="Ex: torta" onChange={(e) => setBusca(e.target.value)} />
        </div>
        <span className="toolbar__acoes">
          <button type="button" className="switch__btn" aria-pressed={ordenar} onClick={() => setOrdenar(!ordenar)}>
            {ordenar ? 'Concluir' : 'Ordenar'}
          </button>
          <a className="add toolbar__new" href="#produto/novo">
            + Novo produto
          </a>
        </span>
      </div>

      {grupos.map((c) => {
        // Um produto pode estar em vários cardápios, cada um na sua ordem (RF64, C134).
        const todos =
          c.id === null
            ? produtos.filter((p) => !p.categoryIds.length)
            : produtos
                .filter((p) => p.categoryIds.includes(c.id!))
                .sort((a, b) => (a.posicoes[c.id!] ?? 0) - (b.posicoes[c.id!] ?? 0));
        if (!todos.some((p) => casaBusca(p.name, busca))) return null;
        // Com seções, o cardápio aparece agrupado como no site: cada seção, e os sem seção no fim (RF74).
        const secoes = c.id === null ? [] : (categorias.find((x) => x.id === c.id)?.sections ?? []);
        const secaoDe = (p: ProdutoLista) => (c.id === null ? undefined : p.secoes[c.id]);
        const semSecao = secoes.length ? todos.filter((p) => secaoDe(p) === undefined).length : 0;
        const blocos = secoes.length
          ? [
              ...secoes.map((s) => ({ key: String(s.id), nome: s.name as string | null, id: s.id as number | undefined })),
              { key: 'sem', nome: 'Sem seção', id: undefined },
            ]
          : [{ key: 'todos', nome: null, id: undefined }];
        return (
          <section key={c.id ?? 'sem'} className="plist">
            <div className="plist__cabeca">
              <h3>{c.name}</h3>
              <span className="plist__conta">
                {todos.length} {todos.length === 1 ? 'produto' : 'produtos'}
              </span>
              {semSecao > 0 && (
                <span className="tag tag--warn">
                  {semSecao} {semSecao === 1 ? 'produto' : 'produtos'} sem seção
                </span>
              )}
            </div>
            {c.id === null && (
              <p className="field__help">Não aparecem no site. Edite o produto para vinculá-lo a um cardápio.</p>
            )}
            <div className="plist__bloco">
              {blocos.map((b) => {
                // A ordem e as setas valem dentro da seção (RN83).
                const doBloco = secoes.length ? todos.filter((p) => secaoDe(p) === b.id) : todos;
                if (!doBloco.some((p) => casaBusca(p.name, busca))) return null;
                return (
                  <div key={b.key}>
                    {b.nome && <h4 className="plist__secao">{b.nome}</h4>}
                    <LinhasProdutos
                      lista={doBloco}
                      busca={busca}
                      categoryId={c.id}
                      ordenar={ordenar}
                      act={act}
                      setProdutos={setProdutos}
                      abertos={abertos}
                      alternar={alternar}
                      lote={lote}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      {busca && !produtos.some((p) => casaBusca(p.name, busca)) && (
        <p className="status">Nenhum produto com “{busca.trim()}” no nome.</p>
      )}
      {lote.barra}
    </>
  );
}


type Lote = ReturnType<typeof usePrecosEmLote>;

const SETA_ABRIR = 'M6 9l6 6 6-6';

/** "R$ 1,60/un", "R$ 98,00/kg" ou "pelas opções": o preço que a linha fechada mostra (RF97). */
function precoDaLinha(lote: Lote, p: ProdutoLista): string | null {
  const preco = lote.porProduto.get(p.id);
  if (!preco) return null;
  if (preco.price !== null) return `${formatBRL(preco.price)}/${preco.saleUnit === 'KG' ? 'kg' : 'un'}`;
  return preco.options.length ? 'pelas opções' : null;
}

/**
 * As linhas de um bloco da lista: um cardápio, ou uma seção dele (RF89, RF97). Fechada, a linha
 * mostra foto, nome, selos e preço; aberta, os preços para editar, os interruptores com rótulo,
 * o cadastro completo e o excluir. No modo Ordenar, as setas no lugar da seta de abrir.
 */
function LinhasProdutos({
  lista,
  busca,
  categoryId,
  ordenar,
  act,
  setProdutos,
  abertos,
  alternar,
  lote,
}: {
  lista: ProdutoLista[];
  busca: string;
  categoryId: number | null;
  ordenar: boolean;
  act: <T>(fn: () => Promise<T>, apply: (v: T) => void, ok?: string) => Promise<boolean>;
  setProdutos: (p: ProdutoLista[]) => void;
  abertos: Set<number>;
  alternar: (id: number) => void;
  lote: Lote;
}) {
  return (
    <ul>
      {lista.map((p, pos) => {
        if (!casaBusca(p.name, busca)) return null;
        const aberto = abertos.has(p.id) && !ordenar;
        const preco = lote.porProduto.get(p.id);
        const unidade = preco?.saleUnit === 'KG' ? '/kg' : '/un';
        const idExp = `exp-${categoryId ?? 'sem'}-${p.id}`;
        const resumo = (
          <>
            <Thumb src={p.imageUrl} />
            <span className="prow__info">
              <strong>{p.name}</strong>
              <span className="prow__tags">
                {p.missingPdv ? (
                  <span className="tag tag--warn">Sem código PDV</span>
                ) : (
                  <span className="tag">{p.pdvCode ? `PDV ${p.pdvCode}` : 'Códigos nas opções'}</span>
                )}
                {p.priceHidden && <span className="tag">Preço oculto</span>}
                {!p.available && <span className="tag">Indisponível</span>}
              </span>
            </span>
            {precoDaLinha(lote, p) && <span className="prow__preco">{precoDaLinha(lote, p)}</span>}
          </>
        );
        return (
          <li key={p.id} className={p.available ? 'prow-item' : 'prow-item prow-item--off'}>
            {ordenar ? (
              <div className="prow">
                {resumo}
                {categoryId !== null && (
                  <span className="prow__order">
                    {pos > 0 ? (
                      <SetaSimples
                        dir="subir"
                        label={`Subir ${p.name}`}
                        onClick={() => act(() => api.moveProduto(p.id, 'subir', categoryId), setProdutos)}
                      />
                    ) : (
                      <SetaVazia />
                    )}
                    {pos < lista.length - 1 ? (
                      <SetaSimples
                        dir="descer"
                        label={`Descer ${p.name}`}
                        onClick={() => act(() => api.moveProduto(p.id, 'descer', categoryId), setProdutos)}
                      />
                    ) : (
                      <SetaVazia />
                    )}
                  </span>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="prow prow__abrir"
                aria-expanded={aberto}
                aria-controls={idExp}
                onClick={() => alternar(p.id)}
              >
                {resumo}
                <span className={aberto ? 'prow__seta prow__seta--aberta' : 'prow__seta'}>
                  <Icone d={SETA_ABRIR} />
                </span>
              </button>
            )}
            {aberto && (
              <div className="prow__exp" id={idExp}>
                {preco?.price !== null && preco !== undefined && (
                  <div className="exp__linha">
                    <span>Preço</span>
                    <CampoPreco
                      rotulo={`Preço de ${p.name}`}
                      unidade={unidade}
                      chave={`p${p.id}`}
                      original={preco.price}
                      texto={lote.edits[`p${p.id}`]}
                      priceMode={null}
                      onChange={lote.set}
                    />
                  </div>
                )}
                {preco?.options.map((o) => (
                  <div key={o.id} className="exp__linha">
                    <span>
                      {o.groupName} · {o.name}
                      <small>{o.priceMode === 'add' ? 'soma ao preço' : 'troca o preço'}</small>
                    </span>
                    <CampoPreco
                      rotulo={`${p.name}, ${o.groupName} ${o.name}`}
                      unidade={o.priceMode === 'add' ? '+' : unidade}
                      chave={`o${o.id}`}
                      original={o.price}
                      texto={lote.edits[`o${o.id}`]}
                      priceMode={o.priceMode}
                      onChange={lote.set}
                    />
                  </div>
                ))}
                <label className="exp__linha">
                  <span>Disponível no cardápio</span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="interruptor"
                    checked={p.available}
                    onChange={() =>
                      act(
                        () => api.disponivel(p.id, !p.available),
                        setProdutos,
                        `${p.name}: ${p.available ? 'indisponível' : 'disponível'} no cardápio.`,
                      )
                    }
                  />
                </label>
                <label className="exp__linha">
                  <span>Ocultar o preço no site</span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="interruptor"
                    checked={p.priceHidden}
                    onChange={() =>
                      act(
                        () => api.precoOculto(p.id, !p.priceHidden),
                        setProdutos,
                        `${p.name}: preço ${p.priceHidden ? 'visível' : 'oculto'} no site.`,
                      )
                    }
                  />
                </label>
                <div className="exp__acoes">
                  <a className="exp__editar" href={`#produto/${p.id}`} aria-label={`Editar ${p.name}`}>
                    <Icone d={LAPIS} />
                    Editar cadastro completo
                  </a>
                  <button
                    type="button"
                    className="exp__excluir"
                    aria-label={`Excluir ${p.name}`}
                    onClick={() => {
                      if (!window.confirm(`Excluir ${p.name}? Isso não pode ser desfeito.`)) return;
                      void act(
                        () => api.excluiProduto(p.id),
                        (ps) => {
                          setProdutos(ps);
                          lote.recarregar();
                        },
                        `${p.name} excluído.`,
                      );
                    }}
                  >
                    <Icone d={LIXEIRA} />
                    Excluir
                  </button>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const LIXEIRA = 'M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3';

/** Filtro da lista de produtos: todos, um cardápio, ou os sem cardápio. */
type Filtro = number | 'todas' | 'sem';

// ---------- categorias ----------

/**
 * Foto da categoria: a capa (RF52) ou a abertura da aba (RF102). O mesmo envio de foto do cadastro
 * de produto (G25), com o nome, a explicação no "?" e o rótulo do envio.
 */
function FotoDaCategoria({
  nome,
  ajuda,
  value,
  onChange,
  erro,
  onBusy,
}: {
  /** Ex.: "Foto de capa"; vira o rótulo do envio e o "Sobre: …" da ajuda. */
  nome: string;
  ajuda: string;
  value: string | null;
  onChange: (url: string | null) => void;
  erro: (e: unknown) => void;
  onBusy: (busy: boolean) => void;
}) {
  return (
    <div className="field capa">
      <div className="check-ajuda">
        <span className="capa__label">{nome} (opcional)</span>
        <Ajuda sobre={nome}>{ajuda}</Ajuda>
      </div>
      <FotoUpload value={value} onChange={onChange} onError={erro} onBusy={onBusy} label={nome} />
    </div>
  );
}

type Especial = { visibleFrom: string; pickupDates: string[] };
const vazio = {
  name: '',
  description: '',
  coverImageUrl: null as string | null,
  openingImageUrl: null as string | null,
  /** Cardápio especial ligado e sua configuração (RF16–RF19). */
  especial: false,
  special: { visibleFrom: '', pickupDates: [] } as Especial,
};

/** "No site até 29/12" ou "No site até o fim de 29/12": o fim calculado (RF60, C113). */
const ate = (u: Until | null) => (u ? `${u.time === null ? 'o fim de ' : ''}${shortDate(u.date)}` : null);

/**
 * Situação do cardápio especial na lista (RF60, C112, C113): Agendado, No site, Oculto ou
 * Encerrado, com o fim calculado pelo prazo da última data de retirada.
 */
function situacaoEspecial(c: CategoriaPainel): { texto: string; aviso: boolean } {
  const sp = c.special!;
  const retirada = `retirada em ${formatDates(sp.pickupDates)}`;
  const fim = ate(c.specialEnd);
  switch (c.specialState) {
    case 'oculto':
      return { texto: `Oculto: não aparece no site · ${retirada}`, aviso: true };
    case 'em-breve':
      return {
        texto: `Agendado: aparece no site a partir de ${shortDate(sp.visibleFrom)}${fim ? ` e fica até ${fim}` : ''} · ${retirada}`,
        aviso: false,
      };
    case 'encerrado':
      return { texto: `Encerrado: nenhuma data de retirada aceita mais pedidos, não aparece no site · ${retirada}`, aviso: true };
    default:
      return {
        texto: `No site até ${fim}, prazo da última data de retirada · ${c.specialAnnouncement ?? retirada}`,
        aviso: false,
      };
  }
}

/** Período e datas de retirada do cardápio especial (C70, C72). */
function CamposEspecial({ value, onChange }: { value: Especial; onChange: (v: Especial) => void }) {
  const [nova, setNova] = useState('');
  const incluir = () => {
    if (!nova || value.pickupDates.includes(nova)) return;
    onChange({ ...value, pickupDates: [...value.pickupDates, nova].sort() });
    setNova('');
  };
  return (
    <div className="especial">
      <div className="especial__linha">
        <div className="field">
          <div className="check-ajuda">
            <label htmlFor="esp-de">Aparece no site de</label>
            <Ajuda sobre="Aparece no site de">
              Não há data de fim: o cardápio sai do site sozinho quando nenhuma data de retirada aceita mais pedidos.
              Numa data especial, vale o prazo dela (Agenda &gt; Datas especiais); num dia normal, vale a antecedência dos
              itens.
            </Ajuda>
          </div>
          <input
            id="esp-de"
            type="date"
            value={value.visibleFrom}
            onChange={(e) => onChange({ ...value, visibleFrom: e.target.value })}
          />
        </div>
      </div>
      <div className="field">
        <div className="check-ajuda">
          <label htmlFor="esp-data">Datas de retirada</label>
          <Ajuda sobre="Datas de retirada">
            Os produtos só podem ser retirados nelas. Se a data de retirada é uma data especial da Agenda (como 24/12), o
            cliente escolhe só o dia. Itens do cardápio regular no mesmo pedido vêm junto nessa data.
          </Ajuda>
        </div>
        <div className="especial__linha especial__linha--meio">
          <input id="esp-data" type="date" value={nova} onChange={(e) => setNova(e.target.value)} />
          <Adicionar rotulo="Incluir data" titulo="Incluir data" onClick={incluir} />
        </div>
        {value.pickupDates.length > 0 && (
          <ul className="especial__datas">
            {value.pickupDates.map((d) => (
              <li key={d}>
                {shortDate(d)}/{d.slice(0, 4)}
                <Remover
                  acao="Tirar a data"
                  rotulo={shortDate(d)}
                  onClick={() => onChange({ ...value, pickupDates: value.pickupDates.filter((x) => x !== d) })}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/**
 * Situação curta do cardápio especial na lista (RF93): as datas e os prazos ficam na tela da
 * categoria. `aviso` = pede atenção (oculto ou encerrado) e vira um selo.
 */
function situacaoCurta(c: CategoriaPainel): { texto: string; aviso: boolean } {
  switch (c.specialState) {
    case 'oculto':
      return { texto: 'Especial oculto', aviso: true };
    case 'encerrado':
      return { texto: 'Especial encerrado', aviso: true };
    case 'em-breve':
      return { texto: `Especial, aparece em ${shortDate(c.special!.visibleFrom)}`, aviso: false };
    default:
      return { texto: c.specialEnd ? `Especial, no site até ${ate(c.specialEnd)}` : 'Especial, no site', aviso: false };
  }
}

/** Resumo da categoria na lista (RF93): produtos, seções e a situação curta do especial. */
function resumoCategoria(c: CategoriaPainel): string {
  const partes = [quantos(c.productCount, 'produto', 'produtos')];
  if (c.sections.length) partes.push(quantos(c.sections.length, 'seção', 'seções'));
  if (c.productCount === 0) partes.push('não aparece no site');
  if (c.special && !situacaoCurta(c).aviso) partes.push(situacaoCurta(c).texto);
  return partes.join(' · ');
}

/** Capa na linha da categoria; sem capa, um ícone neutro em vez de um espaço vazio (RF93). */
const CapaDaLinha = ({ src }: { src: string | null }) =>
  src ? (
    <img className="thumb" src={src} alt="" loading="lazy" />
  ) : (
    <span className="thumb thumb--icone" aria-hidden="true">
      <Icone d={ICONES.foto} />
    </span>
  );

/** Lista das categorias (RF93; C202): uma linha por categoria e o lápis que abre a tela dela. */
function ListaCategorias({
  categorias,
  act,
  setCategorias,
}: {
  categorias: CategoriaPainel[];
  act: <T>(fn: () => Promise<T>, apply: (v: T) => void, ok?: string) => Promise<boolean>;
  setCategorias: (c: CategoriaPainel[]) => void;
}) {
  const [ordenar, setOrdenar] = useState(false);
  return (
    <>
      <div className="toolbar">
        <p className="field__help toolbar__ajuda">
          Cada categoria é uma aba do cardápio e um cartão na entrada. Uma categoria sem produtos não aparece no site.
        </p>
        <span className="toolbar__acoes">
          <button type="button" className="switch__btn" aria-pressed={ordenar} onClick={() => setOrdenar(!ordenar)}>
            {ordenar ? 'Concluir' : 'Ordenar'}
          </button>
          <a className="add toolbar__new" href="#categorias/nova">
            + Nova categoria
          </a>
        </span>
      </div>
      <section className="plist">
        <div className="plist__bloco">
          <ul>
            {categorias.map((c, i) => (
              <li key={c.id} className="prow">
                <CapaDaLinha src={c.coverImageUrl} />
                <div className="prow__info">
                  <strong>{c.name}</strong>
                  <span className="prow__desc">{resumoCategoria(c)}</span>
                  {((c.special && situacaoCurta(c).aviso) || c.specialWarnings.length > 0) && (
                    <span className="prow__tags">
                      {c.special && situacaoCurta(c).aviso && <span className="tag tag--warn">{situacaoCurta(c).texto}</span>}
                      {c.specialWarnings.map((w) => (
                        <span key={w} className="tag tag--warn">
                          {w}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
                {ordenar ? (
                  <span className="prow__order">
                    {i > 0 ? (
                      <SetaSimples
                        dir="subir"
                        label={`Subir ${c.name}`}
                        onClick={() => act(() => api.moveCategoria(c.id, 'subir'), setCategorias)}
                      />
                    ) : (
                      <SetaVazia />
                    )}
                    {i < categorias.length - 1 ? (
                      <SetaSimples
                        dir="descer"
                        label={`Descer ${c.name}`}
                        onClick={() => act(() => api.moveCategoria(c.id, 'descer'), setCategorias)}
                      />
                    ) : (
                      <SetaVazia />
                    )}
                  </span>
                ) : (
                  <a className="prow__editar" href={`#categorias/${c.id}`} aria-label={`Editar ${c.name}`} title="Editar">
                    <Icone d={LAPIS} />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

/** A tela de uma categoria (RF93): dados, capa, cardápio especial, seções e as ações no fim. */
function EditorCategoria({
  categoria,
  act,
  setCategorias,
  erro,
  navegar,
  msg,
}: {
  /** null = nova categoria */
  categoria: CategoriaPainel | null;
  act: <T>(fn: () => Promise<T>, apply: (v: T) => void, ok?: string) => Promise<boolean>;
  setCategorias: (c: CategoriaPainel[]) => void;
  erro: (e: unknown) => void;
  navegar: (hash: string, aviso: Msg) => void;
  msg: Msg;
}) {
  const inicial = useMemo(
    () =>
      categoria
        ? {
            name: categoria.name,
            description: categoria.description ?? '',
            coverImageUrl: categoria.coverImageUrl,
            openingImageUrl: categoria.openingImageUrl,
            especial: categoria.special !== null,
            special: categoria.special
              ? { visibleFrom: categoria.special.visibleFrom, pickupDates: categoria.special.pickupDates }
              : vazio.special,
          }
        : vazio,
    [categoria],
  );
  const [form, setForm] = useState(inicial);
  const [enviandoCapa, setEnviandoCapa] = useState(false);
  const [enviandoAbertura, setEnviandoAbertura] = useState(false);
  const enviando = enviandoCapa || enviandoAbertura;
  const dirty = JSON.stringify(form) !== JSON.stringify(inicial);

  // Mudança não salva pergunta antes de sair, como no editor de produto (G22).
  useEffect(() => {
    avisarAoSair(dirty ? 'Sair sem salvar? As mudanças serão perdidas.' : null);
    return () => avisarAoSair(null);
  }, [dirty]);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const dados = {
      name: form.name,
      description: form.description || null,
      coverImageUrl: form.coverImageUrl,
      openingImageUrl: form.openingImageUrl,
      special: form.especial ? form.special : null,
    };
    const ok = await act(
      () => (categoria ? api.editaCategoria(categoria.id, dados) : api.criaCategoria(dados)),
      setCategorias,
    );
    if (!ok) return;
    avisarAoSair(null);
    navegar('#categorias', { ok: true, text: categoria ? 'Categoria salva.' : `Categoria "${form.name}" criada.` });
  };

  const excluir = async () => {
    if (!categoria) return;
    // Os produtos dela são desvinculados, sem ser excluídos (RF65, RN70, C132, C133).
    const sozinhos = categoria.exclusiveCount;
    const outros = categoria.productCount - sozinhos;
    const partes = [
      outros ? `${outros} ${outros === 1 ? 'produto continua' : 'produtos continuam'} nos outros cardápios` : '',
      sozinhos
        ? `${sozinhos} ${sozinhos === 1 ? 'produto fica' : 'produtos ficam'} sem cardápio e ${sozinhos === 1 ? 'sai' : 'saem'} do site, até ser${sozinhos === 1 ? '' : 'em'} vinculado${sozinhos === 1 ? '' : 's'} de novo`
        : '',
    ].filter(Boolean);
    const aviso = partes.length ? ` ${partes.join('; ')}. Nenhum produto é excluído.` : '';
    if (!window.confirm(`Excluir a categoria ${categoria.name}?${aviso} Isso não pode ser desfeito.`)) return;
    if (await act(() => api.excluiCategoria(categoria.id), setCategorias)) {
      avisarAoSair(null);
      navegar('#categorias', { ok: true, text: `Categoria ${categoria.name} excluída.` });
    }
  };

  const problemaEspecial = form.especial ? specialMenuProblem(form.special) : null;

  return (
    <section className="painel__page editor-categoria" aria-labelledby="categoria-title">
      <Voltar href="#categorias" para="Categorias" />
      <h2 id="categoria-title">{categoria ? categoria.name : 'Nova categoria'}</h2>
      {msg && (
        <p className={msg.ok ? 'form-ok agenda__msg' : 'field__error agenda__msg'} role={msg.ok ? 'status' : 'alert'}>
          {msg.text}
        </p>
      )}
      <form onSubmit={salvar}>
        <div className="card-form editor__block">
          <div className="field">
            <label htmlFor="cat-nome">Nome da aba</label>
            <input
              id="cat-nome"
              required
              maxLength={50}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="cat-frase">Frase (aparece na entrada e no topo do cardápio)</label>
            <input
              id="cat-frase"
              maxLength={160}
              placeholder="Ex: Fritos e assados no dia, para festas e reuniões."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <FotoDaCategoria
            nome="Foto de capa"
            ajuda="Sem capa, o cartão da entrada usa a foto do primeiro produto."
            value={form.coverImageUrl}
            onChange={(url) => setForm((f) => ({ ...f, coverImageUrl: url }))}
            erro={erro}
            onBusy={setEnviandoCapa}
          />
          <FotoDaCategoria
            nome="Foto de abertura"
            ajuda="Foto larga no topo da aba, no site. Sem ela, a aba usa a foto de capa."
            value={form.openingImageUrl}
            onChange={(url) => setForm((f) => ({ ...f, openingImageUrl: url }))}
            erro={erro}
            onBusy={setEnviandoAbertura}
          />
          <div className="check-ajuda">
            <label className="check">
              <input
                type="checkbox"
                role="switch"
                className="interruptor"
                checked={form.especial}
                onChange={(e) => setForm({ ...form, especial: e.target.checked })}
              />
              Cardápio especial
            </label>
            <Ajuda sobre="Cardápio especial">
              Ex: Ceia de Natal. Aparece só num período e tem datas de retirada próprias.
            </Ajuda>
          </div>
          {form.especial && <CamposEspecial value={form.special} onChange={(special) => setForm({ ...form, special })} />}
          {problemaEspecial && (
            <p className="field__error" role="alert">
              {problemaEspecial}
            </p>
          )}
          {/* Ocultar um cardápio especial vale na hora, sem salvar (RF17). */}
          {categoria?.special && (
            <>
              <div className="check-ajuda">
              <label className="check">
                <input
                  type="checkbox"
                  role="switch"
                  className="interruptor"
                  checked={!categoria.special.hidden}
                  onChange={() =>
                    act(
                      () => api.ocultaCategoria(categoria.id, !categoria.special!.hidden),
                      setCategorias,
                      categoria.special!.hidden ? `${categoria.name} reexibido.` : `${categoria.name} oculto: saiu do site.`,
                    )
                  }
                />
                Mostrar no site
              </label>
              {/* A situação muda com o interruptor; vale na hora, sem salvar. */}
              <Ajuda sobre="Mostrar no site">{situacaoEspecial(categoria).texto}. Vale na hora, sem salvar.</Ajuda>
              </div>
            </>
          )}
        </div>

        <p className="lista-grupo__titulo">Seções</p>
        <div className="card-form editor__block">
          {categoria ? (
            <SecoesDoCardapio categoria={categoria} act={act} setCategorias={setCategorias} />
          ) : (
            <p className="field__help">Crie a categoria para incluir seções.</p>
          )}
        </div>

        <div className="editor__acoes-fim">
          {/* Salvar antes de a capa chegar gravaria a categoria sem ela. */}
          <button type="submit" className="add editor__salvar" disabled={problemaEspecial !== null || enviando}>
            {enviando ? 'Enviando foto…' : categoria ? 'Salvar' : 'Criar categoria'}
          </button>
          <button type="button" className="linha-acao" onClick={() => (window.location.hash = '#categorias')}>
            Cancelar
          </button>
          {categoria && (
            <button type="button" className="linha-acao linha-acao--perigo" onClick={excluir}>
              Excluir categoria
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

/**
 * As seções de um cardápio (RF71, RF93): ordenar com setas simples, renomear pelo lápis, remover
 * com o ícone vermelho e adicionar com o verde. Valem na hora, sem o Salvar da categoria. Excluir
 * deixa os produtos sem seção, no cardápio, depois de confirmar quantos são (RN82).
 */
function SecoesDoCardapio({
  categoria,
  act,
  setCategorias,
}: {
  categoria: CategoriaPainel;
  act: <T>(fn: () => Promise<T>, apply: (v: T) => void, ok?: string) => Promise<boolean>;
  setCategorias: (c: CategoriaPainel[]) => void;
}) {
  const [nova, setNova] = useState('');
  const [renomeando, setRenomeando] = useState<{ id: number; nome: string } | null>(null);
  const [problema, setProblema] = useState<string | null>(null);
  const secoes = categoria.sections;

  // A mesma regra do servidor (RN81), para avisar antes de enviar.
  const conferir = (nome: string, selfId?: number) => {
    const p = sectionNameProblem(nome, secoes, selfId);
    setProblema(p);
    return p === null;
  };

  const incluir = async () => {
    if (!conferir(nova)) return;
    if (await act(() => api.criaSecao(categoria.id, nova), setCategorias)) setNova('');
  };

  const renomear = async () => {
    if (!renomeando || !conferir(renomeando.nome, renomeando.id)) return;
    if (await act(() => api.renomeiaSecao(renomeando.id, renomeando.nome), setCategorias)) setRenomeando(null);
  };

  // Enter num campo de seção não envia o formulário da categoria.
  const aoTeclar = (acao: () => void) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    acao();
  };

  return (
    <div className="secoes">
      <p className="field__help">
        As seções organizam {categoria.name} no site, na ordem abaixo. Os produtos sem seção aparecem no fim. A seção de
        cada produto é escolhida no cadastro dele. Valem na hora, sem salvar.
      </p>
      {secoes.length > 0 && (
        <ul className="secoes__lista" aria-label={`Seções de ${categoria.name}`}>
          {secoes.map((s, i) => (
            <li key={s.id} className="secao">
              {renomeando?.id === s.id ? (
                <span className="secao__form">
                  <input
                    aria-label={`Novo nome de ${s.name}`}
                    maxLength={50}
                    value={renomeando.nome}
                    onChange={(e) => setRenomeando({ id: s.id, nome: e.target.value })}
                    onKeyDown={aoTeclar(() => void renomear())}
                  />
                  <span className="secao__confirmar">
                    <Confirmar rotulo="Salvar nome" onClick={() => void renomear()} />
                    <Desistir rotulo="Cancelar o novo nome" onClick={() => setRenomeando(null)} />
                  </span>
                </span>
              ) : (
                <>
                  <span className="secao__nome">{s.name}</span>
                  <span className="secao__conta">{quantos(s.productIds.length, 'produto', 'produtos')}</span>
                  <span className="prow__order">
                    {i > 0 ? (
                      <SetaSimples
                        dir="subir"
                        label={`Subir seção ${s.name}`}
                        onClick={() => act(() => api.moveSecao(s.id, 'subir'), setCategorias)}
                      />
                    ) : (
                      <SetaVazia />
                    )}
                    {i < secoes.length - 1 ? (
                      <SetaSimples
                        dir="descer"
                        label={`Descer seção ${s.name}`}
                        onClick={() => act(() => api.moveSecao(s.id, 'descer'), setCategorias)}
                      />
                    ) : (
                      <SetaVazia />
                    )}
                  </span>
                  <button
                    type="button"
                    className="prow__editar"
                    aria-label={`Renomear seção ${s.name}`}
                    title="Renomear"
                    onClick={() => {
                      setProblema(null);
                      setRenomeando({ id: s.id, nome: s.name });
                    }}
                  >
                    <Icone d={LAPIS} />
                  </button>
                  <Remover
                    acao="Excluir seção"
                    rotulo={s.name}
                    onClick={() => {
                      const n = s.productIds.length;
                      const aviso = n
                        ? ` ${n} ${n === 1 ? 'produto fica' : 'produtos ficam'} sem seção e ${n === 1 ? 'continua' : 'continuam'} no cardápio.`
                        : '';
                      if (window.confirm(`Excluir a seção ${s.name}?${aviso} Isso não pode ser desfeito.`)) {
                        void act(() => api.excluiSecao(s.id), setCategorias, `Seção ${s.name} excluída.`);
                      }
                    }}
                  />
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="secao__nova">
        <input
          aria-label={`Nova seção em ${categoria.name}`}
          placeholder="Nova seção. Ex: Sobremesas"
          maxLength={50}
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          onKeyDown={aoTeclar(() => void incluir())}
        />
        <Adicionar rotulo="Incluir seção" titulo="Incluir seção" onClick={() => void incluir()} />
      </div>
      {problema && (
        <p className="field__error" role="alert">
          {problema}
        </p>
      )}
    </div>
  );
}
