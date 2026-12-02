import type { ReactNode } from 'react';

// Lista agrupada do painel, no estilo dos Ajustes do iPhone (referência de componentes do painel;
// RF87): grupos com título e linhas que levam à tela de cada seção, e o botão de voltar dessas
// telas. Usada em Configurações e, depois, na Agenda.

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
