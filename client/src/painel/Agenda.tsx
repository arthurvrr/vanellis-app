import {
  addDays,
  dayPeriods,
  deliveryProblem,
  formatDates,
  formatPeriods,
  specialWindowProblem,
  weekHoursProblem,
  weekSummary,
} from '@vanellis/shared';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, type AgendaPainel, type Horario } from './api';
import { Adicionar, Ajuda, Grupo, Icone, LAPIS, Linha, Remover, Voltar } from './ListaAgrupada';
import { avisarAoSair } from './saida';

// Tela Agenda do painel (RF20, RF21, RF22, RF35; cenários C24–C35). Uma lista agrupada leva à
// tela de cada seção (RF88).
// O site do cliente já segue todas estas regras; aqui o operador as mantém.

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const ORDEM = [1, 2, 3, 4, 5, 6, 0]; // segunda primeiro, como a padaria pensa a semana

/** 2026-12-24 → 24/12/2026 */
const br = (d: string) => d.split('-').reverse().join('/');
const hora = (t: string) => t.replace(':', 'h');

function periodo(validFrom: string, validUntil: string | null) {
  return validUntil ? `de ${br(validFrom)} a ${br(validUntil)}` : `a partir de ${br(validFrom)}`;
}

function resumoSemana(hours: Horario[]) {
  return ORDEM.map((wd) => {
    const ps = dayPeriods(hours, wd);
    return `${DIAS[wd]!.slice(0, 3)} ${ps.length ? formatPeriods(ps) : 'fechado'}`;
  }).join(' · ');
}

function descreveRestricao(r: AgendaPainel['restrictions'][number]) {
  const dia = r.weekday === null ? 'Todos os dias' : DIAS[r.weekday];
  const regra =
    r.start === '00:00'
      ? `retirada só a partir das ${hora(r.end)}`
      : `sem retirada das ${hora(r.start)} às ${hora(r.end)}`;
  return `${dia}: ${regra}${r.label ? ` (${r.label})` : ''}`;
}

// ---------- editor da semana ----------

// Um dia pode ter vários períodos, como o intervalo de almoço (C67).
type Periodo = { open: string; close: string };
// Um dia sem período está fechado (RF86): não há interruptor de dia aberto.
type Semana = Record<number, Periodo[]>;

function toSemana(hours: Horario[]): Semana {
  const s: Semana = {};
  for (let wd = 0; wd < 7; wd++) {
    const ps = dayPeriods(hours, wd).map(({ open, close }) => ({ open, close }));
    s[wd] = ps;
  }
  return s;
}
const fromSemana = (s: Semana): Horario[] =>
  ORDEM.flatMap((wd) => s[wd]!.map((p) => ({ weekday: wd, ...p })));

/** Problema do horário digitado, na hora, pela mesma regra do servidor (C29, C68). */
const problemaSemana = (s: Semana) => weekHoursProblem(fromSemana(s));

const minutos = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * O período que o botão verde inclui (RF86), sempre sem se sobrepor aos que existem: no dia
 * fechado, 7h30–19h; um período que passa do almoço vira dois (7h30–12h e 14h–18h); senão,
 * 1h depois do último, até 23h; e, sem espaço depois, no maior intervalo livre entre eles, com
 * 15 minutos de folga de cada lado. Sem espaço nenhum, `null`: o botão some.
 */
function proximoPeriodo(periodos: Periodo[]): Periodo[] | null {
  const ps = [...periodos].sort((a, b) => a.open.localeCompare(b.open));
  const last = ps.at(-1);
  if (!last) return [{ open: '07:30', close: '19:00' }];
  if (last.open < '12:00' && last.close > '14:00')
    return [...ps.slice(0, -1), { open: last.open, close: '12:00' }, { open: '14:00', close: last.close }];
  const abre = minutos(last.close) + 60;
  const fecha = Math.min(minutos(last.close) + 180, 23 * 60);
  if (abre < fecha) return [...ps, { open: hhmm(abre), close: hhmm(fecha) }];
  let melhor: { i: number; folga: number } | null = null;
  for (let i = 1; i < ps.length; i++) {
    const folga = minutos(ps[i]!.open) - minutos(ps[i - 1]!.close);
    if (folga >= 60 && (!melhor || folga > melhor.folga)) melhor = { i, folga };
  }
  if (!melhor) return null;
  const novo = { open: hhmm(minutos(ps[melhor.i - 1]!.close) + 15), close: hhmm(minutos(ps[melhor.i]!.open) - 15) };
  return [...ps.slice(0, melhor.i), novo, ...ps.slice(melhor.i)];
}

/** "na Segunda", "no Sábado": o artigo do dia da semana. */
const noDia = (wd: number) => `${wd === 0 || wd === 6 ? 'no' : 'na'} ${DIAS[wd]}`;

/** Botão de incluir (RF86): só o círculo verde com mais, como nas listas do iPhone. */
/**
 * Horário de cada dia (RF86): os períodos em grade, dois por linha (um no celular), cada um com o
 * botão vermelho de remover, e o botão verde que inclui mais um. Sem período, o dia está fechado.
 */
