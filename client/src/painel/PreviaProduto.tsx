import { produtoDaPrevia, type ProductForm } from '@vanellis/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ProductDetailView } from '../components/ProductDetail';
import previaCss from './previa.css?inline';

// Prévia do produto no editor (RF91; C200): o mesmo desenho do card expandido do site, com as
// cores e a fonte do painel. A fonte e as cores da marca ainda são fixas no CSS do site e não
// mudam junto com uma configuração da marca (etapa 0); por isso a prévia mostra a estrutura do
// card no tema do painel, claro ou escuro, e não uma imitação da marca.
//
// O card fica num quadro próprio, um documento em branco montado pelo painel (srcdoc): o CSS do
// card não esbarra no do painel (classes como .add e .chip existem nos dois), e o X-Frame-Options
// DENY do servidor continua valendo para o resto.

const DOCUMENTO =
  '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body><div id="root"></div></body></html>';

/** Tokens do painel que o CSS da prévia usa; copiados para o quadro a cada troca de modo. */
const TOKENS = [
  '--p-fonte',
  '--p-texto',
  '--p-texto-2',
  '--p-superficie',
  '--p-superficie-2',
  '--p-selecao',
  '--p-borda',
  '--p-borda-forte',
  '--p-destaque',
  '--p-sobre-destaque',
];

function copiarTokens(doc: Document) {
  const painel = getComputedStyle(document.documentElement);
  for (const t of TOKENS) doc.documentElement.style.setProperty(t, painel.getPropertyValue(t).trim());
}

export default function PreviaProduto({ form }: { form: ProductForm }) {
  const quadro = useRef<HTMLIFrameElement>(null);
  const [raiz, setRaiz] = useState<Root | null>(null);
  const produto = useMemo(() => produtoDaPrevia(form), [form]);

  // Monta o card no documento do quadro quando ele termina de carregar.
  const aoCarregar = () => {
    const doc = quadro.current?.contentDocument;
    const alvo = doc?.getElementById('root');
    if (!doc || !alvo) return;
    const estilo = doc.createElement('style');
    estilo.textContent = previaCss;
    doc.head.appendChild(estilo);
    copiarTokens(doc);
    setRaiz(createRoot(alvo));
  };

  // A cada mudança no formulário, o card se redesenha. A quantidade mínima entra na chave: o
  // seletor de quantidade começa nela.
  useEffect(() => {
    raiz?.render(<ProductDetailView key={produto.minQuantity} product={produto} />);
  }, [raiz, produto]);

  // O painel troca de modo mudando o data-modo do <html>: a prévia copia os tokens de novo.
  useEffect(() => {
    const doc = quadro.current?.contentDocument;
    if (!raiz || !doc) return;
    const obs = new MutationObserver(() => copiarTokens(doc));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-modo'] });
    return () => obs.disconnect();
  }, [raiz]);

  // O quadro tem a altura do card. Medir o card, e não o documento: o documento do quadro tem pelo
  // menos a altura do próprio quadro, e medir por ele fazia o quadro crescer sem parar.
  useEffect(() => {
    const alvo = quadro.current?.contentDocument?.getElementById('root');
    if (!raiz || !alvo) return;
    const ajustar = () => {
      if (quadro.current) quadro.current.style.height = `${Math.ceil(alvo.getBoundingClientRect().height)}px`;
    };
    const obs = new ResizeObserver(ajustar);
    obs.observe(alvo);
    ajustar();
    return () => obs.disconnect();
  }, [raiz]);

  // Desmonta o card do quadro depois que o React termina de desmontar o painel.
  useEffect(() => () => void setTimeout(() => raiz?.unmount()), [raiz]);

  // sandbox sem allow-scripts: nada roda dentro do quadro; quem desenha e trata os toques é o
  // painel, que precisa de allow-same-origin para alcançar o documento do quadro.
  return (
    <iframe
      ref={quadro}
      className="previa__quadro"
      title="Prévia do produto"
      sandbox="allow-same-origin"
      srcDoc={DOCUMENTO}
      onLoad={aoCarregar}
    />
  );
}
