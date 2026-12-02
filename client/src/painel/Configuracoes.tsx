import {
  DEFAULT_MESSAGE_TEMPLATE,
  fillMessageTemplate,
  MESSAGE_FIELDS,
  MESSAGE_TEMPLATE_MAX_LENGTH,
  displayStoredPhone,
  messageTemplateProblem,
  REMINDER_MAX_DAYS,
  REMINDER_MIN_DAYS,
  REMINDERS,
  reminderDaysProblem,
  SAMPLE_MESSAGE_VALUES,
  type ReminderDTO,
  type ReminderKind,
} from '@vanellis/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, type Configuracoes as Dados, type Papel } from './api';
import { Grupo, Linha, Voltar } from './ListaAgrupada';

// Tela Configurações do painel (RF23, RF34, RF37): contatos e localização mostrados no site,
// modelo da mensagem do pedido e frequência dos lembretes de revisão. Uma lista agrupada leva à
// tela de cada seção (RF87). O WhatsApp que recebe
// os pedidos só o superusuário altera (RN54).

type Msg = { ok: boolean; text: string } | null;
const erroDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Aviso({ msg }: { msg: Msg }) {
  return msg ? (
    <p className={msg.ok ? 'form-ok' : 'field__error'} role={msg.ok ? 'status' : 'alert'}>
      {msg.text}
    </p>
  ) : null;
}

type Campo = Exclude<keyof Dados, 'messageTemplate'>;
const CAMPOS: { id: Campo; label: string; help: string; type?: string; soAdmin?: boolean }[] = [
  {
    id: 'whatsappNumber',
    label: 'WhatsApp que recebe os pedidos',
    help: 'Com DDD. Também é o atalho de WhatsApp do site. Só o superusuário altera.',
    type: 'tel',
    soAdmin: true,
  },
  { id: 'instagramUrl', label: 'Instagram', help: 'Link do perfil ou @perfil. Vazio tira o atalho do site.' },
  { id: 'contactPhone', label: 'Telefone para ligação', help: 'Com DDD. Vazio tira o "Ligar" do site.', type: 'tel' },
  { id: 'address', label: 'Endereço', help: 'Aparece ao passar o mouse no pin de localização.' },
  {
    id: 'mapsUrl',
    label: 'Link do Google Maps',
    help: 'No Google Maps, abra a padaria, toque em Compartilhar e cole o link aqui. Vazio: o pin busca pelo endereço.',
  },
];

function toForm(d: Dados): Record<Campo, string> {
  return {
    whatsappNumber: displayStoredPhone(d.whatsappNumber),
    instagramUrl: d.instagramUrl ?? '',
    contactPhone: displayStoredPhone(d.contactPhone),
    address: d.address ?? '',
    mapsUrl: d.mapsUrl ?? '',
  };
}

/** Seções com tela própria (RF87): '#configuracoes/mensagem' abre a da mensagem. */
const SECOES = {
  contatos: 'Contatos e localização',
  mensagem: 'Mensagem do pedido',
  lembretes: 'Lembretes de revisão',
} as const;
type SecaoConfig = keyof typeof SECOES;

