import { useId, useState, type ReactNode } from 'react';

// Lista agrupada do painel, no estilo dos Ajustes do iPhone (referência de componentes do painel;
// RF87): grupos com título e linhas que levam à tela de cada seção, e o botão de voltar dessas
// telas. Usada em Configurações e, depois, na Agenda.

/** Lápis de editar: abre a edição de algo (RF89, RF90). Um desenho só, para criar o hábito. */
export const LAPIS = 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z';

/** Lugar de uma seta que não existe (primeiro e último da lista): ocupa o espaço, mas não é clicável. */
export const SetaVazia = () => <span className="seta-vazia" aria-hidden="true" />;

/** Ícone de traço, no mesmo desenho dos ícones da barra lateral. */
export const Icone = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Um grupo de linhas, com o título em letras pequenas acima do bloco arredondado. */
export function Grupo({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <div className="lista-grupo" role="group" aria-labelledby={`grupo-${id}`}>
      <p className="lista-grupo__titulo" id={`grupo-${id}`}>
        {titulo}
      </p>
      <ul className="lista-grupo__linhas">{children}</ul>
    </div>
  );
}

/** Uma linha: ícone, nome, resumo do valor atual e a seta; leva à tela da seção. */
export function Linha({ href, icone, nome, valor }: { href: string; icone: string; nome: string; valor?: string }) {
  return (
    <li>
      <a className="linha" href={href}>
        <span className="linha__icone">
          <Icone d={icone} />
        </span>
        <span className="linha__nome">{nome}</span>
        {valor && <span className="linha__valor">{valor}</span>}
        <svg className="linha__seta" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
          <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </a>
    </li>
  );
}

/** Botão de voltar das telas de seção: sempre visível, sem depender de gesto. */
export function Voltar({ href, para }: { href: string; para: string }) {
  return (
    <a className="voltar" href={href} aria-label={`Voltar para ${para}`}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {para}
    </a>
  );
}

/** Remover de uma lista (RF84): círculo vermelho com menos, alvo de toque de 44px. */
export function Remover({ acao, rotulo, onClick }: { acao: string; rotulo: string; onClick: () => void }) {
  return (
    <button type="button" className="remover" onClick={onClick} aria-label={`${acao} ${rotulo}`} title={acao}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="currentColor" />
        <path d="M7.5 12h9" stroke="var(--p-superficie)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/** Seta simples para reordenar: só o traço, sem botão desenhado em volta (RF89). */
export function SetaSimples({ dir, label, onClick }: { dir: 'subir' | 'descer'; label: string; onClick: () => void }) {
  return (
    <button type="button" className="seta-simples" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path
          d={dir === 'subir' ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}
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

/** Incluir numa lista (RF86): círculo verde com mais, par do Remover. `titulo` é a dica do mouse. */
export function Adicionar({ rotulo, titulo = 'Adicionar', onClick }: { rotulo: string; titulo?: string; onClick: () => void }) {
  return (
    <button type="button" className="adicionar" onClick={onClick} aria-label={rotulo} title={titulo}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="currentColor" />
        <path d="M12 7.5v9M7.5 12h9" stroke="var(--p-superficie)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/**
 * Ícone de ajuda "?" (RF93): a explicação aparece ao passar o mouse e, no toque ou no teclado, ao
 * tocar no ícone. Deixa a tela mais leve que um texto de ajuda sempre visível.
 */
export function Ajuda({ sobre, children }: { sobre: string; children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  const id = useId();
  return (
    <span className="ajuda" onMouseLeave={() => setAberta(false)}>
      <button
        type="button"
        className="ajuda__botao"
        aria-label={`Sobre: ${sobre}`}
        aria-expanded={aberta}
        aria-describedby={id}
        onClick={() => setAberta(!aberta)}
        onBlur={() => setAberta(false)}
      >
        ?
      </button>
      <span role="tooltip" id={id} className={aberta ? 'ajuda__texto ajuda__texto--aberta' : 'ajuda__texto'}>
        {children}
      </span>
    </span>
  );
}

/** Confirmar e desistir de uma edição em linha (RF93): ícones à direita, par do Adicionar. */
export function Confirmar({ rotulo, onClick }: { rotulo: string; onClick: () => void }) {
  return (
    <button type="button" className="adicionar" onClick={onClick} aria-label={rotulo} title={rotulo}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="currentColor" />
        <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="var(--p-superficie)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export function Desistir({ rotulo, onClick }: { rotulo: string; onClick: () => void }) {
  return (
    <button type="button" className="desistir" onClick={onClick} aria-label={rotulo} title="Cancelar">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="currentColor" />
        <path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="var(--p-superficie)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </button>
  );
}
