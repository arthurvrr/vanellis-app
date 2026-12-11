import {
  cannotAdd,
  cardEstimate,
  cardPrice,
  formatBRL,
  formatRange,
  fotosDosDetalhes,
  fotosParaPreCarregar,
  fraseDaFalta,
  HIDDEN_PRICE_LABEL,
  leadNotice,
  missingGroups,
  pistaDoGrupo,
  type OptionGroupDTO,
  type ProductDTO,
  type Selection,
} from '@vanellis/shared';
import { useEffect, useState } from 'react';
import { Galeria } from './Galeria';
import { useCart } from '../lib/cart';
import { useToast } from '../lib/toast';
import { QuantityStepper } from './QuantityStepper';

// Detalhe do produto, aberto ao tocar no card do cardápio (RF28): desenha os grupos de opção
// que o produto tiver, sem tipos fixos. Preço do kg no topo e, com o tamanho escolhido, a
// estimativa antes do botão (RN49); avisos ficam no checkout (RN48).
export function ProductDetail({ product, onAdded }: { product: ProductDTO; onAdded: () => void }) {
  const { add } = useCart();
  const toast = useToast();

  // Depois de adicionar, o detalhe fecha e a confirmação aparece no canto (RF48).
  const onAdd = (selection: Selection, quantity: number) => {
    const result = add(product.id, selection, quantity);
    if (result === 'full') {
      toast('Carrinho cheio: remova um item para adicionar outro.', 'error');
      return;
    }
    toast(
      result === 'merged' ? `${product.name}: quantidade somada no carrinho` : `${product.name} adicionado ao carrinho`,
    );
    onAdded();
  };

  return <ProductDetailView product={product} onAdd={onAdd} />;
}

/**
 * O card expandido sem carrinho: o site passa `onAdd`; a prévia do editor do painel (RF91) usa
 * o mesmo desenho sem `onAdd`, e o Adicionar fica desativado.
 */
export function ProductDetailView({
  product,
  onAdd,
}: {
  product: ProductDTO;
  onAdd?: (selection: Selection, quantity: number) => void;
}) {
  const [selection, setSelection] = useState<Selection>({});
  const [quantity, setQuantity] = useState(product.minQuantity);
  // Quantas vezes o cliente apertou Adicionar com escolha faltando: a cada toque, os grupos que
  // faltam balançam de novo (RN96). Antes do primeiro toque, nada fica destacado.
  const [tentativas, setTentativas] = useState(0);
  const blocked = cannotAdd(product, selection);
  const faltando = missingGroups(product, selection);
  // Indisponível ou com prazo encerrado: o botão fica desativado de verdade (C222). Faltar
  // escolha não desativa: o botão fica cinza e, ao apertar, mostra o que falta (RF100).
  const impedido = !product.available || product.orderClosed === true;
  const destacados = tentativas > 0 ? faltando : [];

  // As fotos das opções que trocam a foto já carregam ao abrir: a troca não pisca (RN85).
  const preCarregar = fotosParaPreCarregar(product).join(' ');
  useEffect(() => {
    for (const url of preCarregar.split(' ').filter(Boolean)) new Image().src = url;
  }, [preCarregar]);

  const toggle = (group: OptionGroupDTO, optionId: number) => {
    setSelection((prev) => {
      const current = prev[group.id] ?? [];
      let next: number[];
      if (group.maxSelect === 1) next = current[0] === optionId ? [] : [optionId];
      else if (current.includes(optionId)) next = current.filter((id) => id !== optionId);
      else if (current.length < group.maxSelect) next = [...current, optionId];
      else next = current;
      return { ...prev, [group.id]: next };
    });
  };

  const price = cardPrice(product, selection);
  const fotos = fotosDosDetalhes(product, selection);
  const estimate = cardEstimate(product, selection, quantity);
  const chosenDescriptions = product.groups
    .flatMap((g) => g.options.filter((o) => selection[g.id]?.includes(o.id)))
    .map((o) => o.description)
    .filter(Boolean);

  return (
    <article className="detail">
      <Galeria key={fotos.map((f) => f.url).join(' ')} fotos={fotos} nome={product.name} />
      <div className="card__body detail__body">
        <div className="card__head">
          <h2 className="card__name detail__name" id="detail-title">
            {product.name}
          </h2>
          {price.value !== null && (
            <p className="card__price">
              {price.fromPrice && <span className="card__from">a partir de </span>}
              {formatBRL(price.value)}
              <span className="card__unit">/{price.unit}</span>
            </p>
          )}
        </div>
        {/* Preço oculto só deste produto (RF69, RN76): numa linha própria, sem apertar o nome. */}
        {product.priceHidden && <p className="card__price preco-oculto">{HIDDEN_PRICE_LABEL}</p>}
        {product.description && <p className="card__desc">{product.description}</p>}
        {/* Antecedência própria do produto e a primeira retirada possível (RF58, C105). */}
        {leadNotice(product) && <p className="card__lead">{leadNotice(product)}</p>}

        {product.groups.map((g) => {
          const falta = destacados.includes(g.id);
          return (
          // A chave muda a cada toque para o balanço recomeçar (RN96).
          <fieldset key={falta ? `${g.id}-${tentativas}` : g.id} className={falta ? 'group group--falta' : 'group'}>
            <legend>
              {g.name}
              <span className="group__pista"> {pistaDoGrupo(g)}</span>
            </legend>
            <div className="group__options">
              {g.options
                .filter((o) => o.available)
                .map((o) => {
                  const on = selection[g.id]?.includes(o.id) ?? false;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      className={on ? 'chip chip--on' : 'chip'}
                      aria-pressed={on}
                      onClick={() => toggle(g, o.id)}
                    >
                      {o.name}
                      {o.priceMode === 'add' && o.price !== null && ` +${formatBRL(o.price)}`}
                    </button>
                  );
                })}
            </div>
            {falta && (
              <p className="group__falta" role="alert">
                {fraseDaFalta(g)}
              </p>
            )}
          </fieldset>
          );
        })}

        {chosenDescriptions.map((d) => (
          <p key={d} className="card__desc">
            {d}
          </p>
        ))}
        {/* Por quilo: com o tamanho escolhido, a estimativa aparece antes do botão (RN49). */}
        {estimate && (
          <p className="card__estimate">
            Estimativa{quantity > 1 ? ` para ${quantity}` : ''}: <strong>{formatRange(estimate)}</strong>
          </p>
        )}
        <div className="card__actions">
          <QuantityStepper
            value={quantity}
            min={product.minQuantity}
            onChange={setQuantity}
            label={`Quantidade de ${product.name}`}
            disabled={!product.available}
          />
          <button
            type="button"
            className={faltando.length ? 'add add--pendente' : 'add add--pronto'}
            disabled={impedido || !onAdd}
            onClick={() => (faltando.length ? setTentativas((t) => t + 1) : onAdd?.(selection, quantity))}
          >
            Adicionar
          </button>
        </div>
        <p className="card__hint">
          {blocked ?? (product.minQuantity > 1 ? `Mínimo de ${product.minQuantity} unidades` : '')}
        </p>
      </div>
    </article>
  );
}
