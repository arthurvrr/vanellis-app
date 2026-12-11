import {
  emptyGroup,
  emptyOption,
  MAX_FOTOS_OPCAO,
  MAX_FOTOS_PRODUTO,
  productFromTemplate,
  validateProduct,
  type GroupForm,
  type OptionForm,
  type PhotoForm,
  type ProductForm,
  type TemplateDTO,
} from '@vanellis/shared';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { api, ApiError, type CategoriaPainel } from './api';
import { FotoMiniatura, FotosEditor } from './FotoUpload';
import { Adicionar, Icone, LAPIS, Remover, SetaSimples, SetaVazia, Voltar } from './ListaAgrupada';
import { avisarAoSair, podeSair } from './saida';

const SAIR = 'Sair sem salvar? As mudanças serão perdidas.';

// Prévia do produto (RF91): carregada só quando o editor abre, com o CSS do site junto.
const PreviaProduto = lazy(() => import('./PreviaProduto'));

// Cadastro completo de produto (etapa 3: RF14, RF29, RF30, RF40, RF46; cenários C52–C61).
// Os erros (impedem salvar) e avisos (não impedem) aparecem na hora, pelas mesmas regras
// que o servidor usa.

/** Número digitado com vírgula ou ponto; vazio = null. */
function parseNum(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}
const showNum = (n: number | null, digits = 2) =>
  n === null || Number.isNaN(n) ? '' : String(Number(n.toFixed(digits))).replace('.', ',');

function NumField({
  label,
  value,
  onChange,
  digits = 2,
  suffix,
  integer = false,
  placeholder,
  compacto = false,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  digits?: number;
  suffix?: string;
  integer?: boolean;
  placeholder?: string;
  /** Na linha da opção (RF90): o rótulo fica no cabeçalho do grupo e só os leitores de tela o leem aqui. */
  compacto?: boolean;
}) {
  const [text, setText] = useState(showNum(value, digits));
  // Reflete mudanças de fora (carregar, modelo) sem atrapalhar a digitação: só reescreve o campo
  // se o valor novo não for o que já está digitado. Ajustado durante a renderização, como
  // recomenda o React, em vez de num efeito.
  const [prevValue, setPrevValue] = useState(value);
  if (!Object.is(value, prevValue)) {
    setPrevValue(value);
    if (!Object.is(parseNum(text), value) && !(value === null && text === '')) setText(showNum(value, digits));
  }
  return (
    <label className="nfield">
      <span className={compacto ? 'sr-only' : undefined}>{label}</span>
      <span className="nfield__box">
        <input
          inputMode={integer ? 'numeric' : 'decimal'}
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            const n = parseNum(e.target.value);
            onChange(integer && n !== null && !Number.isNaN(n) ? Math.trunc(n) : n);
          }}
        />
        {suffix && <span className="nfield__suffix">{suffix}</span>}
      </span>
    </label>
  );
}

function Bloco({ titulo, children, ajuda }: { titulo: string; children: ReactNode; ajuda?: string }) {
  return (
    <section className="card-form editor__block">
      <h3>{titulo}</h3>
      {ajuda && <p className="field__help">{ajuda}</p>}
      {children}
    </section>
  );
}

function moveItem<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const copy = [...list];
  [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  return copy;
}

/** Resumo dos ajustes de um grupo, mostrado com eles recolhidos (RF90). */
function resumoGrupo(g: GroupForm, kg: boolean): string {
  const escolhe =
    g.minSelect === 0
      ? `Opcional, até ${g.maxSelect}`
      : g.minSelect === g.maxSelect
        ? `Escolhe ${g.minSelect}`
        : `Escolhe de ${g.minSelect} a ${g.maxSelect}`;
  const preco =
    g.priceMode === 'replace' ? 'cada opção tem seu preço' : g.priceMode === 'add' ? 'soma ao preço' : 'não muda o preço';
  return [
    escolhe,
    preco,
    kg && g.hasWeight && 'faixa de peso',
    !kg && g.hasPdv && 'PDV por opção',
    g.controlsImage && 'troca a foto',
  ]
    .filter(Boolean)
    .join(' · ');
}

const LINHAS = 'M5 7h14M5 12h14M5 17h9';
const LIXEIRA = 'M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3';