function secaoDoEndereco(): SecaoConfig | null {
  const m = window.location.hash.match(/^#configuracoes\/(\w+)$/);
  const s = m?.[1];
  return s !== undefined && s in SECOES ? (s as SecaoConfig) : null;
}

const ICONES = {
  contatos: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  mensagem: 'M4 5h16v11H8l-4 4V5zM8 9h8M8 12h5',
  lembretes: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2zM10 20a2 2 0 0 0 4 0',
  contas: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-4-5.7',
};

/** O que está preenchido nos contatos do site: "WhatsApp, Instagram, endereço". */
function resumoContatos(d: Dados): string {
  const itens = [
    d.whatsappNumber && 'WhatsApp',
    d.instagramUrl && 'Instagram',
    d.contactPhone && 'telefone',
    d.address && 'endereço',
    d.mapsUrl && 'mapa',
  ].filter(Boolean);
  return itens.length ? itens.join(', ') : 'Nada preenchido';
}

/** Frequência dos lembretes: "a cada 30 dias", ou o intervalo quando variam. */
function resumoLembretes(l: ReminderDTO[]): string {
  const dias = l.map((r) => r.everyDays);
  if (!dias.length) return '';
  const [min, max] = [Math.min(...dias), Math.max(...dias)];
  return min === max ? `a cada ${min} dias` : `a cada ${min} a ${max} dias`;
}

export function Configuracoes({ papel, onAuthError }: { papel: Papel; onAuthError: (e: unknown) => boolean }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [lembretes, setLembretes] = useState<ReminderDTO[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [secao, setSecao] = useState(secaoDoEndereco);

  useEffect(() => {
    Promise.all([api.configuracoes(), api.lembretes()])
      .then(([d, l]) => {
        setDados(d);
        setLembretes(l);
      })
      .catch((e: unknown) => onAuthError(e) || setErro(erroDe(e)));
  }, [onAuthError]);

  // A barra lateral e a busca levam direto à tela da seção; o topo da tela acompanha.
  useEffect(() => {
    const ir = () => {
      setSecao(secaoDoEndereco());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', ir);
    return () => window.removeEventListener('hashchange', ir);
  }, []);

  if (!dados || !lembretes) return <p className="status">{erro ?? 'Carregando…'}</p>;

  if (secao)
    return (
      <section className="painel__page config" aria-labelledby="config-title">
        <Voltar href="#configuracoes" para="Configurações" />
        <h2 id="config-title">{SECOES[secao]}</h2>
        {secao === 'contatos' && <Contatos dados={dados} papel={papel} onSalvo={setDados} onAuthError={onAuthError} />}
        {secao === 'mensagem' && (
          <ModeloMensagem atual={dados.messageTemplate} onSalvo={setDados} onAuthError={onAuthError} />
        )}
        {secao === 'lembretes' && <Lembretes salvos={lembretes} onSalvo={setLembretes} onAuthError={onAuthError} />}
      </section>
    );

  return (
    <section className="painel__page config" aria-labelledby="config-title">
      <h2 id="config-title">Configurações</h2>
      <Grupo id="site" titulo="Site">
        <Linha href="#configuracoes/contatos" icone={ICONES.contatos} nome={SECOES.contatos} valor={resumoContatos(dados)} />
        <Linha
          href="#configuracoes/mensagem"
          icone={ICONES.mensagem}
          nome={SECOES.mensagem}
          valor={dados.messageTemplate ? 'Personalizada' : 'Padrão'}
        />
      </Grupo>
      <Grupo id="painel" titulo="Painel">
        <Linha
          href="#configuracoes/lembretes"
          icone={ICONES.lembretes}
          nome={SECOES.lembretes}
          valor={resumoLembretes(lembretes)}
        />
        {papel === 'admin' && <Linha href="#contas" icone={ICONES.contas} nome="Contas" />}
      </Grupo>
    </section>
  );
}

// ---------- Contatos e localização (RF34) ----------

function Contatos({
  dados,
  papel,
  onSalvo,
  onAuthError,
}: {
  dados: Dados;
  papel: Papel;
  onSalvo: (d: Dados) => void;
  onAuthError: (e: unknown) => boolean;
}) {
  const inicial = toForm(dados);
  const [form, setForm] = useState(inicial);
  const [msg, setMsg] = useState<Msg>(null);
  const [salvando, setSalvando] = useState(false);
  const mudou = CAMPOS.filter((c) => form[c.id] !== inicial[c.id]);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!mudou.length) return;
    setSalvando(true);
    setMsg(null);
    try {
      const d = await api.setConfiguracoes(Object.fromEntries(mudou.map((c) => [c.id, form[c.id]])));
      onSalvo(d);
      setForm(toForm(d));
      setMsg({ ok: true, text: 'Configurações salvas. O site já mostra as novas informações.' });
    } catch (err) {
      if (!onAuthError(err)) setMsg({ ok: false, text: erroDe(err) });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form className="card-form config__bloco" onSubmit={salvar}>
      <p className="field__help">O que aparece no site para o cliente falar com a padaria e chegar até ela.</p>
      {CAMPOS.map((c) => {
        const bloqueado = c.soAdmin && papel !== 'admin';
        return (
          <div className="field" key={c.id}>
            <label htmlFor={c.id}>{c.label}</label>
            <input
              id={c.id}
              type={c.type ?? 'text'}
              value={form[c.id]}
              disabled={bloqueado}
              onChange={(e) => setForm({ ...form, [c.id]: e.target.value })}
            />
            <p className="field__help">{c.help}</p>
          </div>
        );
      })}
      <Aviso msg={msg} />
      <button type="submit" className="primary" disabled={salvando || !mudou.length}>
        {salvando ? 'Salvando…' : 'Salvar'}
      </button>
    </form>
  );
}

// ---------- Modelo da mensagem (RF23; C84–C87) ----------

/** Como no WhatsApp: *texto* aparece em negrito na prévia. */
function comNegrito(texto: string) {
  return texto
    .split(/(\*[^*\n]+\*)/g)
    .map((parte, i) => (/^\*[^*\n]+\*$/.test(parte) ? <strong key={i}>{parte.slice(1, -1)}</strong> : parte));
}

function ModeloMensagem({
  atual,
  onSalvo,
  onAuthError,
}: {
  atual: string | null;
  onSalvo: (d: Dados) => void;
  onAuthError: (e: unknown) => boolean;
}) {
  const salvo = atual ?? DEFAULT_MESSAGE_TEMPLATE;
  const [texto, setTexto] = useState(salvo);
  const [msg, setMsg] = useState<Msg>(null);
  const [salvando, setSalvando] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const problema = messageTemplateProblem(texto);
  const mudou = texto !== salvo;
  const padrao = texto === DEFAULT_MESSAGE_TEMPLATE;

  /** Põe o campo onde está o cursor (C85). */
  const inserir = (campo: string) => {
    const el = area.current;
    const pos = el ? el.selectionStart : texto.length;
    const fim = el ? el.selectionEnd : texto.length;
    const novo = `${texto.slice(0, pos)}{${campo}}${texto.slice(fim)}`;
    setTexto(novo);
    setMsg(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(pos + campo.length + 2, pos + campo.length + 2);
    });
  };

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (problema || !mudou) return;
    setSalvando(true);
    setMsg(null);
    try {
      const d = await api.setConfiguracoes({ messageTemplate: padrao ? null : texto });
      onSalvo(d);
      setTexto(d.messageTemplate ?? DEFAULT_MESSAGE_TEMPLATE);
      setMsg({
        ok: true,
        text: padrao ? 'Modelo padrão restaurado.' : 'Modelo salvo. Os próximos pedidos já saem com o texto novo.',
      });
    } catch (err) {
      if (!onAuthError(err)) setMsg({ ok: false, text: erroDe(err) });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form className="card-form config__bloco" onSubmit={salvar}>
      <p className="field__help">
        O texto que chega no WhatsApp da padaria. Os campos entre chaves são preenchidos com os dados de cada pedido;
        os marcados com * não podem sair. Linhas de um campo vazio (como a observação) somem sozinhas.
      </p>
      <div className="msg-modelo">
        <div className="msg-modelo__editor">
          <label htmlFor="modelo-texto" className="msg-modelo__label">
            Modelo
          </label>
          <textarea
            id="modelo-texto"
            ref={area}
            rows={13}
            maxLength={MESSAGE_TEMPLATE_MAX_LENGTH}
            value={texto}
            aria-invalid={problema ? true : undefined}
            onChange={(e) => {
              setTexto(e.target.value);
              setMsg(null);
            }}
          />
          <p className="field__help">Toque num campo para colocá-lo onde está o cursor:</p>
          <div className="msg-modelo__campos">
            {MESSAGE_FIELDS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={texto.includes(`{${f.key}}`) ? 'chip msg-modelo__campo msg-modelo__campo--usado' : 'chip msg-modelo__campo'}
                title={f.label}
                onClick={() => inserir(f.key)}
              >
                {`{${f.key}}`}
                {f.required && ' *'}
              </button>
            ))}
          </div>
        </div>
        <div className="msg-modelo__previa" aria-label="Como fica a mensagem, com um pedido de exemplo">
          <p className="msg-modelo__label">Como fica (pedido de exemplo)</p>
          <div className="whats">
            <pre className="whats__balao">
              {problema ? 'Corrija o modelo para ver a mensagem.' : comNegrito(fillMessageTemplate(texto, SAMPLE_MESSAGE_VALUES))}
            </pre>
          </div>
        </div>
      </div>
      {problema && (
        <p className="field__error" role="alert">
          {problema}
        </p>
      )}
      <Aviso msg={msg} />
      <div className="agenda__actions">
        <button
          type="button"
          className="link"
          disabled={padrao}
          onClick={() => {
            setTexto(DEFAULT_MESSAGE_TEMPLATE);
            setMsg(null);
          }}
        >
          Restaurar o modelo padrão
        </button>
        <button type="submit" className="primary msg-modelo__salvar" disabled={salvando || !mudou || problema !== null}>
          {salvando ? 'Salvando…' : 'Salvar modelo'}
        </button>
      </div>
    </form>
  );
}

