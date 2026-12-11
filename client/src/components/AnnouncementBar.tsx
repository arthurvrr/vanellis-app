import { textoDaFaixa } from '@vanellis/shared';
import { useLoja } from '../lib/useLoja';

// Faixa fina no topo do cardápio (RF103): a situação da loja e a antecedência mínima, ou o aviso
// de pedidos pausados. Antes ficava na tela de entrada, que saiu do site.
export function AnnouncementBar() {
  const loja = useLoja();
  if (!loja) return null;
  return (
    <p className={loja.paused ? 'announce announce--paused' : 'announce'} role="note">
      {textoDaFaixa(loja)}
    </p>
  );
}