/** Rótulos dos campos que cada opção do grupo tem, na ordem da linha (RF90). */
function camposDaOpcao(g: GroupForm, kg: boolean): string[] {
  return [
    g.priceMode && (g.priceMode === 'add' ? 'Soma' : kg ? 'Preço/kg' : 'Preço'),
    g.hasWeight && kg && 'Peso mín.',
    g.hasWeight && kg && 'Peso máx.',
    g.hasPdv && !kg && 'PDV',
  ].filter((x): x is string => Boolean(x));
}

/**
 * Colunas da grade da linha da opção: foto (se o grupo troca a foto), nome, os campos e as ações.
 * A mesma grade vale para o cabeçalho, então os rótulos ficam em cima de cada campo (RF90).
 */
function colunasDaOpcao(g: GroupForm, kg: boolean): CSSProperties {
  // A coluna das ações tem largura fixa (interruptor, descrição, duas setas e remover): assim o
  // cabeçalho, que não tem ações, divide as colunas igual às linhas.
  const colunas = [g.controlsImage && '2.5rem', 'minmax(6rem, 1fr)', ...camposDaOpcao(g, kg).map(() => '6.5rem'), '13.75rem'];
  return { '--opcao-colunas': colunas.filter(Boolean).join(' ') } as CSSProperties;
}

// ---------- escolha do modelo (produto novo) ----------

