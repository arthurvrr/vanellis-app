import { useState } from 'react';

/**
 * Foto de abertura da aba (RF102, RN98): larga, no topo do cardápio, acima do nome. A chave é a
 * foto: ao trocar de aba, a imagem é montada de novo e esmaece ao aparecer (instantânea com
 * "reduzir movimento"). Sem foto, ou se ela não carregar, a aba abre direto no nome, sem moldura.
 */
export function AberturaDaAba({ src }: { src: string | null }) {
  const [falhou, setFalhou] = useState<string | null>(null);
  if (!src || falhou === src) return null;
  return (
    <div className="abertura">
      {/* Decorativa: o nome do cardápio vem logo abaixo. */}
      <img key={src} className="abertura__img" src={src} alt="" onError={() => setFalhou(src)} />
    </div>
  );
}
