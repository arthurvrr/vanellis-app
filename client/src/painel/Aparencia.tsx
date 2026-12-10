// Modo escuro do painel (RF78, RN88): um interruptor. Sem escolha feita, o painel segue o
// aparelho, e o interruptor começa nesse estado; usar o interruptor guarda a escolha.
import { useSyncExternalStore } from 'react';
import { EVENTO_MODO, guardarModo } from './tema';

const assinar = (avisar: () => void) => {
  window.addEventListener(EVENTO_MODO, avisar);
  return () => window.removeEventListener(EVENTO_MODO, avisar);
};
const escuroAgora = () => document.documentElement.dataset.modo === 'escuro';

export function Aparencia() {
  const escuro = useSyncExternalStore(assinar, escuroAgora);
  return (
    <div className="aparencia">
      <label className="aparencia__linha">
        <span className="aparencia__rotulo">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
            <path
              d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
          Modo escuro
        </span>
        <input
          type="checkbox"
          role="switch"
          className="interruptor"
          checked={escuro}
          onChange={(e) => guardarModo(e.target.checked ? 'escuro' : 'claro')}
        />
      </label>
    </div>
  );
}