// ---------- Lembretes de revisão (RF37; C88) ----------

function Lembretes({
  salvos,
  onSalvo,
  onAuthError,
}: {
  salvos: ReminderDTO[];
  onSalvo: (l: ReminderDTO[]) => void;
  onAuthError: (e: unknown) => boolean;
}) {
  const doSalvo = (l: ReminderDTO[]) =>
    Object.fromEntries(l.map((r) => [r.kind, String(r.everyDays)])) as Record<ReminderKind, string>;
  const [form, setForm] = useState(() => doSalvo(salvos));
  const [msg, setMsg] = useState<Msg>(null);
  const [salvando, setSalvando] = useState(false);
  const aplicar = (l: ReminderDTO[]) => {
    onSalvo(l);
    setForm(doSalvo(l));
  };

  const mudou = REMINDERS.filter((r) => form[r.kind] !== String(salvos.find((s) => s.kind === r.kind)?.everyDays));
  const problemas = REMINDERS.map((r) => ({ r, p: reminderDaysProblem(Number(form[r.kind] || NaN)) })).filter((x) => x.p);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!mudou.length || problemas.length) return;
    setSalvando(true);
    setMsg(null);
    try {
      aplicar(await api.setLembretes(Object.fromEntries(mudou.map((r) => [r.kind, Number(form[r.kind])]))));
      setMsg({ ok: true, text: 'Frequência dos lembretes salva.' });
    } catch (err) {
      if (!onAuthError(err)) setMsg({ ok: false, text: erroDe(err) });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form className="card-form config__bloco" onSubmit={salvar}>
      <p className="field__help">
        Como o site não é ligado ao PDV, o painel vai lembrar de conferir estes itens de tempos em tempos. Os lembretes
        vencidos aparecem no Início do painel.
      </p>
      <div className="lembretes">
        {REMINDERS.map((r) => (
          <div key={r.kind} className="field lembrete">
            <label htmlFor={`lemb-${r.kind}`}>{r.label}</label>
            <span className="lembrete__linha">
              a cada
              <input
                id={`lemb-${r.kind}`}
                type="number"
                inputMode="numeric"
                min={REMINDER_MIN_DAYS}
                max={REMINDER_MAX_DAYS}
                value={form[r.kind]}
                onChange={(e) => {
                  setForm({ ...form, [r.kind]: e.target.value });
                  setMsg(null);
                }}
              />
              dias
            </span>
            <p className="field__help">{r.help}</p>
          </div>
        ))}
      </div>
      {problemas.length > 0 && (
        <p className="field__error" role="alert">
          {problemas[0]!.r.label}: {problemas[0]!.p!.toLowerCase()}.
        </p>
      )}
      <Aviso msg={msg} />
      <button type="submit" className="primary" disabled={salvando || !mudou.length || problemas.length > 0}>
        {salvando ? 'Salvando…' : 'Salvar lembretes'}
      </button>
    </form>
  );
}
