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
