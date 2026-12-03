import { formatDates, sectionNameProblem, shortDate, specialMenuProblem, type Until } from '@vanellis/shared';
import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type CategoriaPainel, type ProdutoLista } from './api';
import { FotoUpload } from './FotoUpload';
import { Grupo, Icone, LAPIS, Linha, SetaSimples, SetaVazia, Voltar } from './ListaAgrupada';
import { ProdutoEditor } from './ProdutoEditor';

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
  if (h === '#categorias') return 'categorias';
  if (h === '#produtos/lista' || h === '#produtos-sem-pdv') return 'produtos';
  return 'inicio';
}

const ICONES = {
  lista: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  categorias: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  novo: 'M12 5v14M5 12h14',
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
        <Linha href="#precos" icone={ICONES.precos} nome="Preços" />
      </Grupo>
    </section>
  );
}

function Seta({ dir, label, onClick }: { dir: 'subir' | 'descer'; label: string; onClick: () => void }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path
          d={dir === 'subir' ? 'M6 14l6-6 6 6' : 'M6 10l6 6 6-6'}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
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

  useEffect(() => {
    const onHash = () => {
      setEditor(editorDoEndereco());
      setAba(abaDoEndereco());
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const erro = useCallback(
    (e: unknown) => {
      if (!onAuthError(e)) setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    },
    [onAuthError],
  );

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
          window.location.hash = '#produtos/lista';
          recarregar();
          setMsg(text ? { ok: true, text } : null);
        }}
        onOpen={(id, text) => {
          recarregar();
          window.location.hash = `#produto/${id}`;
          setMsg(text ? { ok: true, text } : null);
        }}
      />
    );
  }

  if (aba === 'inicio') return <InicioProdutos produtos={produtos} categorias={categorias} />;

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
        />
      ) : (
        <ListaCategorias
          categorias={categorias}
          act={act}
          setCategorias={(c) => {
            setCategorias(c);
            // Excluir ou mudar um cardápio muda os cardápios dos produtos (RF65, RN70).
            void api.produtos().then(setProdutos).catch(erro);
          }}
          erro={erro}
        />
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
}: {
  categorias: CategoriaPainel[];
  produtos: ProdutoLista[];
  filtroCat: Filtro;
  setFiltroCat: (v: Filtro) => void;
  act: <T>(fn: () => Promise<T>, apply: (v: T) => void, ok?: string) => Promise<boolean>;
  setProdutos: (p: ProdutoLista[]) => void;
}) {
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
        if (!todos.length) return null;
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
                if (!doBloco.length) return null;
                return (
                  <div key={b.key}>
                    {b.nome && <h4 className="plist__secao">{b.nome}</h4>}
                    <LinhasProdutos
                      lista={doBloco}
                      categoryId={c.id}
                      ordenar={ordenar}
                      act={act}
                      setProdutos={setProdutos}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}


/** As linhas de um bloco da lista: um cardápio, ou uma seção dele (RF89). */
function LinhasProdutos({
  lista,
  categoryId,
  ordenar,
  act,
  setProdutos,
}: {
  lista: ProdutoLista[];
  categoryId: number | null;
  ordenar: boolean;
  act: <T>(fn: () => Promise<T>, apply: (v: T) => void, ok?: string) => Promise<boolean>;
  setProdutos: (p: ProdutoLista[]) => void;
}) {
  return (
    <ul>
      {lista.map((p, pos) => (
        <li key={p.id} className={p.available ? 'prow' : 'prow prow--off'}>
          <Thumb src={p.imageUrl} />
          <div className="prow__info">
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
          </div>
          {ordenar ? (
            categoryId !== null && (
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
            )
          ) : (
            <>
              <input
                type="checkbox"
                role="switch"
                className="interruptor"
                aria-label={`${p.name} disponível`}
                checked={p.available}
                onChange={() =>
                  act(
                    () => api.disponivel(p.id, !p.available),
                    setProdutos,
                    `${p.name}: ${p.available ? 'indisponível' : 'disponível'} no cardápio.`,
                  )
                }
              />
              <a className="prow__editar" href={`#produto/${p.id}`} aria-label={`Editar ${p.name}`} title="Editar">
                <Icone d={LAPIS} />
              </a>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Filtro da lista de produtos: todos, um cardápio, ou os sem cardápio. */
type Filtro = number | 'todas' | 'sem';

// ---------- categorias ----------

/** Capa da categoria (RF52): o mesmo envio de foto do cadastro de produto (G25), com a explicação. */
function FotoCapa({
  value,
  onChange,
  erro,
  onBusy,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  erro: (e: unknown) => void;
  onBusy: (busy: boolean) => void;
}) {
  return (
    <div className="field capa">
      <span className="capa__label">Foto de capa (opcional)</span>
      <FotoUpload value={value} onChange={onChange} onError={erro} onBusy={onBusy} label="Foto de capa" />
      <p className="field__help">Sem capa, o cartão da entrada usa a foto do primeiro produto.</p>
    </div>
  );
}

type Especial = { visibleFrom: string; pickupDates: string[] };
const vazio = {
  name: '',
  description: '',
  coverImageUrl: null as string | null,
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
          <label htmlFor="esp-de">Aparece no site de</label>
          <input
            id="esp-de"
            type="date"
            value={value.visibleFrom}
            onChange={(e) => onChange({ ...value, visibleFrom: e.target.value })}
          />
        </div>
      </div>
      <p className="field__help">
        Não há data de fim: o cardápio sai do site sozinho quando nenhuma data de retirada aceita mais pedidos. Numa
        data especial, vale o prazo dela (Agenda &gt; Datas especiais); num dia normal, vale a antecedência dos itens.
      </p>
      <div className="field">
        <label htmlFor="esp-data">Datas de retirada (os produtos só podem ser retirados nelas)</label>
        <div className="especial__linha">
          <input id="esp-data" type="date" value={nova} onChange={(e) => setNova(e.target.value)} />
          <button type="button" className="switch__btn" onClick={incluir} disabled={!nova}>
            Incluir data
          </button>
        </div>
        {value.pickupDates.length > 0 && (
          <ul className="especial__datas">
            {value.pickupDates.map((d) => (
              <li key={d}>
                {shortDate(d)}/{d.slice(0, 4)}
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Tirar a data ${shortDate(d)}`}
                  onClick={() => onChange({ ...value, pickupDates: value.pickupDates.filter((x) => x !== d) })}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="field__help">
        Se a data de retirada é uma data especial da Agenda (como 24/12), o cliente escolhe só o dia. Itens do cardápio
        regular no mesmo pedido vêm junto nessa data.
      </p>
    </div>
  );
}

function ListaCategorias({
  categorias,
  act,
  setCategorias,
  erro,
}: {
  categorias: CategoriaPainel[];
  act: <T>(fn: () => Promise<T>, apply: (v: T) => void, ok?: string) => Promise<boolean>;
  setCategorias: (c: CategoriaPainel[]) => void;
  erro: (e: unknown) => void;
}) {
  const [editando, setEditando] = useState<number | 'nova' | null>(null);
  const [comSecoes, setComSecoes] = useState<number | null>(null);
  const [form, setForm] = useState(vazio);
  const [enviandoCapa, setEnviandoCapa] = useState(false);

  const abrir = (c: CategoriaPainel | null) => {
    setEditando(c ? c.id : 'nova');
    setForm(
      c
        ? {
            name: c.name,
            description: c.description ?? '',
            coverImageUrl: c.coverImageUrl,
            especial: c.special !== null,
            special: c.special
              ? { visibleFrom: c.special.visibleFrom, pickupDates: c.special.pickupDates }
              : vazio.special,
          }
        : vazio,
    );
  };

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const dados = {
      name: form.name,
      description: form.description || null,
      coverImageUrl: form.coverImageUrl,
      special: form.especial ? form.special : null,
    };
    const ok = await act(
      () => (editando === 'nova' ? api.criaCategoria(dados) : api.editaCategoria(editando as number, dados)),
      setCategorias,
      editando === 'nova' ? `Categoria "${form.name}" criada.` : 'Categoria salva.',
    );
    if (ok) setEditando(null);
  };

  const problemaEspecial = form.especial ? specialMenuProblem(form.special) : null;

  const formulario = (
    <form className="cat-form" onSubmit={salvar}>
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
      <FotoCapa
        value={form.coverImageUrl}
        onChange={(url) => setForm((f) => ({ ...f, coverImageUrl: url }))}
        erro={erro}
        onBusy={setEnviandoCapa}
      />
      <label className="check especial__toggle">
        <input
          type="checkbox" role="switch" className="interruptor"
          checked={form.especial}
          onChange={(e) => setForm({ ...form, especial: e.target.checked })}
        />
        Cardápio especial (ex: Ceia de Natal): aparece só num período e tem datas de retirada próprias
      </label>
      {form.especial && <CamposEspecial value={form.special} onChange={(special) => setForm({ ...form, special })} />}
      {problemaEspecial && (
        <p className="field__error" role="alert">
          {problemaEspecial}
        </p>
      )}
      <div className="agenda__actions">
        <button type="button" className="link" onClick={() => setEditando(null)}>
          Cancelar
        </button>
        {/* Salvar antes de a capa chegar gravaria a categoria sem ela. */}
        <button type="submit" className="add" disabled={problemaEspecial !== null || enviandoCapa}>
          {enviandoCapa ? 'Enviando foto…' : editando === 'nova' ? 'Criar categoria' : 'Salvar'}
        </button>
      </div>
    </form>
  );

  return (
    <section className="card-form plist">
      <p className="field__help">
        Cada categoria é uma aba do cardápio e um cartão na entrada. Uma categoria sem produtos não aparece no site.
      </p>
      <ul>
        {categorias.map((c, i) =>
          editando === c.id ? (
            <li key={c.id} className="prow prow--form">
              {formulario}
            </li>
          ) : (
            <Fragment key={c.id}>
              <li className="prow">
                <Thumb src={c.coverImageUrl} />
                <div className="prow__info">
                  <strong>{c.name}</strong>
                  <span className="prow__desc">{c.description ?? 'Sem frase'}</span>
                  <span className="tag">
                    {c.productCount} {c.productCount === 1 ? 'produto' : 'produtos'}
                    {c.productCount === 0 && ' · não aparece no site'}
                  </span>
                  {c.special && (
                    <span className={situacaoEspecial(c).aviso ? 'tag tag--warn' : 'tag tag--especial'}>
                      ★ Especial · {situacaoEspecial(c).texto}
                    </span>
                  )}
                  {c.specialWarnings.map((w) => (
                    <span key={w} className="tag tag--warn">
                      {w}
                    </span>
                  ))}
                </div>
                {c.special && (
                  <button
                    type="button"
                    className={c.special.hidden ? 'toggle' : 'toggle toggle--on'}
                    aria-pressed={!c.special.hidden}
                    onClick={() =>
                      act(
                        () => api.ocultaCategoria(c.id, !c.special!.hidden),
                        setCategorias,
                        c.special!.hidden ? `${c.name} reexibido.` : `${c.name} oculto: saiu do site.`,
                      )
                    }
                  >
                    {c.special.hidden ? 'Reexibir' : 'Ocultar'}
                  </button>
                )}
                <span className="prow__order">
                  {i > 0 && (
                    <Seta
                      dir="subir"
                      label={`Subir ${c.name}`}
                      onClick={() => act(() => api.moveCategoria(c.id, 'subir'), setCategorias)}
                    />
                  )}
                  {i < categorias.length - 1 && (
                    <Seta
                      dir="descer"
                      label={`Descer ${c.name}`}
                      onClick={() => act(() => api.moveCategoria(c.id, 'descer'), setCategorias)}
                    />
                  )}
                </span>
                <button
                  type="button"
                  className="link"
                  aria-label={`Seções de ${c.name}`}
                  aria-expanded={comSecoes === c.id}
                  onClick={() => setComSecoes(comSecoes === c.id ? null : c.id)}
                >
                  Seções ({c.sections.length})
                </button>
                <button type="button" className="link" onClick={() => abrir(c)}>
                  Editar
                </button>
                <button
                  type="button"
                  className="link link--danger"
                  onClick={() => {
                    // Os produtos dela são desvinculados, sem ser excluídos (RF65, RN70, C132, C133).
                    const sozinhos = c.exclusiveCount;
                    const outros = c.productCount - sozinhos;
                    const partes = [
                      outros ? `${outros} ${outros === 1 ? 'produto continua' : 'produtos continuam'} nos outros cardápios` : '',
                      sozinhos
                        ? `${sozinhos} ${sozinhos === 1 ? 'produto fica' : 'produtos ficam'} sem cardápio e ${sozinhos === 1 ? 'sai' : 'saem'} do site, até ser${sozinhos === 1 ? '' : 'em'} vinculado${sozinhos === 1 ? '' : 's'} de novo`
                        : '',
                    ].filter(Boolean);
                    const aviso = partes.length ? ` ${partes.join('; ')}. Nenhum produto é excluído.` : '';
                    if (window.confirm(`Excluir a categoria ${c.name}?${aviso} Isso não pode ser desfeito.`)) {
                      void act(() => api.excluiCategoria(c.id), setCategorias, `Categoria ${c.name} excluída.`);
                    }
                  }}
                >
                  Excluir
                </button>
              </li>
              {comSecoes === c.id && (
                <li className="prow prow--form">
                  <SecoesDoCardapio categoria={c} act={act} setCategorias={setCategorias} />
                </li>
              )}
            </Fragment>
          ),
        )}
      </ul>
      {editando === 'nova' ? (
        <div className="prow--form">{formulario}</div>
      ) : (
        <button type="button" className="switch__btn agenda__open" onClick={() => abrir(null)}>
          Nova categoria
        </button>
      )}
    </section>
  );
}

/**
 * As seções de um cardápio (RF71): criar, renomear, ordenar e excluir. Excluir deixa os produtos
 * sem seção, no cardápio, depois de confirmar quantos são (RN82).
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

  const incluir = async (e: FormEvent) => {
    e.preventDefault();
    if (!conferir(nova)) return;
    if (await act(() => api.criaSecao(categoria.id, nova), setCategorias)) setNova('');
  };

  const renomear = async (e: FormEvent) => {
    e.preventDefault();
    if (!renomeando || !conferir(renomeando.nome, renomeando.id)) return;
    if (await act(() => api.renomeiaSecao(renomeando.id, renomeando.nome), setCategorias)) setRenomeando(null);
  };

  return (
    <div className="secoes">
      <p className="field__help">
        As seções organizam {categoria.name} no site, na ordem abaixo. Os produtos sem seção aparecem no fim. A seção de
        cada produto é escolhida no cadastro dele.
      </p>
      {secoes.length > 0 && (
        <ul className="secoes__lista" aria-label={`Seções de ${categoria.name}`}>
          {secoes.map((s, i) => (
            <li key={s.id} className="secao">
              {renomeando?.id === s.id ? (
                <form className="secao__form" onSubmit={renomear}>
                  <input
                    aria-label={`Novo nome de ${s.name}`}
                    maxLength={50}
                    value={renomeando.nome}
                    onChange={(e) => setRenomeando({ id: s.id, nome: e.target.value })}
                  />
                  <button type="submit" className="switch__btn">
                    Salvar nome
                  </button>
                  <button type="button" className="link" onClick={() => setRenomeando(null)}>
                    Cancelar
                  </button>
                </form>
              ) : (
                <>
                  <span className="prow__order">
                    {i > 0 && (
                      <Seta
                        dir="subir"
                        label={`Subir seção ${s.name}`}
                        onClick={() => act(() => api.moveSecao(s.id, 'subir'), setCategorias)}
                      />
                    )}
                    {i < secoes.length - 1 && (
                      <Seta
                        dir="descer"
                        label={`Descer seção ${s.name}`}
                        onClick={() => act(() => api.moveSecao(s.id, 'descer'), setCategorias)}
                      />
                    )}
                  </span>
                  <span className="secao__nome">{s.name}</span>
                  <span className="tag">
                    {s.productIds.length} {s.productIds.length === 1 ? 'produto' : 'produtos'}
                  </span>
                  <button
                    type="button"
                    className="link"
                    aria-label={`Renomear seção ${s.name}`}
                    onClick={() => {
                      setProblema(null);
                      setRenomeando({ id: s.id, nome: s.name });
                    }}
                  >
                    Renomear
                  </button>
                  <button
                    type="button"
                    className="link link--danger"
                    aria-label={`Excluir seção ${s.name}`}
                    onClick={() => {
                      const n = s.productIds.length;
                      const aviso = n
                        ? ` ${n} ${n === 1 ? 'produto fica' : 'produtos ficam'} sem seção e ${n === 1 ? 'continua' : 'continuam'} no cardápio.`
                        : '';
                      if (window.confirm(`Excluir a seção ${s.name}?${aviso} Isso não pode ser desfeito.`)) {
                        void act(() => api.excluiSecao(s.id), setCategorias, `Seção ${s.name} excluída.`);
                      }
                    }}
                  >
                    Excluir
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="secao__form" onSubmit={incluir}>
        <input
          aria-label={`Nova seção em ${categoria.name}`}
          placeholder="Ex: Sobremesas"
          maxLength={50}
          value={nova}
          onChange={(e) => setNova(e.target.value)}
        />
        <button type="submit" className="switch__btn">
          Incluir seção
        </button>
      </form>
      {problema && (
        <p className="field__error" role="alert">
          {problema}
        </p>
      )}
    </div>
  );
}