function EditorSemana({ value, onChange }: { value: Semana; onChange: (s: Semana) => void }) {
  return (
    <div className="week" role="group" aria-label="Horário de cada dia">
      {ORDEM.map((wd) => {
        const periodos = value[wd]!;
        const set = (ps: Periodo[]) => onChange({ ...value, [wd]: ps });
        const setPeriodo = (i: number, patch: Partial<Periodo>) =>
          set(periodos.map((p, j) => (j === i ? { ...p, ...patch } : p)));
        // O verde fica logo depois do último período, ou ao lado de "Fechado"; some no 4º período.
        const proximo = periodos.length < 4 ? proximoPeriodo(periodos) : null;
        const adicionar = proximo && (
          <Adicionar rotulo={`Adicionar horário ${noDia(wd)}`} titulo="Adicionar horário" onClick={() => set(proximo)} />
        );
        return (
          <div key={wd} className="week__row" role="group" aria-label={DIAS[wd]}>
            <span className="week__day">{DIAS[wd]}</span>
            <div className="week__periods">
              {periodos.length === 0 && (
                <div className="week__times">
                  <span className="week__closed">Fechado</span>
                  {adicionar}
                </div>
              )}
              {periodos.map((p, i) => (
                <div key={i} className="week__times">
                  <input
                    type="time"
                    aria-label={`${DIAS[wd]}, período ${i + 1}: abre`}
                    value={p.open}
                    onChange={(e) => setPeriodo(i, { open: e.target.value })}
                  />
                  <span>às</span>
                  <input
                    type="time"
                    aria-label={`${DIAS[wd]}, período ${i + 1}: fecha`}
                    value={p.close}
                    onChange={(e) => setPeriodo(i, { close: e.target.value })}
                  />
                  <Remover
                    acao="Remover"
                    rotulo={`o horário ${i + 1} de ${DIAS[wd]}`}
                    onClick={() => set(periodos.filter((_, j) => j !== i))}
                  />
                  {i === periodos.length - 1 && adicionar}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ProblemaSemana({ semana }: { semana: Semana }) {
  const p = problemaSemana(semana);
  return p ? (
    <p className="field__error" role="alert">
      {p}
    </p>
  ) : null;
}

// ---------- blocos ----------

function Bloco({
  id,
  titulo,
  ajuda,
  dica,
  acao,
  children,
}: {
  id: string;
  titulo: string;
  ajuda?: string;
  /** Explicação no "?" ao lado do título, em vez do texto no cartão (RF96). */
  dica?: string;
  /** Ação no cabeçalho, como "+ Nova data especial" (RF96). */
  acao?: ReactNode;
  children: ReactNode;
}) {
  // Cada seção tem tela própria (RF88): o título é o da tela, e o conteúdo fica num cartão.
  return (
    <section id={`agenda-${id}`} className="agenda__secao" aria-labelledby={`agenda-${id}-titulo`}>
      <div className="agenda__cabeca">
        <div className="check-ajuda">
          <h2 id={`agenda-${id}-titulo`}>{titulo}</h2>
          {dica && <Ajuda sobre={titulo}>{dica}</Ajuda>}
        </div>
        {acao}
      </div>
      <div className="card-form agenda__block">
        {ajuda && <p className="field__help">{ajuda}</p>}
        {children}
      </div>
    </section>
  );
}

function Lista({ vazia, children }: { vazia: string; children: ReactNode[] }) {
  return children.length ? <ul className="agenda__list">{children}</ul> : <p className="agenda__empty">{vazia}</p>;
}

/**
 * Uma linha das listas da Agenda (RF96): o conteúdo e, à direita, o lápis que abre a tela do item
 * (`editarHref`) ou o ícone vermelho que remove (`onAcao`, com o nome da ação no leitor de tela).
 */
function Item({
  children,
  acao,
  onAcao,
  editarHref,
  rotulo,
}: {
  children: ReactNode;
  acao?: string;
  onAcao?: () => void;
  editarHref?: string;
  /** Nome do item para os botões no leitor de tela ("Editar 24/12/2026"). */
  rotulo: string;
}) {
  return (
    <li>
      <span className="agenda__item">{children}</span>
      {editarHref ? (
        <a className="prow__editar" href={editarHref} aria-label={`Editar ${rotulo}`} title="Editar">
          <Icone d={LAPIS} />
        </a>
      ) : (
        acao && onAcao && <Remover acao={acao} rotulo={rotulo} onClick={onAcao} />
      )}
    </li>
  );
}

// ---------- estado das seções ----------
// Cada seção guarda o próprio formulário (G21): gravar uma seção não apaga o que está digitado
// nas outras. A tela só junta os avisos de "não salvo" para perguntar antes de sair (C65).

type Msg = { ok: boolean; text: string } | null;
type Muda = (method: 'POST' | 'PUT' | 'DELETE', path: string, body: unknown, ok: string) => Promise<boolean>;
type Marcar = (secao: string, sujo: boolean) => void;

interface SecaoProps {
  agenda: AgendaPainel;
  muda: Muda;
  ocupado: boolean;
  marcar: Marcar;
}

const SAIR = 'Há mudanças na Agenda que ainda não foram salvas. Sair e perder as alterações?';

/** Avisa a tela enquanto a seção tiver algo digitado e não salvo. */
function usePendente(marcar: Marcar, secao: string, sujo: boolean) {
  useEffect(() => marcar(secao, sujo), [marcar, secao, sujo]);
  useEffect(() => () => marcar(secao, false), [marcar, secao]);
}

/**
 * Formulário de um valor já salvo (horário em vigor, regras, tele-entrega). Sem edição, mostra o
 * salvo, que acompanha as gravações das outras seções; editado, guarda o rascunho até a gravação
 * desta seção dar certo.
 */
function useRascunho<T>(salvo: T) {
  const [rascunho, setRascunho] = useState<T | null>(null);
  return {
    valor: rascunho ?? salvo,
    set: setRascunho,
    limpar: () => setRascunho(null),
    sujo: rascunho !== null && JSON.stringify(rascunho) !== JSON.stringify(salvo),
  };
}

/** Envia o formulário de inclusão; se deu certo, limpa os campos. */
async function incluir(muda: Muda, e: FormEvent, path: string, body: unknown, ok: string, limpar: () => void) {
  e.preventDefault();
  if (await muda('POST', path, body, ok)) limpar();
}

// ---------- seções ----------

/** 1. Horário em vigor (C24, C25). */
function HorarioEmVigor({ agenda, muda, ocupado, marcar }: SecaoProps) {
  const c = agenda.current;
  const semana = useRascunho(toSemana(c?.hours ?? []));
  usePendente(marcar, 'horario', semana.sujo);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await muda(
      'PUT',
      '/horario-atual',
      { hours: fromSemana(semana.valor) },
      'Horário em vigor salvo. O site já segue o novo horário.',
    );
    if (ok) semana.limpar();
  };

  return (
    <Bloco
      id="horario"
      titulo="Horário em vigor"
      ajuda={
        c
          ? `O horário comercial da loja em cada dia da semana. A retirada de encomendas segue este horário: vai até 30 minutos antes de fechar, menos os horários sem retirada. Vale ${periodo(c.validFrom, c.validUntil)}; mudar aqui vale a partir de agora.`
          : 'Nenhum horário cadastrado: o site não oferece dias de retirada.'
      }
    >
      <form onSubmit={salvar}>
        <EditorSemana value={semana.valor} onChange={semana.set} />
        <ProblemaSemana semana={semana.valor} />
        <button type="submit" className="primary" disabled={ocupado || problemaSemana(semana.valor) !== null}>
          Salvar horário em vigor
        </button>
      </form>
    </Bloco>
  );
}

/** 2. Mudanças programadas (C26–C28): a lista, com "+ Nova mudança" levando à tela própria (RF99). */
function ProximasMudancas({ agenda, muda }: SecaoProps) {
  return (
    <Bloco
      id="mudancas"
      titulo="Próximas mudanças"
      dica="Um horário novo a partir de uma data. Com data de fim, o horário normal volta sozinho depois."
      acao={
        <a className="add toolbar__new" href="#agenda/mudancas/nova">
          + Nova mudança
        </a>
      }
    >
      <Lista vazia="Nenhuma mudança programada.">
        {agenda.upcoming.map((s) => (
          <Item
            key={s.id}
            acao="Remover a mudança"
            rotulo={periodo(s.validFrom, s.validUntil)}
            onAcao={() => void muda('DELETE', `/mudancas/${s.id}`, {}, 'Mudança removida.')}
          >
            <strong>{periodo(s.validFrom, s.validUntil)}</strong>
            <br />
            <small>{resumoSemana(s.hours)}</small>
          </Item>
        ))}
      </Lista>
    </Bloco>
  );
}

/**
 * A tela de uma mudança nova (RF99; C208): datas, a semana (começa com o horário em vigor) e, no
 * fim, Programar e Cancelar. Uma mudança programada não se edita: remove e programa outra.
 */
function EditorMudanca({
  agenda,
  muda,
  ocupado,
  marcar,
  navegar,
}: SecaoProps & { navegar: (hash: string, aviso: Msg) => void }) {
  const [inicial] = useState(() => ({ validFrom: '', validUntil: '', semana: toSemana(agenda.current?.hours ?? []) }));
  const [mudanca, setMudanca] = useState(inicial);
  usePendente(marcar, 'mudancas', JSON.stringify(mudanca) !== JSON.stringify(inicial));

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await muda(
      'POST',
      '/mudancas',
      { validFrom: mudanca.validFrom, validUntil: mudanca.validUntil || null, hours: fromSemana(mudanca.semana) },
      '',
    );
    if (!ok) return;
    // Gravado: nada a perder. Desliga o aviso antes de trocar de tela (a troca é imediata).
    marcar('mudancas', false);
    avisarAoSair(null);
    navegar('#agenda/mudancas', { ok: true, text: 'Mudança programada.' });
  };

  return (
    <section className="agenda__secao" id="agenda-mudancas" aria-labelledby="mudanca-titulo">
      <h2 id="mudanca-titulo">Nova mudança</h2>
      <form onSubmit={salvar}>
        <div className="card-form agenda__block">
          <div className="agenda__inline">
            <div className="field">
              <label htmlFor="mud-inicio">Começa em</label>
              <input
                id="mud-inicio"
                type="date"
                required
                min={agenda.today}
                value={mudanca.validFrom}
                onChange={(e) => setMudanca({ ...mudanca, validFrom: e.target.value })}
              />
            </div>
            <div className="field">
              <div className="check-ajuda">
                <label htmlFor="mud-fim">Termina em (opcional)</label>
                <Ajuda sobre="Termina em (opcional)">
                  Depois desta data, o horário em vigor volta sozinho. Sem data de fim, a mudança fica valendo.
                </Ajuda>
              </div>
              <input
                id="mud-fim"
                type="date"
                min={mudanca.validFrom || agenda.today}
                value={mudanca.validUntil}
                onChange={(e) => setMudanca({ ...mudanca, validUntil: e.target.value })}
              />
            </div>
          </div>
          <EditorSemana value={mudanca.semana} onChange={(semana) => setMudanca({ ...mudanca, semana })} />
          <ProblemaSemana semana={mudanca.semana} />
        </div>

        <div className="editor__acoes-fim">
          <button
            type="submit"
            className="add editor__salvar"
            disabled={ocupado || problemaSemana(mudanca.semana) !== null}
          >
            Programar
          </button>
          <button type="button" className="linha-acao" onClick={() => (window.location.hash = '#agenda/mudancas')}>
            Cancelar
          </button>
        </div>
      </form>
    </section>
  );
}

/** 3. Datas sem retirada (C30, C31). */
function DatasBloqueadas({ agenda, muda, ocupado, marcar }: SecaoProps) {
  const [bloqueio, setBloqueio] = useState({ date: '', reason: '' });
  usePendente(marcar, 'bloqueadas', bloqueio.date !== '' || bloqueio.reason !== '');

  return (
    <Bloco id="bloqueadas" titulo="Datas sem retirada" ajuda="Feriados e folgas: o dia some do calendário do cliente.">
      <Lista vazia="Nenhuma data bloqueada.">
        {agenda.blockedDates.map((b) => (
          <Item
            key={b.date}
            acao="Desbloquear"
            rotulo={br(b.date)}
            onAcao={() => void muda('DELETE', `/datas-bloqueadas/${b.date}`, {}, 'Data desbloqueada.')}
          >
            <strong>{br(b.date)}</strong>
            {b.reason && ` · ${b.reason}`}
          </Item>
        ))}
      </Lista>
      <form
        className="agenda__inline agenda__form"
        onSubmit={(e) =>
          incluir(muda, e, '/datas-bloqueadas', { date: bloqueio.date, reason: bloqueio.reason || null }, 'Data bloqueada.', () =>
            setBloqueio({ date: '', reason: '' }),
          )
        }
      >
        <div className="field">
          <label htmlFor="bl-data">Data</label>
          <input
            id="bl-data"
            type="date"
            required
            min={agenda.today}
            value={bloqueio.date}
            onChange={(e) => setBloqueio({ ...bloqueio, date: e.target.value })}
          />
        </div>
        <div className="field agenda__grow">
          <label htmlFor="bl-motivo">Motivo (opcional)</label>
          <input
            id="bl-motivo"
            maxLength={100}
            placeholder="Ex: feriado"
            value={bloqueio.reason}
            onChange={(e) => setBloqueio({ ...bloqueio, reason: e.target.value })}
          />
        </div>
        <button type="submit" className="add agenda__btn" disabled={ocupado}>
          Bloquear
        </button>
      </form>
    </Bloco>
  );
}

/** "Horário a combinar." ou "O cliente escolhe o horário, das 8h às 12h." */
function horarioDaData(s: AgendaPainel['specialDates'][number]): string {
  if (!s.chooseTime) return 'horário a combinar';
  return s.window ? `o cliente escolhe o horário, das ${hora(s.window.start)} às ${hora(s.window.end)}` : 'o cliente escolhe o horário';
}

/**
 * Datas especiais (C31; RF55, RF61, RF96): uma linha por data, com o resumo, o selo de aviso e o
 * lápis que abre a tela da data. O cadastro e a edição ficam nessa tela (EditorDataEspecial).
 */
function DatasEspeciais({ agenda }: SecaoProps) {
  const bloqueadas = new Set(agenda.blockedDates.map((b) => b.date));
  return (
    <Bloco
      id="especiais"
      titulo="Datas especiais"
      dica="O cliente escolhe só o dia; a padaria combina o horário pelo WhatsApp (ex: vésperas de Natal e Ano Novo). Nessa data vale o prazo de encomenda, não a antecedência de cada produto."
      acao={
        <a className="add toolbar__new" href="#agenda/especiais/nova">
          + Nova data especial
        </a>
      }
    >
      <Lista vazia="Nenhuma data especial.">
        {agenda.specialDates.map((s) => (
          <Item key={s.date} rotulo={br(s.date)} editarHref={`#agenda/especiais/${s.date}`}>
            <span>
              <strong>{br(s.date)}</strong> · {s.name}
            </span>
            <small className="agenda__resumo">
              {bloqueadas.has(s.date) ? 'Bloqueada em Datas sem retirada: fora do site até desbloquear. ' : ''}
              {s.closing} · {horarioDaData(s)}
            </small>
            {s.warnings.length > 0 && (
              <span className="check-ajuda agenda__selo">
                <span className="tag tag--warn">{s.deadline ? 'atenção' : 'sem prazo'}</span>
                <Ajuda sobre={`Aviso de ${br(s.date)}`}>{s.warnings.join(' ')}</Ajuda>
              </span>
            )}
          </Item>
        ))}
      </Lista>
    </Bloco>
  );
}

/**
 * A tela de uma data especial (RF63, RF96; C123, C125, C127): data, nome, prazo, horário e, no fim,
 * Salvar ou Cadastrar, Cancelar e Remover data especial. `data` null = nova.
 */
function EditorDataEspecial({
  agenda,
  muda,
  ocupado,
  marcar,
  data,
  navegar,
}: SecaoProps & { data: string | null; navegar: (hash: string, aviso: Msg) => void }) {
  const salva = data ? agenda.specialDates.find((s) => s.date === data) : undefined;
  const inicial = {
    date: salva?.date ?? '',
    name: salva?.name ?? '',
    deadline: salva?.deadline ?? '',
    chooseTime: salva?.chooseTime ?? false,
    start: salva?.window?.start ?? '',
    end: salva?.window?.end ?? '',
  };
  const [especial, setEspecial] = useState(inicial);
  usePendente(marcar, 'especiais', JSON.stringify(especial) !== JSON.stringify(inicial));

  if (data && !salva) return <p className="status">Data especial não encontrada.</p>;

  // O prazo fica sempre antes da própria data (C125); o servidor confere o mesmo.
  const prazoInvalido = especial.deadline !== '' && especial.date !== '' && especial.deadline >= especial.date;
  // Intervalo próprio (RF57): opcional, mas com os dois horários e o fim depois do início.
  const usaIntervalo = especial.chooseTime && (especial.start !== '' || especial.end !== '');
  const intervaloProblema = !usaIntervalo
    ? null
    : especial.start === '' || especial.end === ''
      ? 'Preencha o início e o fim do intervalo, ou deixe os dois em branco'
      : specialWindowProblem({ start: especial.start, end: especial.end });

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await muda(
      'POST',
      '/datas-especiais',
      {
        date: especial.date,
        name: especial.name,
        deadline: especial.deadline || null,
        chooseTime: especial.chooseTime,
        window: usaIntervalo ? { start: especial.start, end: especial.end } : null,
      },
      '',
    );
    if (!ok) return;
    // Gravado: nada a perder. Desliga o aviso antes de trocar de tela (a troca é imediata).
    marcar('especiais', false);
    avisarAoSair(null);
    navegar('#agenda/especiais', { ok: true, text: salva ? 'Data especial atualizada.' : 'Data especial cadastrada.' });
  };

  const remover = async () => {
    if (!salva || !window.confirm(`Remover a data especial ${br(salva.date)}? Isso não pode ser desfeito.`)) return;
    if (await muda('DELETE', `/datas-especiais/${salva.date}`, {}, '')) {
      marcar('especiais', false);
      avisarAoSair(null);
      navegar('#agenda/especiais', { ok: true, text: 'Data especial removida.' });
    }
  };

  return (
    <section className="agenda__secao" id="agenda-especiais" aria-labelledby="data-especial-titulo">
      <h2 id="data-especial-titulo">{salva ? `${br(salva.date)} · ${salva.name}` : 'Nova data especial'}</h2>
      <form onSubmit={salvar}>
        <div className="card-form agenda__block">
          <div className="agenda__inline">
            <div className="field">
              <label htmlFor="es-data">Data</label>
              <input
                id="es-data"
                type="date"
                required
                min={agenda.today}
                disabled={salva !== undefined}
                value={especial.date}
                onChange={(e) => setEspecial({ ...especial, date: e.target.value })}
              />
            </div>
            <div className="field agenda__grow">
              <label htmlFor="es-nome">Nome</label>
              <input
                id="es-nome"
                required
                maxLength={60}
                placeholder="Ex: Véspera de Natal"
                value={especial.name}
                onChange={(e) => setEspecial({ ...especial, name: e.target.value })}
              />
            </div>
            <div className="field">
              <div className="check-ajuda">
                <label htmlFor="es-prazo">Encomendas até (opcional)</label>
                <Ajuda sobre="Encomendas até (opcional)">
                  O prazo vai até o fechamento da loja nesse dia. Sem prazo, as encomendas vão até a véspera.
                </Ajuda>
              </div>
              <input
                id="es-prazo"
                type="date"
                max={especial.date ? addDays(especial.date, -1) : undefined}
                value={especial.deadline}
                onChange={(e) => setEspecial({ ...especial, deadline: e.target.value })}
              />
            </div>
          </div>
          {salva && <p className="field__help">Para mudar o dia, remova esta data e cadastre outra.</p>}
          {prazoInvalido && (
            <p className="field__error" role="alert">
              O prazo precisa ser antes da própria data
            </p>
          )}

          <div className="check-ajuda agenda__rotulo">
            <span>Horário de retirada</span>
            <Ajuda sobre="Horário de retirada">
              A combinar: o cliente escolhe só o dia e a padaria combina o horário pelo WhatsApp. O cliente escolhe: com
              intervalo, valem só os horários dele, sem as restrições gerais de retirada; sem intervalo, vale o
              funcionamento normal do dia, com as restrições.
            </Ajuda>
          </div>
          <div className="segmentado" role="group" aria-label="Horário na data especial">
            <button
              type="button"
              aria-pressed={!especial.chooseTime}
              onClick={() => setEspecial({ ...especial, chooseTime: false })}
            >
              A combinar
            </button>
            <button
              type="button"
              aria-pressed={especial.chooseTime}
              onClick={() => setEspecial({ ...especial, chooseTime: true })}
            >
              Cliente escolhe
            </button>
          </div>
          {especial.chooseTime && (
            <div className="agenda__inline">
              <div className="field">
                <label htmlFor="es-de">Das (opcional)</label>
                <input
                  id="es-de"
                  type="time"
                  value={especial.start}
                  onChange={(e) => setEspecial({ ...especial, start: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="es-ate">Às (opcional)</label>
                <input
                  id="es-ate"
                  type="time"
                  value={especial.end}
                  onChange={(e) => setEspecial({ ...especial, end: e.target.value })}
                />
              </div>
            </div>
          )}
          {intervaloProblema && (
            <p className="field__error" role="alert">
              {intervaloProblema}
            </p>
          )}
        </div>

        <div className="editor__acoes-fim">
          <button
            type="submit"
            className="add editor__salvar"
            disabled={ocupado || prazoInvalido || intervaloProblema !== null}
          >
            {salva ? 'Salvar' : 'Cadastrar'}
          </button>
          <button type="button" className="linha-acao" onClick={() => (window.location.hash = '#agenda/especiais')}>
            Cancelar
          </button>
          {salva && (
            <button type="button" className="linha-acao linha-acao--perigo" onClick={() => void remover()}>
              Remover data especial
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

/** Botão de remover uma linha (RF84): círculo vermelho com traço, como nas listas do iPhone. */
/**
 * Horários sem retirada (RF84; C32, C34, C191): num bloco só, as restrições de toda semana e os
 * horários fechados por lotação num dia. Só a tela junta os dois; banco, API e regras continuam
 * separados, e o cliente segue lendo "lotados" quando o bloqueio é de uma data.
 */
function HorariosSemRetirada({ agenda, muda, ocupado, marcar }: SecaoProps) {
  const [quando, setQuando] = useState<'semana' | 'dia'>('semana');
  const [restricao, setRestricao] = useState({ weekday: 'todos', tipo: 'apartir', start: '12:00', end: '14:00', label: '' });
  const [fechado, setFechado] = useState({ date: '', start: '09:00', end: '11:00' });
  usePendente(marcar, 'sem-retirada', restricao.label !== '' || fechado.date !== '');

  const criarRegra = (e: FormEvent) =>
    incluir(
      muda,
      e,
      '/restricoes',
      {
        weekday: restricao.weekday === 'todos' ? null : Number(restricao.weekday),
        start: restricao.tipo === 'apartir' ? '00:00' : restricao.start,
        end: restricao.tipo === 'apartir' ? restricao.start : restricao.end,
        label: restricao.label || null,
      },
      'Regra criada.',
      () => setRestricao({ ...restricao, label: '' }),
    );
  const fecharHorario = (e: FormEvent) =>
    incluir(muda, e, '/horarios-fechados', fechado, 'Horário fechado.', () => setFechado({ ...fechado, date: '' }));

  const vazio = agenda.restrictions.length === 0 && agenda.closedPeriods.length === 0;
  return (
    <Bloco
      id="sem-retirada"
      titulo="Horários sem retirada"
      ajuda="Horários em que a loja está aberta, mas não entrega encomendas: toda semana ou só num dia, quando a produção lota."
    >
      {vazio && <p className="agenda__empty">Nenhum horário sem retirada.</p>}
      {agenda.restrictions.length > 0 && (
        <>
          <p className="agenda__grupo" id="sem-retirada-semana">
            Toda semana
          </p>
          <ul className="agenda__list" aria-labelledby="sem-retirada-semana">
            {agenda.restrictions.map((r) => (
              <li key={r.id}>
                <span>{descreveRestricao(r)}</span>
                <Remover
                  acao="Remover"
                  rotulo={descreveRestricao(r)}
                  onClick={() => void muda('DELETE', `/restricoes/${r.id}`, {}, 'Regra removida.')}
                />
              </li>
            ))}
          </ul>
        </>
      )}
      {agenda.closedPeriods.length > 0 && (
        <>
          <p className="agenda__grupo" id="sem-retirada-dia">
            Num dia
          </p>
          <ul className="agenda__list" aria-labelledby="sem-retirada-dia">
            {agenda.closedPeriods.map((p) => (
              <li key={p.id}>
                <span>
                  <strong>{br(p.date)}</strong> · das {hora(p.start)} às {hora(p.end)} <small>· lotado</small>
                </span>
                <Remover
                  acao="Reabrir"
                  rotulo={`${br(p.date)} das ${hora(p.start)} às ${hora(p.end)}`}
                  onClick={() => void muda('DELETE', `/horarios-fechados/${p.id}`, {}, 'Horário reaberto.')}
                />
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="agenda__form">
        <div className="segmentado" role="group" aria-label="Quando vale">
          <button type="button" aria-pressed={quando === 'semana'} onClick={() => setQuando('semana')}>
            Toda semana
          </button>
          <button type="button" aria-pressed={quando === 'dia'} onClick={() => setQuando('dia')}>
            Num dia
          </button>
        </div>
        {quando === 'semana' ? (
          <form className="agenda__inline" onSubmit={criarRegra}>
            <div className="field">
              <label htmlFor="re-dia">Dia</label>
              <select id="re-dia" value={restricao.weekday} onChange={(e) => setRestricao({ ...restricao, weekday: e.target.value })}>
                <option value="todos">Todos os dias</option>
                {ORDEM.map((wd) => (
                  <option key={wd} value={wd}>
                    {DIAS[wd]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="re-tipo">Regra</label>
              <select id="re-tipo" value={restricao.tipo} onChange={(e) => setRestricao({ ...restricao, tipo: e.target.value })}>
                <option value="apartir">Retirada só a partir de</option>
                <option value="intervalo">Sem retirada das</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="re-ini">{restricao.tipo === 'apartir' ? 'Horário' : 'Das'}</label>
              <input
                id="re-ini"
                type="time"
                required
                value={restricao.start}
                onChange={(e) => setRestricao({ ...restricao, start: e.target.value })}
              />
            </div>
            {restricao.tipo === 'intervalo' && (
              <div className="field">
                <label htmlFor="re-fim">Às</label>
                <input
                  id="re-fim"
                  type="time"
                  required
                  value={restricao.end}
                  onChange={(e) => setRestricao({ ...restricao, end: e.target.value })}
                />
              </div>
            )}
            <div className="field agenda__grow">
              <label htmlFor="re-nome">Descrição (opcional)</label>
              <input
                id="re-nome"
                maxLength={60}
                placeholder="Ex: almoço da produção"
                value={restricao.label}
                onChange={(e) => setRestricao({ ...restricao, label: e.target.value })}
              />
            </div>
            <button type="submit" className="add agenda__btn" disabled={ocupado}>
              Criar
            </button>
          </form>
        ) : (
          <form className="agenda__inline" onSubmit={fecharHorario}>
            <div className="field">
              <label htmlFor="fe-data">Data</label>
              <input
                id="fe-data"
                type="date"
                required
                min={agenda.today}
                value={fechado.date}
                onChange={(e) => setFechado({ ...fechado, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="fe-de">Das</label>
              <input
                id="fe-de"
                type="time"
                required
                value={fechado.start}
                onChange={(e) => setFechado({ ...fechado, start: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="fe-ate">Às</label>
              <input
                id="fe-ate"
                type="time"
                required
                value={fechado.end}
                onChange={(e) => setFechado({ ...fechado, end: e.target.value })}
              />
            </div>
            <button type="submit" className="add agenda__btn" disabled={ocupado}>
              Fechar horário
            </button>
          </form>
        )}
      </div>
    </Bloco>
  );
}

/** Antecedência mínima e prazo de agendamento (C35). */
function Regras({ agenda, muda, ocupado, marcar }: SecaoProps) {
  const regras = useRascunho({
    minLeadHours: String(agenda.config.minLeadHours),
    windowMonths: String(agenda.config.windowMonths),
  });
  usePendente(marcar, 'regras', regras.sujo);
  const r = regras.valor;

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await muda(
      'PUT',
      '/regras',
      { minLeadHours: Number(r.minLeadHours), windowMonths: Number(r.windowMonths) },
      'Regras salvas.',
    );
    if (ok) regras.limpar();
  };

  return (
    <Bloco
      id="regras"
      titulo="Antecedência e prazo"
      ajuda="A antecedência própria de um produto vale no lugar desta, para mais (ex: bolos de 48h) ou para menos (ex: salgados de 2h)."
    >
      <form className="agenda__inline" onSubmit={salvar}>
        <div className="field">
          <label htmlFor="rg-ant">Antecedência mínima (horas)</label>
          <input
            id="rg-ant"
            type="number"
            min={0}
            max={168}
            required
            value={r.minLeadHours}
            onChange={(e) => regras.set({ ...r, minLeadHours: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="rg-prazo">Agendar até (meses à frente)</label>
          <input
            id="rg-prazo"
            type="number"
            min={1}
            max={12}
            required
            value={r.windowMonths}
            onChange={(e) => regras.set({ ...r, windowMonths: e.target.value })}
          />
        </div>
        <button type="submit" className="add agenda__btn" disabled={ocupado}>
          Salvar
        </button>
      </form>
    </Bloco>
  );
}

/** Tele-entrega (RF44, RN43, RN44; C77–C79, C83). */
function TeleEntrega({ agenda, muda, ocupado, marcar }: SecaoProps) {
  const entrega = useRascunho(agenda.delivery);
  const [novaData, setNovaData] = useState('');
  usePendente(marcar, 'entrega', entrega.sujo || novaData !== '');
  const d = entrega.valor;

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await muda(
      'PUT',
      '/entrega',
      d,
      d.enabled
        ? d.allDays
          ? 'Tele-entrega ligada para todos os dias.'
          : `Tele-entrega ligada para ${formatDates(d.dates)}.`
        : 'Tele-entrega desligada: o site só oferece retirada.',
    );
    if (ok) entrega.limpar();
  };

  return (
    <Bloco
      id="entrega"
      titulo="Tele-entrega"
      ajuda="Desligada, o site só oferece retirada no balcão. Ligada, o cliente escolhe entre retirar e receber em casa, nos mesmos dias e horários da agenda. A taxa é combinada pelo WhatsApp."
    >
      <form onSubmit={salvar}>
        <label className="check entrega__toggle">
          <input type="checkbox" role="switch" className="interruptor" checked={d.enabled} onChange={(e) => entrega.set({ ...d, enabled: e.target.checked })} />
          Oferecer tele-entrega no site
        </label>
        {d.enabled && (
          <div className="radios entrega__modo" role="radiogroup" aria-label="Em quais dias vale a entrega">
            <label className={d.allDays ? 'radio radio--on' : 'radio'}>
              <input type="radio" name="entrega-modo" checked={d.allDays} onChange={() => entrega.set({ ...d, allDays: true })} />
              Todos os dias com retirada
            </label>
            <label className={!d.allDays ? 'radio radio--on' : 'radio'}>
              <input type="radio" name="entrega-modo" checked={!d.allDays} onChange={() => entrega.set({ ...d, allDays: false })} />
              Só nas datas marcadas
            </label>
          </div>
        )}
        {d.enabled && !d.allDays && (
          <div className="entrega__datas">
            <div className="agenda__inline">
              <div className="field">
                <label htmlFor="ent-data">Data com entrega</label>
                <input
                  id="ent-data"
                  type="date"
                  min={agenda.today}
                  value={novaData}
                  onChange={(e) => setNovaData(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="switch__btn agenda__btn"
                disabled={!novaData || d.dates.includes(novaData)}
                onClick={() => {
                  entrega.set({ ...d, dates: [...d.dates, novaData].sort() });
                  setNovaData('');
                }}
              >
                Incluir data
              </button>
            </div>
            {d.dates.length > 0 && (
              <ul className="especial__datas">
                {d.dates.map((x) => (
                  <li key={x}>
                    {br(x)}
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Tirar a data ${br(x)}`}
                      onClick={() => entrega.set({ ...d, dates: d.dates.filter((y) => y !== x) })}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {deliveryProblem(d) && (
          <p className="field__error" role="alert">
            {deliveryProblem(d)}
          </p>
        )}
        <button type="submit" className="primary" disabled={ocupado || deliveryProblem(d) !== null}>
          Salvar tele-entrega
        </button>
      </form>
      <p className="field__help">
        {agenda.delivery.enabled
          ? agenda.delivery.allDays
            ? 'Agora: ligada para todos os dias com retirada.'
            : `Agora: ligada só para ${formatDates(agenda.delivery.dates) || 'nenhuma data futura'}.`
          : 'Agora: desligada.'}
      </p>
    </Bloco>
  );
}

// ---------- tela ----------

// ---------- lista da Agenda (RF88) ----------

/** "24/12, 31/12", ou a quantidade quando são muitas. */
function resumoDatas(datas: string[]): string {
  if (!datas.length) return 'Nenhuma';
  if (datas.length > 3) return `${datas.length} datas`;
  return datas.map((d) => br(d).slice(0, 5)).join(', ');
}

const SECOES = {
  horario: {
    nome: 'Horário em vigor',
    icone: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    Tela: HorarioEmVigor,
    resumo: (a: AgendaPainel) => (a.current ? weekSummary(a.current.hours) || 'Fechado todos os dias' : 'Não cadastrado'),
  },
  mudancas: {
    nome: 'Próximas mudanças',
    icone: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M12 13v4M10 15h4',
    Tela: ProximasMudancas,
    resumo: (a: AgendaPainel) =>
      a.upcoming.length
        ? `a partir de ${br(a.upcoming[0]!.validFrom)}${a.upcoming.length > 1 ? ` e mais ${a.upcoming.length - 1}` : ''}`
        : 'Nenhuma',
  },
  bloqueadas: {
    nome: 'Datas sem retirada',
    icone: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M10 13l4 4M14 13l-4 4',
    Tela: DatasBloqueadas,
    resumo: (a: AgendaPainel) => resumoDatas(a.blockedDates.map((d) => d.date)),
  },
  especiais: {
    nome: 'Datas especiais',
    icone: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
    Tela: DatasEspeciais,
    resumo: (a: AgendaPainel) => resumoDatas(a.specialDates.map((d) => d.date)),
  },
  'sem-retirada': {
    nome: 'Horários sem retirada',
    icone: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM6 6l12 12',
    Tela: HorariosSemRetirada,
    resumo: (a: AgendaPainel) => {
      const n = a.restrictions.length + a.closedPeriods.length;
      return n ? `${n} ${n === 1 ? 'horário' : 'horários'}` : 'Nenhum';
    },
  },
  regras: {
    nome: 'Antecedência e prazo',
    icone: 'M7 3h10M7 21h10M8 3v4l4 5 4-5V3M8 21v-4l4-5 4 5v4',
    Tela: Regras,
    resumo: (a: AgendaPainel) =>
      `${a.config.minLeadHours}h · ${a.config.windowMonths} ${a.config.windowMonths === 1 ? 'mês' : 'meses'}`,
  },
  entrega: {
    nome: 'Tele-entrega',
    icone: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    Tela: TeleEntrega,
    resumo: (a: AgendaPainel) =>
      !a.delivery.enabled
        ? 'Desligada'
        : a.delivery.allDays
          ? 'Todos os dias'
          : `${a.delivery.dates.length} ${a.delivery.dates.length === 1 ? 'data' : 'datas'}`,
  },
};
type SecaoAgenda = keyof typeof SECOES;

function secaoDoEndereco(): SecaoAgenda | null {
  const s = window.location.hash.match(/^#agenda\/([\w-]+)(\/[\w-]+)?$/)?.[1];
  return s !== undefined && s in SECOES ? (s as SecaoAgenda) : null;
}

/** '#agenda/mudancas/nova' = programar uma mudança na tela própria (RF99). */
const mudancaNovaNoEndereco = () => window.location.hash === '#agenda/mudancas/nova';

/** '#agenda/especiais/2026-12-24' = editar essa data; 'nova' = cadastrar; null = a lista (RF96). */
function dataEspecialDoEndereco(): string | null {
  return window.location.hash.match(/^#agenda\/especiais\/(nova|\d{4}-\d{2}-\d{2})$/)?.[1] ?? null;
}

export function Agenda({ onAuthError }: { onAuthError: (e: unknown) => boolean }) {
  const [agenda, setAgenda] = useState<AgendaPainel | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [pendentes, setPendentes] = useState<Record<string, boolean>>({});
  const [secao, setSecao] = useState(secaoDoEndereco);
  const [dataEspecial, setDataEspecial] = useState(dataEspecialDoEndereco);
  const [mudancaNova, setMudancaNova] = useState(mudancaNovaNoEndereco);
  // Aviso para a tela de destino (ex.: "Data especial cadastrada." na lista): trocar de tela limpa o
  // aviso anterior, e este entra depois da troca.
  const avisoDaTroca = useRef<Msg>(null);
  const navegar = useCallback((hash: string, aviso: Msg) => {
    avisoDaTroca.current = aviso;
    window.location.hash = hash;
  }, []);

  const marcar = useCallback<Marcar>(
    (parte, sujo) => setPendentes((p) => (Boolean(p[parte]) === sujo ? p : { ...p, [parte]: sujo })),
    [],
  );

  // C65: com algo digitado e não salvo em qualquer seção, pergunta antes de sair da tela.
  const algoPendente = Object.values(pendentes).some(Boolean);
  useEffect(() => {
    avisarAoSair(algoPendente ? SAIR : null);
    return () => avisarAoSair(null);
  }, [algoPendente]);

  useEffect(() => {
    api
      .agenda()
      .then(setAgenda)
      .catch((e: unknown) => onAuthError(e) || setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }));
  }, [onAuthError]);

  // A barra lateral, a busca e as linhas da lista levam à tela da seção (RF88).
  useEffect(() => {
    const ir = () => {
      setSecao(secaoDoEndereco());
      setDataEspecial(dataEspecialDoEndereco());
      setMudancaNova(mudancaNovaNoEndereco());
      setMsg(avisoDaTroca.current);
      avisoDaTroca.current = null;
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', ir);
    return () => window.removeEventListener('hashchange', ir);
  }, []);

  /** Envia uma mudança; em sucesso atualiza a tela e mostra `ok`. Devolve se deu certo. */
  const muda = useCallback<Muda>(
    async (method, path, body, ok) => {
      setOcupado(true);
      setMsg(null);
      try {
        setAgenda(await api.agendaMuda(method, path, body));
        setMsg({ ok: true, text: ok });
        return true;
      } catch (e) {
        if (!onAuthError(e)) setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
        return false;
      } finally {
        setOcupado(false);
      }
    },
    [onAuthError],
  );

  if (!agenda) return <p className="status">{msg?.text ?? 'Carregando…'}</p>;

  const props = { agenda, muda, ocupado, marcar };
  const aviso = msg?.text && (
    <p className={msg.ok ? 'form-ok agenda__msg' : 'field__error agenda__msg'} role={msg.ok ? 'status' : 'alert'}>
      {msg.text}
    </p>
  );

  if (secao === 'especiais' && dataEspecial) {
    return (
      <div className="painel__page agenda">
        <Voltar href="#agenda/especiais" para="Datas especiais" />
        {aviso}
        <EditorDataEspecial
          key={dataEspecial}
          {...props}
          data={dataEspecial === 'nova' ? null : dataEspecial}
          navegar={navegar}
        />
      </div>
    );
  }

  if (secao === 'mudancas' && mudancaNova) {
    return (
      <div className="painel__page agenda">
        <Voltar href="#agenda/mudancas" para="Próximas mudanças" />
        {aviso}
        <EditorMudanca {...props} navegar={navegar} />
      </div>
    );
  }

  if (secao) {
    const Secao = SECOES[secao].Tela;
    return (
      <div className="painel__page agenda">
        <Voltar href="#agenda" para="Agenda" />
        {aviso}
        <Secao {...props} />
      </div>
    );
  }

  const linha = (id: SecaoAgenda) => (
    <Linha key={id} href={`#agenda/${id}`} icone={SECOES[id].icone} nome={SECOES[id].nome} valor={SECOES[id].resumo(agenda)} />
  );
  return (
    <section className="painel__page agenda" aria-labelledby="agenda-title">
      <h2 id="agenda-title">Agenda de retirada</h2>
      {aviso}
      <Grupo id="funcionamento" titulo="Funcionamento">
        {(['horario', 'mudancas'] as const).map(linha)}
      </Grupo>
      <Grupo id="datas" titulo="Datas">
        {(['bloqueadas', 'especiais'] as const).map(linha)}
      </Grupo>
      <Grupo id="retirada" titulo="Retirada">
        {(['sem-retirada', 'regras', 'entrega'] as const).map(linha)}
      </Grupo>
    </section>
  );
}
