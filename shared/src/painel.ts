// Tipos das respostas da API do painel, usados pelo servidor (que monta) e pelo painel (que lê).
// Antes cada lado tinha a sua cópia, e um campo novo precisava ser escrito duas vezes (G25).

import type { DeliveryConfig, SpecialDate, Until, WeeklySchedule } from './agenda';
import type { SpecialMenu, SpecialMenuState } from './cardapioEspecial';
import type { MenuSection } from './secoes';

export interface PainelStatusDTO {
  ordersPaused: boolean;
  pricesHidden: boolean;
  /** Produtos sem código PDV no produto nem em opção (RN41, cenário C46). */
  pdvMissing: number;
}

export interface ScheduleDTO extends WeeklySchedule {
  id: number;
}

export interface AgendaPainelDTO {
  today: string;
  /** Horário semanal que vale hoje; `null` se nenhum foi cadastrado. */
  current: ScheduleDTO | null;
  /** Mudanças que começam depois de hoje (RF35). */
  upcoming: ScheduleDTO[];
  restrictions: { id: number; weekday: number | null; start: string; end: string; label: string | null }[];
  blockedDates: { date: string; reason: string | null }[];
  /** Com o prazo (RF55) e o que o painel mostra dele: até quando vai e os avisos (RF61). */
  specialDates: (SpecialDate & { closing: string; warnings: string[] })[];
  closedPeriods: { id: number; date: string; start: string; end: string }[];
  config: { minLeadHours: number; windowMonths: number };
  /** Tele-entrega (RF44, RN43, RN44). */
  delivery: DeliveryConfig;
}

export interface CategoriaPainelDTO {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  coverImageUrl: string | null;
  /** Foto larga no topo da aba (RF102); `null` = vale a capa. */
  openingImageUrl: string | null;
  productCount: number;
  /** Os produtos do cardápio, na ordem dele (RF64). */
  productIds: number[];
  /** As seções do cardápio, na ordem do operador, com os produtos de cada uma (RF71). */
  sections: MenuSection[];
  /** Quantos produtos só estão neste cardápio: ao excluí-lo, ficam sem cardápio (RN70). */
  exclusiveCount: number;
  /** Configuração do cardápio especial; `null` = categoria regular. */
  special: SpecialMenu | null;
  /** Situação agora, para o painel mostrar se aparece no site (Agendado, No site, Oculto, Encerrado). */
  specialState: SpecialMenuState | null;
  /** Fim calculado: o prazo da última data de retirada (RF60, C113). */
  specialEnd: Until | null;
  /** O anúncio que o site mostra agora (RN62). */
  specialAnnouncement: string | null;
  /** Avisos do cadastro, como o de começar já encerrado (RF61, C125). */
  specialWarnings: string[];
}

export interface ProdutoListaDTO {
  id: number;
  /** Os cardápios do produto (RF64); vazio = sem cardápio, fora do site. */
  categoryIds: number[];
  /** Posição do produto em cada cardápio dele, pelo id do cardápio (C134). */
  posicoes: Record<number, number>;
  /** Seção do produto em cada cardápio dele, pelo id do cardápio; ausente = sem seção (RF74). */
  secoes: Record<number, number>;
  name: string;
  pdvCode: string | null;
  /** Sem código no produto e em nenhuma opção (RN41). */
  missingPdv: boolean;
  available: boolean;
  /** Preço oculto no site (RF69): a lista marca o produto. */
  priceHidden: boolean;
  imageUrl: string | null;
  saleUnit: string;
}
