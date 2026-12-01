import type { AvisosDTO } from '@vanellis/shared';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, type Sessao } from './api';
import { Agenda } from './Agenda';
import { Aparencia } from './Aparencia';
import { Avisos } from './Avisos';
import { BuscaPainel } from './BuscaPainel';
import { Configuracoes } from './Configuracoes';
import { Contas } from './Contas';
import { Inicio } from './Inicio';
import { Login } from './Login';
import { Precos } from './Precos';
import { Produtos } from './Produtos';
import { podeSair } from './saida';
import { barraRecolhida, guardarBarra } from './tema';

type Tela = 'inicio' | 'avisos' | 'produtos' | 'precos' | 'agenda' | 'configuracoes' | 'contas';

interface SubItem {
  nome: string;
  href: string;
  soAdmin?: boolean;
}
interface Secao {
  id: 'inicio' | 'avisos' | 'produtos' | 'agenda' | 'configuracoes';
  nome: string;
  href: string;
  icone: ReactNode;
  itens?: SubItem[];
}

const Icone = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// Barra lateral (RF79): as telas e, dentro de cada uma, as configurações específicas.
const SECOES: Secao[] = [
  {
    id: 'inicio',
    nome: 'Início',
    href: '#inicio',
    icone: <Icone d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  },
  {
    id: 'avisos',
    nome: 'Avisos',
    href: '#avisos',
    icone: <Icone d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />,
  },
  {
    id: 'produtos',
    nome: 'Produtos',
    href: '#produtos',
    icone: <Icone d="M3 7l9-4 9 4-9 4-9-4zm0 0v10l9 4 9-4V7M12 11v10" />,
    itens: [
      { nome: 'Lista de produtos', href: '#produtos' },
      { nome: 'Categorias', href: '#categorias' },
      { nome: 'Novo produto', href: '#produto/novo' },
      { nome: 'Preços', href: '#precos' },
    ],
  },
  {
    id: 'agenda',
    nome: 'Agenda',
    href: '#agenda',
    icone: <Icone d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
    itens: [
      { nome: 'Horário em vigor', href: '#agenda/horario' },
      { nome: 'Próximas mudanças', href: '#agenda/mudancas' },
      { nome: 'Datas sem retirada', href: '#agenda/bloqueadas' },
      { nome: 'Datas especiais', href: '#agenda/especiais' },
      { nome: 'Horários lotados', href: '#agenda/lotados' },
      { nome: 'Restrições de retirada', href: '#agenda/restricoes' },
      { nome: 'Antecedência e prazo', href: '#agenda/regras' },
      { nome: 'Tele-entrega', href: '#agenda/entrega' },
    ],
  },
  {
    id: 'configuracoes',
    nome: 'Configurações',
    href: '#configuracoes',
    icone: (
      <Icone d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    ),
    itens: [
      { nome: 'Contatos e localização', href: '#configuracoes' },
      { nome: 'Mensagem do pedido', href: '#configuracoes/mensagem' },
      { nome: 'Lembretes de revisão', href: '#configuracoes/lembretes' },
      { nome: 'Contas', href: '#contas', soAdmin: true },
    ],
  },
];

/** Tela pelo endereço: '#agenda/especiais' → agenda; '#categorias' e '#produto/12' → produtos. */
function telaDoEndereco(): Tela {
  const h = window.location.hash.slice(1);
  const base = h.split('/')[0];
  if (base === 'produto' || base === 'categorias' || base === 'produtos-sem-pdv') return 'produtos';
  if (['inicio', 'avisos', 'produtos', 'precos', 'agenda', 'configuracoes', 'contas'].includes(base!)) return base as Tela;
  return 'inicio';
}

/**
 * Na Agenda e em Configurações, os itens da barra lateral ('#agenda/especiais') só rolam a mesma
 * tela até a seção: nada se perde, então não há o que perguntar.
 */
function mesmaTelaComSecoes(de: string, para: string): boolean {
  const base = (h: string) => h.slice(1).split('/')[0];
  return base(de) === base(para) && (base(para) === 'agenda' || base(para) === 'configuracoes');
}

/** Grupos da barra lateral, cada um com título (RF79). */
const GRUPOS: { id: string; nome: string; secoes: Secao['id'][] }[] = [
  { id: 'geral', nome: 'Geral', secoes: ['inicio', 'avisos'] },
  { id: 'loja', nome: 'Loja', secoes: ['produtos', 'agenda'] },
  { id: 'sistema', nome: 'Sistema', secoes: ['configuracoes'] },
];

const secaoDaTela = (t: Tela): Secao['id'] => (t === 'contas' ? 'configuracoes' : t === 'precos' ? 'produtos' : t);

/** De quanto em quanto tempo os avisos são conferidos com a tela parada. */
const AVISOS_MS = 60_000;

