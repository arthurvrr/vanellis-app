// Escolha do modo do painel (RF78): claro, escuro ou automático, num controle segmentado.
import type { ModoPainel } from '@vanellis/shared';
import { useState } from 'react';
import { guardarModo, modoGuardado } from './tema';

const OPCOES: [ModoPainel, string][] = [
  ['claro', 'Claro'],
  ['escuro', 'Escuro'],
  ['automatico', 'Automático'],
];

export function Aparencia() {
  const [modo, setModo] = useState(modoGuardado);
  const escolher = (m: ModoPainel) => {
    setModo(m);
    guardarModo(m);
  };
  return (
    <div className="aparencia">
      <p className="aparencia__titulo" id="aparencia-titulo">
        Aparência
      </p>
      <div className="aparencia__opcoes" role="radiogroup" aria-labelledby="aparencia-titulo">
        {OPCOES.map(([valor, nome]) => (
          <label key={valor} className="aparencia__opcao">
            <input
              type="radio"
              name="modo-painel"
              value={valor}
              checked={modo === valor}
              onChange={() => escolher(valor)}
            />
            {nome}
          </label>
        ))}
      </div>
    </div>
  );
}
