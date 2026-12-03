import {
  overdueText,
  shortDate,
  REMINDERS,
  type AvisoDTO,
  type AvisosDTO,
  type ReminderKind,
  type ReminderWithStatus,
} from '@vanellis/shared';
import { useEffect, useState } from 'react';
import { api, type Status } from './api';
import { Ajuda, Grupo, Linha } from './ListaAgrupada';

interface Props {
  onAuthError: (e: unknown) => boolean;
}
interface InicioProps extends Props {
  avisos: AvisosDTO | null;
  /** Depois de pausar ou ocultar, os avisos e o sino mudam. */
  onMudou: () => Promise<void>;
}

// Tela 2 do painel: Início (RF24, RF39, cenários C9–C14), resumo dos avisos (RF66, C143) e
// lembretes de revisão vencidos (RF36, RN34–RN36, cenários C89–C91).
export function Inicio({ avisos, onMudou, onAuthError }: InicioProps) {
  const [status, setStatus] = useState<Status | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState<keyof Status | null>(null);

  useEffect(() => {
    api
      .status()
      .then(setStatus)
      .catch((e: unknown) => onAuthError(e) || setErro(e instanceof Error ? e.message : String(e)));
  }, [onAuthError]);

  const toggle = async (key: keyof Status) => {
    if (!status) return;
    setErro(null);
    setSalvando(key);
    // O interruptor muda na hora; se o servidor recusar, volta como estava.
    const antes = status;
    setStatus({ ...status, [key]: !status[key] });
    try {
      setStatus(await api.setStatus({ [key]: !antes[key] }));
      await onMudou();
    } catch (e) {
      setStatus(antes);
      if (!onAuthError(e)) setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setSalvando(null);
    }
  };

  if (!status) return <p className="status">{erro ?? 'Carregando…'}</p>;

  return (
    <section className="painel__page inicio" aria-labelledby="inicio-title">
      <h2 id="inicio-title">Início</h2>
      {erro && (
        <p className="field__error" role="alert">
          {erro}
        </p>
      )}

      {/* Pausar pedidos (RF24) e ocultar preços (RF39) primeiro: é o que se usa no dia a dia (RF95). */}
      <Grupo id="loja" titulo="Loja">
        <Chave
          nome="Pausar pedidos"
          ajuda="Pausado, o cliente vê o cardápio mas não consegue enviar pedidos. Use em feriados ou quando a produção lotar."
          efeito="Pedidos pausados no site"
          ligado={status.ordersPaused}
          ocupado={salvando !== null}
          onChange={() => toggle('ordersPaused')}
        />
        <Chave
          nome="Ocultar preços"
          ajuda="Ocultos, o site não mostra nenhum valor, nem na mensagem do pedido. Use enquanto os preços estiverem desatualizados."
          efeito="Preços ocultos no site"
          ligado={status.pricesHidden}
          ocupado={salvando !== null}
          onChange={() => toggle('pricesHidden')}
        />
      </Grupo>

      <Pendencias avisos={avisos} onAuthError={onAuthError} />
    </section>
  );
}

/** Uma linha com interruptor (RF95): a explicação no "?" e, ligado, o efeito no site escrito. */
function Chave({
  nome,
  ajuda,
  efeito,
  ligado,
  ocupado,
  onChange,
}: {
  nome: string;
  ajuda: string;
  efeito: string;
  ligado: boolean;
  ocupado: boolean;
  onChange: () => void;
}) {
  return (
    <li>
      <div className="linha linha--chave">
        <span className="linha__nome">
          <span className="check-ajuda">
            {nome}
            <Ajuda sobre={nome}>{ajuda}</Ajuda>
          </span>
          {ligado && <span className="linha__efeito">{efeito}</span>}
        </span>
        <input
          type="checkbox"
          role="switch"
          className="interruptor"
          aria-label={nome}
          checked={ligado}
          disabled={ocupado}
          onChange={onChange}
        />
      </div>
    </li>
  );
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "1 problema de sistema · 2 pedem ação · 1 informação" (RF95). */
function resumoDosAvisos(avisos: AvisosDTO): string {
  const conta = (g: AvisoDTO['gravidade']) => avisos.agora.filter((a) => a.gravidade === g).length;
  const partes = [
    conta('vermelho') && plural(conta('vermelho'), 'problema de sistema', 'problemas de sistema'),
    conta('amarelo') && plural(conta('amarelo'), 'pede ação', 'pedem ação'),
    conta('azul') && plural(conta('azul'), 'informação', 'informações'),
  ].filter(Boolean);
  return partes.length ? partes.join(' · ') : 'Nenhum';
}

/**
 * Pendências (RF95): a linha Avisos, que leva à tela Avisos; a linha Revisões, que leva à
 * frequência; e cada revisão vencida com o atalho e o "revisado" (RF36, C89–C91).
 */
function Pendencias({ avisos, onAuthError }: { avisos: AvisosDTO | null; onAuthError: (e: unknown) => boolean }) {
  const [lista, setLista] = useState<ReminderWithStatus[] | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState<ReminderKind | null>(null);

  useEffect(() => {
    api
      .lembretes()
      .then(setLista)
      .catch((e: unknown) => onAuthError(e) || setErro(e instanceof Error ? e.message : String(e)));
  }, [onAuthError]);

  const info = (kind: ReminderKind) => REMINDERS.find((r) => r.kind === kind)!;
  const vencidos = (lista ?? []).filter((l) => l.status.due);
  const proximo = [...(lista ?? [])].sort((a, b) => a.status.dueDate.localeCompare(b.status.dueDate))[0];
  const resumoRevisoes = vencidos.length
    ? plural(vencidos.length, 'vencida', 'vencidas')
    : proximo
      ? `Tudo em dia · próxima em ${shortDate(proximo.status.dueDate)}`
      : 'Tudo em dia';

  const revisar = async (l: ReminderWithStatus) => {
    setSalvando(l.kind);
    setErro(null);
    setOk(null);
    try {
      setLista(await api.revisado(l.kind));
      setOk(`${info(l.kind).label}: revisão registrada. Próxima daqui a ${l.everyDays} dias.`);
    } catch (e) {
      if (!onAuthError(e)) setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setSalvando(null);
    }
  };

  return (
    <>
      <Grupo id="pendencias" titulo="Pendências">
        <Linha href="#avisos" icone={ICONES.avisos} nome="Avisos" valor={avisos ? resumoDosAvisos(avisos) : undefined} />
        <Linha href="#configuracoes/lembretes" icone={ICONES.revisoes} nome="Revisões" valor={lista ? resumoRevisoes : undefined} />
        {vencidos.map((l) => {
          const r = info(l.kind);
          return (
            <li key={l.kind}>
              <div className="linha linha--vencida">
                <a className="linha__nome" href={r.href} title={`Abrir ${r.screen}`}>
                  <strong>{r.label}</strong>
                  <span className="linha__efeito">revisão {overdueText(l.status)}</span>
                </a>
                <button
                  type="button"
                  className="revisado"
                  aria-label={`Marcar ${r.label} como revisado`}
                  disabled={salvando !== null}
                  onClick={() => revisar(l)}
                >
                  Revisado
                </button>
              </div>
            </li>
          );
        })}
      </Grupo>
      {ok && (
        <p className="form-ok" role="status">
          {ok}
        </p>
      )}
      {erro && (
        <p className="field__error" role="alert">
          {erro}
        </p>
      )}
    </>
  );
}

const ICONES = {
  avisos: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0',
  revisoes: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
};