/**
 * Nome do item Avisos para leitores de tela (RN90): o número de avisos e, em vermelho, o
 * problema de sistema (RN71, RN72). É o que o sino do topo dizia.
 */
function nomeDosAvisos(dados: AvisosDTO | null): string {
  const total = dados?.sino.total ?? 0;
  if (total === 0) return 'Avisos: nenhum';
  return `Avisos: ${total}${dados?.sino.vermelho ? ', há problema de sistema' : ''}`;
}

// Painel do operador. Sem sessão, mostra o login (cenário C4).
export function PainelApp() {
  const [sessao, setSessao] = useState<Sessao | null | undefined>(undefined);
  const [tela, setTela] = useState<Tela>(telaDoEndereco);
  const [hash, setHash] = useState(window.location.hash);
  const [menuAberto, setMenuAberto] = useState(false);
  // Barra recolhida no computador (RF80, RN91): guardada no aparelho; espiando = aberta por cima.
  const [recolhida, setRecolhida] = useState(barraRecolhida);
  const [espiando, setEspiando] = useState(false);
  const mudarRecolhida = (r: boolean) => {
    setRecolhida(r);
    guardarBarra(r);
  };
  const [avisos, setAvisos] = useState<AvisosDTO | null>(null);
  const hashAnterior = useRef(window.location.hash);

  useEffect(() => {
    api
      .sessao()
      .then(setSessao)
      .catch(() => setSessao(null));
    const onHash = () => {
      // C65: com alterações não salvas, pergunta antes de trocar de tela; se o operador
      // ficar, o endereço volta sem recarregar nada.
      const de = hashAnterior.current;
      const para = window.location.hash;
      if (para !== de && !mesmaTelaComSecoes(de, para) && !podeSair()) {
        history.replaceState(null, '', hashAnterior.current || window.location.pathname);
        return;
      }
      hashAnterior.current = window.location.hash;
      // A outra tela pode ter mudado algo que gera aviso (PDV, cardápio especial): os avisos são conferidos.
      api
        .avisos()
        .then(setAvisos)
        .catch(() => undefined);
      setTela(telaDoEndereco());
      setHash(window.location.hash);
      setMenuAberto(false);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  /** Sessão encerrada no servidor (senha trocada, expirou): volta ao login. */
  const onAuthError = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) {
      setSessao(null);
      return true;
    }
    return false;
  }, []);

  /** Os avisos valem para o item Avisos e para as telas Início e Avisos; recarregados a cada troca de tela. */
  const recarregarAvisos = useCallback(async () => {
    try {
      setAvisos(await api.avisos());
    } catch (e) {
      // Sem os avisos o painel continua funcionando; a sessão encerrada volta ao login.
      onAuthError(e);
    }
  }, [onAuthError]);

  const logado = !!sessao;
  useEffect(() => {
    if (!logado) return;
    const carregar = () =>
      api
        .avisos()
        .then(setAvisos)
        .catch((e: unknown) => onAuthError(e));
    void carregar();
    const timer = setInterval(() => void carregar(), AVISOS_MS);
    return () => clearInterval(timer);
  }, [logado, onAuthError]);

  const sair = async () => {
    if (!podeSair()) return;
    await api.logout().catch(() => undefined);
    setSessao(null);
    window.location.replace('#');
  };

  if (sessao === undefined) return <p className="status">Carregando…</p>;
  if (sessao === null) return <Login onLogin={setSessao} />;

  const admin = sessao.papel === 'admin';
  const atual: Tela = tela === 'contas' && !admin ? 'inicio' : tela;
  const secaoAtual = secaoDaTela(atual);
  const subAtivo = (href: string) =>
    hash === href ||
    (href === '#produtos' && (hash === '#produtos-sem-pdv' || hash === '')) ||
    (hash === '' && href === '#inicio');

  const totalAvisos = avisos?.sino.total ?? 0;
  const renderSecao = (s: Secao) => {
    const ativa = s.id === secaoAtual;
    const itens = (s.itens ?? []).filter((i) => !i.soAdmin || admin);
    const ehAvisos = s.id === 'avisos';
    return (
      <li key={s.id} className={ativa ? 'sidebar__sec sidebar__sec--on' : 'sidebar__sec'}>
        <a
          href={s.href}
          className="sidebar__link"
          aria-current={ativa && !itens.length ? 'page' : undefined}
          aria-label={ehAvisos ? nomeDosAvisos(avisos) : undefined}
        >
          {s.icone}
          <span className="sidebar__nome">{s.nome}</span>
          {ehAvisos && totalAvisos > 0 && (
            <span className={avisos?.sino.vermelho ? 'sidebar__contador sidebar__contador--vermelho' : 'sidebar__contador'}>
              {totalAvisos}
            </span>
          )}
        </a>
        {ativa && itens.length > 0 && (
          <ul className="sidebar__sub">
            {itens.map((i) => (
              <li key={i.href}>
                <a
                  href={i.href}
                  className={subAtivo(i.href) ? 'sidebar__item sidebar__item--on' : 'sidebar__item'}
                  aria-current={subAtivo(i.href) ? 'page' : undefined}
                >
                  {i.nome}
                </a>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div className={recolhida ? 'painel painel--recolhida' : 'painel'}>
      {menuAberto && <div className="painel__scrim" onClick={() => setMenuAberto(false)} aria-hidden="true" />}
      <nav
        id="painel-menu"
        className={[
          'sidebar',
          menuAberto && 'sidebar--open',
          recolhida && (espiando ? 'sidebar--espiada' : 'sidebar--rail'),
        ]
          .filter(Boolean)
          .join(' ')}
        aria-label="Menu do painel"
        onMouseEnter={() => setEspiando(true)}
        onMouseLeave={() => setEspiando(false)}
        onFocus={() => setEspiando(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setEspiando(false);
        }}
      >
        <div className="sidebar__marca">
          <Icone d="M4 5h16v14H4zM4 9h16M9 9v10" />
          <h1>Painel</h1>
          <button
            type="button"
            className="sidebar__recolher"
            aria-label={recolhida ? 'Fixar barra lateral aberta' : 'Recolher barra lateral'}
            title={recolhida ? 'Fixar barra lateral aberta' : 'Recolher barra lateral'}
            onClick={(e) => {
              mudarRecolhida(!recolhida);
              // Recolhida pela seta, a barra fecha já, mesmo com o foco ainda no botão.
              if (!recolhida) {
                e.currentTarget.blur();
                setEspiando(false);
              }
            }}
          >
            <Icone d={recolhida ? 'M10 6l6 6-6 6' : 'M14 6l-6 6 6 6'} />
          </button>
        </div>
        {GRUPOS.map((g) => (
          <div key={g.id} className="sidebar__grupo" role="group" aria-labelledby={`grupo-${g.id}`}>
            <p className="sidebar__titulo" id={`grupo-${g.id}`}>
              {g.nome}
            </p>
            <ul>
              {g.secoes.map((id) => renderSecao(SECOES.find((s) => s.id === id)!))}
              {/* O cardápio do site numa nova aba, sem perder o painel (RF83). */}
              {g.id === 'geral' && (
                <li className="sidebar__sec">
                  <a
                    href="/"
                    target="_blank"
                    rel="noopener"
                    className="sidebar__link"
                    aria-label="Ver cardápio, abre em nova aba"
                  >
                    <Icone d="M4 10l1.5-5h13L20 10M4 10v10h16V10M4 10h16M9 20v-5h6v5" />
                    <span className="sidebar__nome">Ver cardápio</span>
                    <span className="sidebar__externo">
                      <Icone d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
                    </span>
                  </a>
                </li>
              )}
            </ul>
          </div>
        ))}
        <div className="sidebar__fim">
          <Aparencia />
          <div className="sidebar__sessao" role="group" aria-label="Sessão">
            <span className="sidebar__usuario">{sessao.usuario}</span>
            <span className="sidebar__papel">{admin ? 'Superusuário' : 'Operador'}</span>
            <button type="button" className="sidebar__sair" onClick={sair}>
              <Icone d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10" />
              <span className="sidebar__sair-texto">Sair</span>
            </button>
          </div>
        </div>
      </nav>

      <div className="painel__coluna">
        <header className="painel__topo">
          <button
            type="button"
            className="painel__burger"
            aria-label={`${menuAberto ? 'Fechar menu' : 'Abrir menu'}${totalAvisos > 0 ? ', há avisos' : ''}`}
            aria-expanded={menuAberto}
            aria-controls="painel-menu"
            onClick={() => setMenuAberto((v) => !v)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                d={menuAberto ? 'M6 6l12 12M18 6L6 18' : 'M3 6h18M3 12h18M3 18h18'}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            {totalAvisos > 0 && <span className="painel__ponto" aria-hidden="true" />}
          </button>
          <BuscaPainel admin={admin} />
        </header>

        <div className="painel__main">
          {atual === 'inicio' && <Inicio avisos={avisos} onMudou={recarregarAvisos} onAuthError={onAuthError} />}
          {atual === 'avisos' && (
            <Avisos dados={avisos} onAtualizar={setAvisos} onRecarregar={recarregarAvisos} onAuthError={onAuthError} />
          )}
          {atual === 'produtos' && <Produtos onAuthError={onAuthError} />}
          {atual === 'precos' && <Precos onAuthError={onAuthError} />}
          {atual === 'agenda' && <Agenda onAuthError={onAuthError} />}
          {atual === 'configuracoes' && <Configuracoes papel={sessao.papel} onAuthError={onAuthError} />}
          {atual === 'contas' && <Contas onAuthError={onAuthError} />}
        </div>
      </div>
    </div>
  );
}
