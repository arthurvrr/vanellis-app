import { dataHora, type AvisoDTO, type AvisosDTO, type EventoDTO, type ReminderKind } from '@vanellis/shared';
import { useState } from 'react';
import { api } from './api';
import { Ajuda, Icone } from './ListaAgrupada';

interface Props {
  dados: AvisosDTO | null;
  /** Recebe a resposta nova depois de uma ação (Ciente, revisão marcada). */
  onAtualizar: (dados: AvisosDTO) => void;
  onRecarregar: () => Promise<void>;
  onAuthError: (e: unknown) => boolean;
}

const COR: Record<AvisoDTO['gravidade'], string> = {
  vermelho: 'Problema de sistema',
  amarelo: 'Pede ação',
  azul: 'Informação',
};

// Tela Avisos (RF66–RF68, RN71–RN74; C139, C142, C144): o que vale agora, por gravidade, cada um
// com o atalho para resolver, e o histórico de problemas e ações na loja.
export function Avisos({ dados, onAtualizar, onRecarregar, onAuthError }: Props) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  if (!dados) return <p className="status">{erro ?? 'Carregando…'}</p>;

  const executar = async (fn: () => Promise<void>) => {
    setOcupado(true);
    setErro(null);
    try {
      await fn();
    } catch (e) {
      if (!onAuthError(e)) setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  };
  const ciente = (id: number) => executar(async () => onAtualizar(await api.ciente(id)));
  const revisado = (kind: ReminderKind) =>
    executar(async () => {
      await api.revisado(kind);
      await onRecarregar();
    });
  const pedeCiente = (id: number | null) =>
    dados.podeMarcarCiente && id !== null && dados.historico.some((e) => e.id === id && e.pedeCiente);

  return (
    <section className="painel__page avisos" aria-labelledby="avisos-title">
      <h2 id="avisos-title">Avisos</h2>
      {erro && (
        <p className="field__error" role="alert">
          {erro}
        </p>
      )}

      {/* Cada aviso é uma linha (RF95): gravidade, título, descrição e a seta para resolver. */}
      <section className="lista-grupo" aria-labelledby="avisos-agora">
        <p className="lista-grupo__titulo" id="avisos-agora">
          Agora
        </p>
        {dados.agora.length === 0 ? (
          <p className="avisos__ok">Tudo certo. {dados.proximaRevisao}</p>
        ) : (
          <ul className="lista-grupo__linhas">
            {dados.agora.map((a) => {
              const conteudo = (
                <>
                  <IconeGravidade gravidade={a.gravidade} />
                  <span className="aviso-linha__texto">
                    <span className={`aviso-linha__gravidade aviso-linha__gravidade--${a.gravidade}`}>
                      {COR[a.gravidade]}
                    </span>
                    <strong>{a.titulo}</strong>
                    {a.detalhe && <span className="aviso-linha__detalhe">{a.detalhe}</span>}
                  </span>
                </>
              );
              return (
                <li key={a.chave} className="aviso-linha">
                  {a.acao ? (
                    <a className="linha aviso-linha__corpo" href={a.acao.href} title={a.acao.rotulo}>
                      {conteudo}
                      <span className="sr-only">{a.acao.rotulo}</span>
                      <SetaLinha />
                    </a>
                  ) : (
                    <div className="linha aviso-linha__corpo">{conteudo}</div>
                  )}
                  {(a.tipo === 'revisao-vencida' || pedeCiente(a.eventoId)) && (
                    <span className="aviso-linha__acoes">
                      {a.tipo === 'revisao-vencida' && (
                        <button
                          type="button"
                          className="revisado"
                          disabled={ocupado}
                          onClick={() => revisado(a.chave.split(':')[1] as ReminderKind)}
                        >
                          Revisado
                        </button>
                      )}
                      {pedeCiente(a.eventoId) && (
                        <button type="button" className="revisado" disabled={ocupado} onClick={() => ciente(a.eventoId!)}>
                          Ciente
                        </button>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="lista-grupo" aria-labelledby="avisos-historico">
        <div className="check-ajuda lista-grupo__titulo-ajuda">
          <p className="lista-grupo__titulo" id="avisos-historico">
            Histórico
          </p>
          <Ajuda sobre="Histórico">Problemas de sistema e ações na loja do último ano, do mais novo para o mais antigo.</Ajuda>
        </div>
        {dados.historico.length === 0 ? (
          <p className="avisos__ok">Nada registrado ainda.</p>
        ) : (
          <ul className="lista-grupo__linhas">
            {dados.historico.map((e) => (
              <li key={e.id} className="aviso-linha">
                <div className="linha aviso-linha__corpo">
                  <IconeGravidade gravidade={e.gravidade as AvisoDTO['gravidade']} />
                  <span className="aviso-linha__texto">
                    <strong>
                      {e.titulo}
                      {e.conta && ` por ${e.conta}`}
                    </strong>
                    <span className="aviso-linha__detalhe">{quando(e)}</span>
                  </span>
                </div>
                {/* O ativo tem o Ciente em Agora; aqui, só o que já se resolveu. */}
                {e.pedeCiente && e.fim !== null && dados.podeMarcarCiente && (
                  <span className="aviso-linha__acoes">
                    <button type="button" className="revisado" disabled={ocupado} onClick={() => ciente(e.id)}>
                      Ciente
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

const ICONE: Record<AvisoDTO['gravidade'], string> = {
  vermelho: 'M12 8v5M12 16h.01M8.5 3h7L21 8.5v7L15.5 21h-7L3 15.5v-7z',
  amarelo: 'M12 9v4M12 17h.01M10.3 3.9L2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  azul: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8h.01M11 12h1v4h1',
};

/** Ícone colorido pela gravidade; o nome dela vai escrito ao lado (não depende só da cor). */
function IconeGravidade({ gravidade }: { gravidade: AvisoDTO['gravidade'] }) {
  return (
    <span className={`aviso-linha__icone aviso-linha__icone--${gravidade in ICONE ? gravidade : 'azul'}`}>
      <Icone d={ICONE[gravidade] ?? ICONE.azul} />
    </span>
  );
}

const SetaLinha = () => (
  <svg className="linha__seta" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
    <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/** "27/11 14:10 → 27/11 17:30", "desde 27/11 06:00, em aberto", "27/11 09:00 · visto por arthur". */
function quando(e: EventoDTO): string {
  let texto: string;
  if (e.fim === null) texto = `desde ${dataHora(e.inicio)}, em aberto`;
  else if (e.fim === e.inicio) texto = dataHora(e.inicio);
  else texto = `${dataHora(e.inicio)} → ${dataHora(e.fim)}`;
  if (e.contaFim && e.contaFim !== e.conta) texto += ` (encerrado por ${e.contaFim})`;
  if (e.cientePor) texto += ` · visto por ${e.cientePor}`;
  return texto;
}
