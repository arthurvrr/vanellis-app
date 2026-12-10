import { useState } from 'react';

// Foto de produto ou categoria. Sem foto, ou se o arquivo não carregar, mostra uma moldura
// tracejada com uma câmera e "Foto em breve", do mesmo tamanho, em vez do ícone de imagem quebrada
// ou de um fundo vazio que parece foto faltando por erro (RF98).
export function Photo({
  src,
  className,
  alt = '',
  lazy = false,
}: {
  src: string | null;
  className: string;
  alt?: string;
  lazy?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <SemFoto className={className} />;
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading={lazy ? 'lazy' : undefined}
      onError={() => setFailed(true)}
    />
  );
}

/** "Foto em breve": a moldura que fica no lugar da foto que ainda não existe (RF98). */
export function SemFoto({ className }: { className: string }) {
  return (
    <span className={`${className} photo--empty`} role="img" aria-label="Foto em breve">
      <span className="photo__moldura" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 7h1a2 2 0 0 0 2-2a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2" />
          <path d="M9 13a3 3 0 1 0 6 0a3 3 0 0 0-6 0" />
        </svg>
        <span className="photo__texto">Foto em breve</span>
      </span>
    </span>
  );
}
