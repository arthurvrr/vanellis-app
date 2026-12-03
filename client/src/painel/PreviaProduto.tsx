import frauncesCss from '@fontsource-variable/fraunces/index.css?inline';
import { produtoDaPrevia, type ProductForm } from '@vanellis/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ProductDetailView } from '../components/ProductDetail';
import siteCss from '../styles/global.css?inline';

// Prévia do produto no editor (RF91; C200): o mesmo card expandido do site, com a marca, dentro
// de um quadro próprio. O quadro isola o CSS do site do tema neutro do painel (RN87), nos dois
// sentidos. É um documento em branco montado pelo próprio painel (srcdoc), e não uma página do
// site: assim o X-Frame-Options DENY do servidor continua valendo para todo o resto.

const DOCUMENTO =
  '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head>' +
  '<body class="previa-site"><div id="root"></div></body></html>';

// Espaço em volta do card dentro do quadro: o fundo creme do site aparece, como no cardápio.
const AJUSTES = 'body.previa-site{margin:0;padding:12px}';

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
    estilo.textContent = `${frauncesCss}\n${siteCss}\n${AJUSTES}`;
    doc.head.appendChild(estilo);
    setRaiz(createRoot(alvo));
  };

  // A cada mudança no formulário, o card se redesenha. A quantidade mínima entra na chave: o
  // seletor de quantidade começa nela.
  useEffect(() => {
    raiz?.render(<ProductDetailView key={produto.minQuantity} product={produto} />);
  }, [raiz, produto]);

  // O quadro cresce com o card, para não ter rolagem dentro dele.
  useEffect(() => {
    const doc = quadro.current?.contentDocument;
    if (!raiz || !doc) return;
    const ajustar = () => {
      if (quadro.current) quadro.current.style.height = `${doc.documentElement.scrollHeight}px`;
    };
    const obs = new ResizeObserver(ajustar);
    obs.observe(doc.body);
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
