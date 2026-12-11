import { moverFoto, type PhotoForm } from '@vanellis/shared';
import { useState } from 'react';
import { enviaFoto } from './api';

// Envio de foto pelo painel: o navegador reduz a foto (api.ts, enviaFoto), o servidor converte
// para WebP e guarda no banco (RN56).

/**
 * Envio de uma foto, com o estado "enviando". `onBusy` avisa a tela, que não deixa salvar
 * enquanto a foto não chegou: salvar antes gravaria o cadastro sem ela.
 */
export function useEnvioFoto(
  onChange: (url: string) => void,
  onError: (e: unknown) => void,
  onBusy?: (busy: boolean) => void,
) {
  const [enviando, setEnviando] = useState(false);
  const enviar = async (file: File) => {
    setEnviando(true);
    onBusy?.(true);
    try {
      onChange((await enviaFoto(file)).url);
    } catch (err) {
      onError(err);
    } finally {
      setEnviando(false);
      onBusy?.(false);
    }
  };
  return { enviando, enviar };
}

/**
 * Foto do produto ou capa da categoria (RF90, RF93): a mesma miniatura das opções, maior. Tocar
 * nela envia ou troca a foto; o × pequeno tira a foto. `label` nomeia o envio (ex.: "Foto de capa").
 */
export function FotoUpload({
  value,
  onChange,
  onError,
  onBusy,
  label = 'Foto',
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  onError: (e: unknown) => void;
  /** Avisa a tela enquanto a foto está sendo enviada. */
  onBusy?: (busy: boolean) => void;
  label?: string;
}) {
  return (
    <span className="foto-grande">
      <FotoMiniatura
        value={value}
        onChange={onChange}
        onError={onError}
        onBusy={onBusy}
        rotulo={label}
        rotuloTirar={`Tirar a ${label.toLowerCase()}`}
      />
      <span className="foto-grande__dica">{value ? 'Toque na foto para trocar' : 'Toque para enviar uma foto'}</span>
    </span>
  );
}

/**
 * Foto de uma opção no editor enxuto (RF90): a própria miniatura envia ou troca a foto, e um ×
 * pequeno tira a foto. Fica separado do remover da opção, que é o ícone vermelho da linha.
 */
export function FotoMiniatura({
  value,
  onChange,
  onError,
  onBusy,
  nome = '',
  rotulo = 'Foto da opção',
  rotuloTirar,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  onError: (e: unknown) => void;
  onBusy?: (busy: boolean) => void;
  /** Nome da opção, para os rótulos lidos pelos leitores de tela. */
  nome?: string;
  /** Nome do envio (o campo de arquivo). */
  rotulo?: string;
  /** Nome do × que tira a foto; padrão: "Tirar a foto de <opção>". */
  rotuloTirar?: string;
}) {
  const { enviando, enviar } = useEnvioFoto(onChange, onError, onBusy);
  return (
    <span className="foto-mini">
      <label className="foto-mini__alvo" title={value ? 'Trocar foto' : 'Enviar foto'}>
        {value ? (
          <img className="thumb" src={value} alt="" />
        ) : (
          <span className="thumb thumb--empty foto-mini__vazia" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        )}
        {enviando && <span className="foto-mini__enviando">Enviando…</span>}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          disabled={enviando}
          aria-label={rotulo}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void enviar(file);
          }}
        />
      </label>
      {value && !enviando && (
        <button type="button" className="foto-mini__tirar" aria-label={rotuloTirar ?? `Tirar a foto de ${nome || 'opção'}`} onClick={() => onChange(null)}>
          ×
        </button>
      )}
    </span>
  );
}

/**
 * Várias fotos do produto ou da opção (RF76): a primeira é a principal (RN86). Setas movem cada
 * foto para a esquerda ou a direita, o × tira a foto, e cada uma tem o seu texto alternativo.
 * Com o máximo atingido, o envio some e a dica diz o limite.
 */
export function FotosEditor({
  fotos,
  max,
  nome,
  onChange,
  onAdd,
  onError,
  onBusy,
}: {
  fotos: PhotoForm[];
  max: number;
  /** De quem são as fotos (produto ou opção), para os rótulos lidos pelos leitores de tela. */
  nome: string;
  /** Recebe a lista nova a partir da mais recente (vários cliques seguidos não se perdem). */
  onChange: (fn: (fotos: PhotoForm[]) => PhotoForm[]) => void;
  /** Foto nova que chegou do envio: entra no fim. */
  onAdd: (url: string) => void;
  onError: (e: unknown) => void;
  onBusy?: (busy: boolean) => void;
}) {
  const { enviando, enviar } = useEnvioFoto(onAdd, onError, onBusy);
  return (
    <div className="fotos">
      <ul className="fotos__lista" aria-label={`Fotos de ${nome}`}>
        {fotos.map((f, i) => (
          <li key={`${f.url}-${i}`} className="fotos__item">
            <span className="fotos__quadro">
              <img className="thumb fotos__img" src={f.url} alt="" />
              {i === 0 && <span className="fotos__principal">Principal</span>}
            </span>
            <span className="fotos__acoes">
              <button
                type="button"
                className="seta-simples"
                aria-label={`Mover a foto ${i + 1} para a esquerda`}
                disabled={i === 0}
                onClick={() => onChange((lista) => moverFoto(lista, i, i - 1))}
              >
                ←
              </button>
              <button
                type="button"
                className="seta-simples"
                aria-label={`Mover a foto ${i + 1} para a direita`}
                disabled={i === fotos.length - 1}
                onClick={() => onChange((lista) => moverFoto(lista, i, i + 1))}
              >
                →
              </button>
              <button
                type="button"
                className="seta-simples fotos__tirar"
                aria-label={`Tirar a foto ${i + 1}`}
                onClick={() => onChange((lista) => lista.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </span>
            <input
              className="fotos__alt"
              aria-label={`Texto alternativo da foto ${i + 1}`}
              placeholder="O que aparece na foto"
              maxLength={200}
              value={f.alt ?? ''}
              onChange={(e) => {
                const alt = e.target.value || null;
                onChange((lista) => lista.map((x, j) => (j === i ? { ...x, alt } : x)));
              }}
            />
          </li>
        ))}
        {fotos.length < max && (
          <li className="fotos__item">
            <label className="fotos__nova">
              <span aria-hidden="true">+</span>
              {enviando ? 'Enviando…' : 'Adicionar foto'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                disabled={enviando}
                aria-label={`Adicionar foto de ${nome}`}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void enviar(file);
                }}
              />
            </label>
          </li>
        )}
      </ul>
      <p className="field__help">
        {fotos.length >= max ? `Máximo de ${max} fotos.` : `Até ${max} fotos.`} A primeira é a principal, a que aparece no
        cardápio.
      </p>
    </div>
  );
}
