// Indicador de etapas do pedido (RF104; C249–C251): Carrinho, Retirada e Envio, no topo do
// carrinho, da retirada e dados e da confirmação. Substitui o "Como funciona" da antiga entrada.

const ETAPAS = ['Carrinho', 'Retirada', 'Envio'] as const;
export type Etapa = (typeof ETAPAS)[number];

/**
 * `atual` é a etapa da tela. As anteriores ficam marcadas com ✓; com `onVoltar`, tocar numa delas
 * volta para ela. Na confirmação o pedido já foi enviado, e a tela não passa `onVoltar`.
 */
export function EtapasDoPedido({ atual, onVoltar }: { atual: Etapa; onVoltar?: (etapa: Etapa) => void }) {
  const posicao = ETAPAS.indexOf(atual);
  return (
    <ol className="etapas" aria-label="Etapas do pedido">
      {ETAPAS.map((nome, i) => {
        const feita = i < posicao;
        const classe = feita ? 'etapas__item etapas__item--feita' : i === posicao ? 'etapas__item etapas__item--atual' : 'etapas__item';
        const marca = (
          <>
            <span className="etapas__marca" aria-hidden="true">
              {feita ? '✓' : i + 1}
            </span>
            <span className="etapas__nome">{nome}</span>
            {feita && <span className="so-leitor"> (feita)</span>}
          </>
        );
        return (
          <li key={nome} className={classe} aria-current={i === posicao ? 'step' : undefined}>
            {feita && onVoltar ? (
              <button type="button" className="etapas__voltar" onClick={() => onVoltar(nome)}>
                {marca}
              </button>
            ) : (
              marca
            )}
          </li>
        );
      })}
    </ol>
  );
}
