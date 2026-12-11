import type { FotoDTO } from '@vanellis/shared';
import { useRef, useState, type PointerEvent as PointerEventReact } from 'react';
import { Photo } from './Photo';
import './galeria.css';

// Distância mínima, em pixels, para um deslize trocar de foto.
const DESLIZE = 40;

/**
 * Galeria dos detalhes do produto (RF76, RN85): a foto grande e, com mais de uma foto, um marcador
 * por foto. No computador os marcadores são miniaturas; no celular, pontinhos, e deslizar a foto
 * troca para a vizinha. A troca esmaece em cerca de um quarto de segundo (instantânea com "reduzir
 * movimento"). Sem fotos, "Foto em breve" (RF98). Quem usa dá uma `key` que muda com a lista de
 * fotos: assim a galeria volta para a primeira quando a opção escolhida troca as fotos.
 */
export function Galeria({ fotos, nome }: { fotos: FotoDTO[]; nome: string }) {
  const [atual, setAtual] = useState(0);
  const inicio = useRef<number | null>(null);
  const foto = fotos[atual];

  const irPara = (i: number) => setAtual(Math.min(Math.max(i, 0), fotos.length - 1));
  const apertar = (e: PointerEventReact<HTMLDivElement>) => {
    inicio.current = e.clientX;
  };
  const soltar = (e: PointerEventReact<HTMLDivElement>) => {
    if (inicio.current === null) return;
    const dx = e.clientX - inicio.current;
    inicio.current = null;
    // Deslizar para a esquerda mostra a próxima; para a direita, a anterior.
    if (Math.abs(dx) >= DESLIZE) irPara(atual + (dx < 0 ? 1 : -1));
  };

  return (
    <div className="galeria">
      <div
        className="galeria__palco"
        onPointerDown={fotos.length > 1 ? apertar : undefined}
        onPointerUp={fotos.length > 1 ? soltar : undefined}
        onPointerCancel={() => (inicio.current = null)}
        // O arrasto nativo da imagem cancelaria o deslize.
        onDragStart={(e) => e.preventDefault()}
      >
        {/* A chave é a foto: cada troca monta a imagem de novo, e ela esmaece ao aparecer. */}
        <Photo key={foto?.url ?? 'sem-foto'} src={foto?.url ?? null} className="detail__img galeria__img" alt={foto?.alt ?? nome} />
      </div>
      {fotos.length > 1 && (
        <div className="galeria__marcadores">
          {fotos.map((f, i) => (
            <button
              key={`${f.url}-${i}`}
              type="button"
              className="galeria__marcador"
              aria-label={`Foto ${i + 1} de ${fotos.length}`}
              aria-current={i === atual ? 'true' : undefined}
              onClick={() => setAtual(i)}
            >
              <img src={f.url} alt="" draggable={false} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