function EscolheModelo({
  onPick,
}: {
  /** Os cardápios do produto são escolhidos no editor (RF94): o produto começa sem cardápio. */
  onPick: (t: TemplateDTO) => void;
}) {
  const [modelos, setModelos] = useState<TemplateDTO[] | null>(null);
  useEffect(() => {
    api
      .modelos()
      .then(setModelos)
      .catch(() => setModelos([]));
  }, []);
  return (
    <section className="painel__page modelos-pagina" aria-labelledby="novo-title">
      <Voltar href="#produtos" para="Produtos" />
      <h2 id="novo-title">Novo produto</h2>
      <p className="field__help modelos__ajuda">
        Escolha o modelo mais parecido: os grupos de opção já vêm montados e dá para ajustar depois.
      </p>
      <div className="modelos">
        {(modelos ?? []).map((m) => (
          <button key={m.id} type="button" className="modelo" onClick={() => onPick(m)}>
            <strong>{m.name}</strong>
            <span className="tag">{m.saleUnit === 'KG' ? 'Por quilo' : 'Por unidade'}</span>
            <span className="modelo__groups">
              {m.groups.length ? m.groups.map((g) => g.name).join(' · ') : 'Sem opções'}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------- editor ----------

export function ProdutoEditor({
  produtoId,
  categorias,
  onDone,
  onOpen,
  onAuthError,
  aviso,
}: {
  /** Mensagem de sucesso vinda da ação anterior (criado, cópia criada). */
  aviso?: string | null;
  /** null = produto novo */
  produtoId: number | null;
  categorias: CategoriaPainel[];
  onDone: (msg?: string) => void;
  onOpen: (id: number, msg?: string) => void;
  onAuthError: (e: unknown) => boolean;
}) {
  const [form, setForm] = useState<ProductForm | null>(null);
  const [inicial, setInicial] = useState<string>('');
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  // Fotos sendo enviadas agora (produto e opções).
  const [enviandoFotos, setEnviandoFotos] = useState(0);
  const marcarEnvio = useCallback((busy: boolean) => setEnviandoFotos((n) => n + (busy ? 1 : -1)), []);
  const [carregando, setCarregando] = useState(produtoId !== null);
  // Ajustes de grupo e descrições de opção abertos pelo operador (RF90).
  const [ajustesAbertos, setAjustesAbertos] = useState<Set<number | string>>(() => new Set());
  const [descricoesAbertas, setDescricoesAbertas] = useState<Set<string>>(() => new Set());
  // Opções com as fotos abertas abaixo da linha (RF76).
  const [fotosAbertas, setFotosAbertas] = useState<Set<string>>(() => new Set());
  // Celular (RF91): a prévia ocupa a tela no lugar do editor até "Fechar prévia".
  const [verPrevia, setVerPrevia] = useState(false);

  useEffect(() => {
    if (produtoId === null) return;
    // oxlint-disable-next-line react/set-state-in-effect -- mostra "carregando" ao iniciar a busca do produto
    setCarregando(true);
    api
      .cadastro(produtoId)
      .then((f) => {
        setForm(f);
        setInicial(JSON.stringify(f));
      })
      .catch((e: unknown) => onAuthError(e) || setServerErrors([e instanceof Error ? e.message : String(e)]))
      .finally(() => setCarregando(false));
  }, [produtoId, onAuthError]);

  const problems = useMemo(() => (form ? validateProduct(form) : { errors: [], warnings: [] }), [form]);
  const dirty = form !== null && JSON.stringify(form) !== inicial;

  const erro = (e: unknown) => {
    if (onAuthError(e)) return;
    setServerErrors(e instanceof ApiError ? e.errors : [e instanceof Error ? e.message : String(e)]);
  };

  // G22 (C65): com mudança não salva, a barra lateral, a busca do painel, o Voltar e fechar a aba
  // perguntam antes de sair.
  useEffect(() => {
    avisarAoSair(dirty ? SAIR : null);
    return () => avisarAoSair(null);
  }, [dirty]);

  const sair = () => {
    if (podeSair()) onDone();
  };

  if (produtoId === null && !form) {
    return (
      <EscolheModelo
        onPick={(t) => {
          // Sem cardápio por enquanto (RF64, RF94): o operador escolhe no editor.
          const f = productFromTemplate(t, null);
          setForm(f);
          setInicial('');
        }}
      />
    );
  }
  if (carregando || !form) return <p className="status">{serverErrors[0] ?? 'Carregando…'}</p>;

  // Sempre sobre o formulário mais recente: a foto chega depois do envio, e o que foi mudado
  // nesse meio-tempo não pode se perder.
  const set = (patch: Partial<ProductForm>) => setForm((f) => (f ? { ...f, ...patch } : f));
  // Cliques seguidos em "×" ou no menu: cada um parte da lista mais recente.
  // Tirar o produto de um cardápio tira também a seção dele lá (RF72).
  const setCardapios = (fn: (ids: number[]) => number[]) =>
    setForm((f) => {
      if (!f) return f;
      const categoryIds = fn(f.categoryIds);
      const sectionIds = Object.fromEntries(
        Object.entries(f.sectionIds ?? {}).filter(([c]) => categoryIds.includes(Number(c))),
      );
      return { ...f, categoryIds, sectionIds };
    });
  const setSecao = (categoryId: number, sectionId: number | null) =>
    setForm((f) => {
      if (!f) return f;
      const sectionIds = { ...f.sectionIds };
      if (sectionId === null) delete sectionIds[categoryId];
      else sectionIds[categoryId] = sectionId;
      return { ...f, sectionIds };
    });
  const setGroup = (gi: number, patch: Partial<GroupForm>) =>
    setForm((f) => (f ? { ...f, groups: f.groups.map((g, i) => (i === gi ? { ...g, ...patch } : g)) } : f));
  // Fotos (RF76): sempre sobre a lista mais recente, porque a foto chega depois do envio.
  const setFotos = (fn: (fotos: PhotoForm[]) => PhotoForm[]) => setForm((f) => (f ? { ...f, photos: fn(f.photos) } : f));
  const setFotosDaOpcao = (gi: number, oi: number, fn: (fotos: PhotoForm[]) => PhotoForm[]) =>
    setForm((f) =>
      f
        ? {
            ...f,
            groups: f.groups.map((g, i) =>
              i === gi ? { ...g, options: g.options.map((o, j) => (j === oi ? { ...o, photos: fn(o.photos) } : o)) } : g,
            ),
          }
        : f,
    );
  const setOption = (gi: number, oi: number, patch: Partial<OptionForm>) =>
    setForm((f) =>
      f
        ? {
            ...f,
            groups: f.groups.map((g, i) =>
              i === gi ? { ...g, options: g.options.map((o, j) => (j === oi ? { ...o, ...patch } : o)) } : g,
            ),
          }
        : f,
    );

  const salvar = async () => {
    setServerErrors([]);
    if (problems.errors.length) return;
    setSalvando(true);
    try {
      // Gravado: nada mais a perder. Desliga o aviso antes de trocar de tela (a troca é imediata).
      if (produtoId === null) {
        const { id } = await api.criaProduto(form);
        avisarAoSair(null);
        onOpen(id, `${form.name} criado.`);
      } else {
        await api.salvaProduto(produtoId, form);
        setInicial(JSON.stringify(form));
        avisarAoSair(null);
        onDone(`${form.name} salvo.`);
      }
    } catch (e) {
      erro(e);
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async () => {
    // O nome salvo, e não o que está sendo digitado.
    const nome = (JSON.parse(inicial) as ProductForm).name;
    if (!window.confirm(`Excluir ${nome}? Isso não pode ser desfeito.`)) return;
    try {
      await api.excluiProduto(produtoId!);
      avisarAoSair(null); // excluído, não há mudança a perder
      onDone(`${nome} excluído.`);
    } catch (e) {
      erro(e);
    }
  };

  const duplicar = async () => {
    if (dirty && !window.confirm('Duplicar sem salvar as mudanças? A cópia é feita do produto salvo.')) return;
    try {
      const { id } = await api.duplicaProduto(produtoId!);
      avisarAoSair(null); // o operador já aceitou deixar as mudanças para trás
      onOpen(id, 'Cópia criada, indisponível e sem códigos PDV. Ajuste e deixe disponível quando estiver pronta.');
    } catch (e) {
      erro(e);
    }
  };

  const kg = form.saleUnit === 'KG';
  const grupoPreco = form.groups.find((g) => g.priceMode === 'replace');
  const grupoPeso = form.groups.find((g) => g.hasWeight);

  return (
    <section className={verPrevia ? 'painel__page editor editor--previa' : 'painel__page editor'} aria-labelledby="editor-title">
      {/* O produto vem da lista: volta para ela, e não para o começo de Produtos (RF92). */}
      <Voltar href="#produtos/lista" para="Lista de produtos" />
      {aviso && (
        <p className="form-ok agenda__msg" role="status">
          {aviso}
        </p>
      )}
      <div className="editor__head">
        <h2 id="editor-title">{produtoId === null ? 'Novo produto' : form.name || 'Produto'}</h2>
        {produtoId !== null && (
          <button type="button" className="switch__btn" onClick={duplicar} disabled={enviandoFotos > 0}>
            Duplicar
          </button>
        )}
        {/* No celular a prévia não cabe ao lado: o botão troca o editor por ela (RF91). */}
        <button type="button" className="switch__btn editor__ver-previa" onClick={() => setVerPrevia(true)}>
          Ver prévia
        </button>
      </div>

      <div className="editor__corpo">
        <div className="editor__form">
          <Bloco titulo="Dados do produto">
            <div className="field">
              <label htmlFor="p-nome">Nome</label>
              <input id="p-nome" maxLength={100} value={form.name} onChange={(e) => set({ name: e.target.value })} />
            </div>
            {/* Um produto pode estar em vários cardápios, regulares ou especiais, ou em nenhum (RF64). */}
            <div className="field cardapios">
              <span className="cardapios__titulo">Cardápios</span>
              {form.categoryIds.length ? (
                <ul className="cardapios__lista">
                  {form.categoryIds.map((id) => {
                    const c = categorias.find((x) => x.id === id);
                    return (
                      <li key={id} className="cardapios__item">
                        {c?.name ?? 'Cardápio excluído'}
                        {c?.special && ' (especial)'}
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Tirar de ${c?.name ?? 'cardápio'}`}
                          onClick={() => setCardapios((ids) => ids.filter((x) => x !== id))}
                        >
                          ×
                        </button>
                        {/* A seção vale só neste cardápio; só aparece se ele tiver seções (RF72). */}
                        {c && c.sections.length > 0 && (
                          <select
                            className="cardapios__secao"
                            aria-label={`Seção em ${c.name}`}
                            value={form.sectionIds?.[id] ?? ''}
                            onChange={(e) => setSecao(id, e.target.value ? Number(e.target.value) : null)}
                          >
                            <option value="">Sem seção</option>
                            {c.sections.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="cardapios__vazio">Sem cardápio: o produto fica fora do site até ser vinculado.</p>
              )}
              {categorias.some((c) => !form.categoryIds.includes(c.id)) && (
                <select
                  aria-label="Adicionar a um cardápio"
                  value=""
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    if (id) setCardapios((ids) => (ids.includes(id) ? ids : [...ids, id]));
                  }}
                >
                  <option value="">Adicionar a um cardápio…</option>
                  {categorias
                    .filter((c) => !form.categoryIds.includes(c.id))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.special ? ' (especial)' : ''}
                      </option>
                    ))}
                </select>
              )}
              <p className="field__help">
                O cadastro é um só: preço, fotos e opções valem em todos. Num cardápio especial, o produto que também está
                num regular continua com a retirada normal.
              </p>
            </div>
            <div className="field">
              <label htmlFor="p-desc">Descrição</label>
              <textarea
                id="p-desc"
                rows={3}
                maxLength={1000}
                value={form.description ?? ''}
                onChange={(e) => set({ description: e.target.value })}
              />
            </div>
            <div className="field">
              <span className="capa__label">Fotos do produto</span>
              <FotosEditor
                fotos={form.photos}
                max={MAX_FOTOS_PRODUTO}
                nome={form.name.trim() || 'produto'}
                onChange={setFotos}
                onAdd={(url) => setFotos((fotos) => [...fotos, { url, alt: null }])}
                onError={erro}
                onBusy={marcarEnvio}
              />
            </div>
            <div className="field">
              <label htmlFor="p-pdv">Código PDV do produto</label>
              <input
                id="p-pdv"
                maxLength={20}
                value={form.pdvCode ?? ''}
                onChange={(e) => set({ pdvCode: e.target.value || null })}
                placeholder={form.groups.some((g) => g.hasPdv) ? 'Opcional: as opções têm código próprio' : 'Ex: 1001'}
              />
              <p className="field__help">O mesmo código do caixa (PDV). Vai na mensagem do pedido ao lado do item.</p>
            </div>
          </Bloco>

          <Bloco titulo="Venda">
            <div className="radios" role="radiogroup" aria-label="Como é vendido">
              {(['UN', 'KG'] as const).map((u) => (
                <label key={u} className={form.saleUnit === u ? 'radio radio--on' : 'radio'}>
                  <input type="radio" name="unidade" checked={form.saleUnit === u} onChange={() => set({ saleUnit: u })} />
                  {u === 'UN' ? 'Por unidade' : 'Por quilo'}
                </label>
              ))}
            </div>
            <div className="editor__grid">
              <NumField
                label={kg ? 'Preço do quilo' : 'Preço da unidade'}
                suffix="R$"
                value={form.basePrice}
                onChange={(v) => set({ basePrice: v })}
                placeholder={grupoPreco ? `Opcional: ${grupoPreco.name || 'o grupo'} define` : ''}
              />
              <NumField
                label="Quantidade mínima"
                integer
                digits={0}
                value={form.minQuantity}
                onChange={(v) => set({ minQuantity: v ?? 0 })}
              />
              <NumField
                label="Antecedência própria"
                integer
                digits={0}
                suffix="h"
                value={form.leadTimeHours}
                onChange={(v) => set({ leadTimeHours: v })}
                placeholder="Padrão da loja"
              />
              {kg && !grupoPeso && (
                <>
                  <NumField
                    label="Peso mínimo"
                    suffix="kg"
                    digits={3}
                    value={form.weightMinKg}
                    onChange={(v) => set({ weightMinKg: v })}
                  />
                  <NumField
                    label="Peso máximo"
                    suffix="kg"
                    digits={3}
                    value={form.weightMaxKg}
                    onChange={(v) => set({ weightMaxKg: v })}
                  />
                </>
              )}
            </div>
            {kg && (
              <p className="field__help">
                {grupoPeso
                  ? `O peso vem das opções de ${grupoPeso.name || 'tamanho'}.`
                  : 'Produto por quilo precisa de uma faixa de peso para a estimativa: aqui ou num grupo de tamanhos.'}
              </p>
            )}
            <label className="check">
              <input type="checkbox" role="switch" className="interruptor" checked={form.available} onChange={(e) => set({ available: e.target.checked })} />
              Disponível no cardápio
            </label>
            <label className="check">
              <input
                type="checkbox" role="switch" className="interruptor"
                checked={form.priceHidden}
                onChange={(e) => set({ priceHidden: e.target.checked })}
              />
              Ocultar o preço no site
            </label>
            {form.priceHidden && (
              <p className="field__help">
                O cliente pode pedir normalmente: no lugar do preço, o site mostra "Preço informado pelo WhatsApp", e o valor
                não entra no total. O preço continua aqui e na tela Preços.
              </p>
            )}
          </Bloco>

          <Bloco
            titulo="Opções do produto"
            ajuda="Tamanhos, sabores, estilos e adicionais. Cada grupo vira uma pergunta no card do cliente."
          >
            {form.groups.map((g, gi) => {
              const chave = g.id ?? `novo-${gi}`;
              const aberto = ajustesAbertos.has(chave) || !g.name;
              return (
                <div key={chave} className="grupo">
                  <div className="grupo__head">
                    <input
                      id={`g-${gi}`}
                      className="grupo__nome"
                      aria-label="Nome do grupo"
                      maxLength={50}
                      placeholder="Nome do grupo. Ex: Tamanho"
                      value={g.name}
                      onChange={(e) => setGroup(gi, { name: e.target.value })}
                    />
                    <span className="prow__order">
                      {gi > 0 ? (
                        <SetaSimples
                          dir="subir"
                          label={`Subir grupo ${g.name}`}
                          onClick={() => set({ groups: moveItem(form.groups, gi, -1) })}
                        />
                      ) : (
                        <SetaVazia />
                      )}
                      {gi < form.groups.length - 1 ? (
                        <SetaSimples
                          dir="descer"
                          label={`Descer grupo ${g.name}`}
                          onClick={() => set({ groups: moveItem(form.groups, gi, 1) })}
                        />
                      ) : (
                        <SetaVazia />
                      )}
                    </span>
                  </div>

                  {/* Ajustes do grupo recolhidos num resumo; o que menos muda depois de montado (RF90). */}
                  <button
                    type="button"
                    className="grupo__ajustes"
                    aria-expanded={aberto}
                    aria-controls={`g-${gi}-ajustes`}
                    aria-label={`Ajustes do grupo ${g.name}: ${resumoGrupo(g, kg)}`}
                    onClick={() =>
                      setAjustesAbertos((s) => {
                        const n = new Set(s);
                        if (n.has(chave)) n.delete(chave);
                        else n.add(chave);
                        return n;
                      })
                    }
                  >
                    <span>{resumoGrupo(g, kg)}</span>
                    {/* O mesmo lápis da lista de produtos: o padrão de "editar" no painel (RF90). */}
                    <Icone d={LAPIS} />
                  </button>
                  {aberto && (
                    <div className="grupo__traits" id={`g-${gi}-ajustes`}>
                      <div className="grupo__campos">
                        <label>
                          Preço das opções
                          <select
                            value={g.priceMode ?? ''}
                            onChange={(e) => setGroup(gi, { priceMode: (e.target.value || null) as GroupForm['priceMode'] })}
                          >
                            <option value="">Não muda o preço</option>
                            <option value="replace">Cada opção tem seu preço</option>
                            <option value="add">Soma ao preço (adicional)</option>
                          </select>
                        </label>
                        <NumField
                          label="Escolhas mín."
                          integer
                          digits={0}
                          value={g.minSelect}
                          onChange={(v) => setGroup(gi, { minSelect: v ?? 0 })}
                        />
                        <NumField
                          label="Escolhas máx."
                          integer
                          digits={0}
                          value={g.maxSelect}
                          onChange={(v) => setGroup(gi, { maxSelect: v ?? 1 })}
                        />
                      </div>
                      {/* Interruptores um embaixo do outro, depois dos campos (RF90). */}
                      <div className="grupo__chaves">
                        <label className="check">
                          <input
                            type="checkbox"
                            role="switch"
                            className="interruptor"
                            checked={g.controlsImage}
                            onChange={(e) => setGroup(gi, { controlsImage: e.target.checked })}
                          />
                          Troca a foto do produto
                        </label>
                        {kg ? (
                          <label className="check">
                            <input
                              type="checkbox"
                              role="switch"
                              className="interruptor"
                              checked={g.hasWeight}
                              onChange={(e) => setGroup(gi, { hasWeight: e.target.checked })}
                            />
                            Opções com faixa de peso
                          </label>
                        ) : (
                          <label className="check">
                            <input
                              type="checkbox"
                              role="switch"
                              className="interruptor"
                              checked={g.hasPdv}
                              onChange={(e) => setGroup(gi, { hasPdv: e.target.checked })}
                            />
                            Cada opção tem código PDV
                          </label>
                        )}
                      </div>
                    </div>
                  )}

                  {/* A linha da opção é uma grade: foto, nome, campos do grupo e ações, alinhados entre
                      as opções; os rótulos dos campos ficam uma vez só, no cabeçalho (RF90). */}
                  {camposDaOpcao(g, kg).length > 0 && g.options.length > 0 && (
                    <div className="opcoes__cabeca" aria-hidden="true" style={colunasDaOpcao(g, kg)}>
                      {g.controlsImage && <span />}
                      <span />
                      {camposDaOpcao(g, kg).map((c) => (
                        <span key={c}>{c}</span>
                      ))}
                      <span />
                    </div>
                  )}
                  <ul className="opcoes" style={colunasDaOpcao(g, kg)}>
                    {g.options.map((o, oi) => {
                      const chaveOpcao = o.id ? `o${o.id}` : `${chave}-${oi}`;
                      const comDescricao = o.description !== null || descricoesAbertas.has(chaveOpcao);
                      return (
                        <li key={o.id ?? `nova-${oi}`} className="opcao">
                          <div className="opcao__linha">
                            {g.controlsImage && (
                              // A miniatura da linha é a foto principal: enviar sem foto põe a primeira,
                              // trocar troca a principal, o × tira a principal (RN86).
                              <FotoMiniatura
                                value={o.photos[0]?.url ?? null}
                                nome={o.name}
                                onChange={(url) =>
                                  setFotosDaOpcao(gi, oi, (fotos) =>
                                    url === null ? fotos.slice(1) : [{ url, alt: fotos[0]?.alt ?? null }, ...fotos.slice(1)],
                                  )
                                }
                                onError={erro}
                                onBusy={marcarEnvio}
                              />
                            )}
                            <input
                              className="opcao__name"
                              aria-label="Nome da opção"
                              placeholder="Ex: Pequena"
                              maxLength={50}
                              value={o.name}
                              onChange={(e) => setOption(gi, oi, { name: e.target.value })}
                            />
                            {g.priceMode && (
                              <NumField
                                compacto
                                label={g.priceMode === 'add' ? 'Soma' : kg ? 'Preço/kg' : 'Preço'}
                                suffix="R$"
                                value={o.price}
                                onChange={(v) => setOption(gi, oi, { price: v })}
                              />
                            )}
                            {g.hasWeight && kg && (
                              <>
                                <NumField
                                  compacto
                                  label="Peso mín."
                                  suffix="kg"
                                  digits={3}
                                  value={o.weightMinKg}
                                  onChange={(v) => setOption(gi, oi, { weightMinKg: v })}
                                />
                                <NumField
                                  compacto
                                  label="Peso máx."
                                  suffix="kg"
                                  digits={3}
                                  value={o.weightMaxKg}
                                  onChange={(v) => setOption(gi, oi, { weightMaxKg: v })}
                                />
                              </>
                            )}
                            {g.hasPdv && !kg && (
                              <label className="nfield">
                                <span className="sr-only">PDV</span>
                                <input
                                  maxLength={20}
                                  placeholder="PDV"
                                  value={o.pdvCode ?? ''}
                                  onChange={(e) => setOption(gi, oi, { pdvCode: e.target.value || null })}
                                />
                              </label>
                            )}
                            <span className="opcao__acoes">
                              <input
                                type="checkbox"
                                role="switch"
                                className="interruptor"
                                aria-label={`${o.name || 'Opção'} disponível`}
                                title="Disponível"
                                checked={o.available}
                                onChange={(e) => setOption(gi, oi, { available: e.target.checked })}
                              />
                              <button
                                type="button"
                                className="seta-simples opcao__descricao"
                                aria-label={`Descrição de ${o.name}`}
                                aria-pressed={comDescricao}
                                title="Descrição"
                                onClick={() => {
                                  if (comDescricao) {
                                    // Fechar apaga a descrição: aberta e vazia não vai para o site.
                                    setOption(gi, oi, { description: null });
                                    setDescricoesAbertas((s) => {
                                      const n = new Set(s);
                                      n.delete(chaveOpcao);
                                      return n;
                                    });
                                  } else setDescricoesAbertas((s) => new Set(s).add(chaveOpcao));
                                }}
                              >
                                <Icone d={LINHAS} />
                              </button>
                              {oi > 0 ? (
                                <SetaSimples
                                  dir="subir"
                                  label={`Subir ${o.name}`}
                                  onClick={() => setGroup(gi, { options: moveItem(g.options, oi, -1) })}
                                />
                              ) : (
                                <SetaVazia />
                              )}
                              {oi < g.options.length - 1 ? (
                                <SetaSimples
                                  dir="descer"
                                  label={`Descer ${o.name}`}
                                  onClick={() => setGroup(gi, { options: moveItem(g.options, oi, 1) })}
                                />
                              ) : (
                                <SetaVazia />
                              )}
                              <Remover
                                acao="Remover opção"
                                rotulo={o.name}
                                onClick={() => setGroup(gi, { options: g.options.filter((_, i) => i !== oi) })}
                              />
                            </span>
                          </div>
                          {comDescricao && (
                            <textarea
                              className="opcao__desc"
                              aria-label={`Descrição da opção ${o.name}`}
                              placeholder="Aparece no site quando o cliente escolhe esta opção. Ex: Aproximadamente 50 gramas"
                              maxLength={300}
                              rows={2}
                              value={o.description ?? ''}
                              onChange={(e) => {
                                // Vazia vira null, como antes; o campo continua aberto enquanto o operador escreve.
                                if (!e.target.value) setDescricoesAbertas((s) => new Set(s).add(chaveOpcao));
                                setOption(gi, oi, { description: e.target.value || null });
                              }}
                            />
                          )}
                          {/* Mais fotos da opção (RF76): abrem abaixo da linha, só depois da primeira. */}
                          {g.controlsImage && o.photos.length > 0 && (
                            <button
                              type="button"
                              className="link opcao__fotos-abrir"
                              aria-expanded={fotosAbertas.has(chaveOpcao)}
                              onClick={() =>
                                setFotosAbertas((s) => {
                                  const n = new Set(s);
                                  if (n.has(chaveOpcao)) n.delete(chaveOpcao);
                                  else n.add(chaveOpcao);
                                  return n;
                                })
                              }
                            >
                              Fotos de {o.name || 'opção'} ({o.photos.length}/{MAX_FOTOS_OPCAO})
                            </button>
                          )}
                          {g.controlsImage && o.photos.length > 0 && fotosAbertas.has(chaveOpcao) && (
                            <FotosEditor
                              fotos={o.photos}
                              max={MAX_FOTOS_OPCAO}
                              nome={o.name || 'opção'}
                              onChange={(fn) => setFotosDaOpcao(gi, oi, fn)}
                              onAdd={(url) => setFotosDaOpcao(gi, oi, (fotos) => [...fotos, { url, alt: null }])}
                              onError={erro}
                              onBusy={marcarEnvio}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <div className="grupo__fim">
                    <Adicionar
                      rotulo={`Adicionar opção em ${g.name || 'grupo'}`}
                      titulo="Adicionar opção"
                      onClick={() => setGroup(gi, { options: [...g.options, emptyOption()] })}
                    />
                    {/* Excluir o grupo inteiro é mais raro e apaga mais do que remover uma opção: botão
                        com texto no fim do grupo, como o "Excluir produto" no fim do editor (RF90). */}
                    <button
                      type="button"
                      className="grupo__excluir"
                      aria-label={`Excluir grupo ${g.name}`.trim()}
                      onClick={() => {
                        if (!g.options.length || window.confirm(`Excluir o grupo ${g.name || ''} e suas opções?`))
                          set({ groups: form.groups.filter((_, i) => i !== gi) });
                      }}
                    >
                      <Icone d={LIXEIRA} />
                      Excluir grupo
                    </button>
                  </div>
                </div>
              );
            })}
            <button
              type="button"
              className="switch__btn agenda__open"
              onClick={() => set({ groups: [...form.groups, { ...emptyGroup(), hasWeight: false }] })}
            >
              + Adicionar grupo
            </button>
          </Bloco>

          {/* Ações no fim da tela, sem barra fixa (RF90): avisos, salvar, cancelar e excluir. */}
          <div className="editor__acoes-fim">
            {(problems.errors.length > 0 || serverErrors.length > 0) && (
              <ul className="editor__errors" role="alert">
                {[...serverErrors, ...problems.errors].map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            {problems.warnings.length > 0 && problems.errors.length === 0 && (
              <ul className="editor__warnings">
                {problems.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
            {/* Salvar antes de a foto chegar gravaria o produto sem ela. */}
            <button
              type="button"
              className="add editor__salvar"
              disabled={salvando || enviandoFotos > 0 || problems.errors.length > 0}
              onClick={salvar}
            >
              {enviandoFotos > 0 ? 'Enviando foto…' : salvando ? 'Salvando…' : produtoId === null ? 'Criar produto' : 'Salvar'}
            </button>
            <button type="button" className="linha-acao" onClick={sair}>
              Cancelar
            </button>
            {produtoId !== null && (
              <button type="button" className="linha-acao linha-acao--perigo" onClick={excluir}>
                Excluir produto
              </button>
            )}
          </div>
        </div>

        {/* Prévia do card do cliente, ao lado no computador (RF91). */}
        <aside className="editor__previa" aria-label="Prévia do produto">
          <div className="editor__previa-topo">
            <span>Como o cliente vê</span>
            <button type="button" className="switch__btn editor__fechar-previa" onClick={() => setVerPrevia(false)}>
              Fechar prévia
            </button>
          </div>
          <Suspense fallback={<p className="status">Carregando a prévia…</p>}>
            <PreviaProduto form={form} />
          </Suspense>
        </aside>
      </div>
    </section>
  );
}
