/**
 * Contratos do histórico de alterações (UC47, UC50; RF124, RNF013).
 *
 * O gatilho `registrar_historico` grava uma linha por inclusão, alteração ou
 * exclusão nas tabelas abaixo. Cada uma pertence a uma área: quem consulta a
 * área vê o histórico dos registros dela (UC47); a Administração vê tudo (UC50).
 */
import { acaoHistorico } from "@aloca/database/schema"
import { z } from "zod"

import type { Area } from "./access"
import { data, id, paginacao } from "./common"

/** Tabela com histórico, a área dela e o nome do registro na tela. */
export const ENTIDADES = {
  usuario: { area: "administracao", rotulo: "Usuário" },
  papel: { area: "administracao", rotulo: "Papel" },
  permissao: { area: "administracao", rotulo: "Permissão" },
  usuario_papel: { area: "administracao", rotulo: "Papel do usuário" },
  semestre: { area: "semestres", rotulo: "Semestre" },
  ano_letivo_tecnico: { area: "semestres", rotulo: "Ano letivo do técnico" },
  dia_sem_aula: { area: "semestres", rotulo: "Dia sem aula" },
  faixa_horario: { area: "cadastros", rotulo: "Faixa de horário" },
  bloco: { area: "cadastros", rotulo: "Bloco" },
  sala: { area: "cadastros", rotulo: "Sala" },
  indisponibilidade_sala: { area: "cadastros", rotulo: "Indisponibilidade da sala" },
  curso: { area: "cadastros", rotulo: "Curso" },
  disciplina_fora_da_sala: { area: "cadastros", rotulo: "Disciplina fora da sala" },
  item_vistoria: { area: "vistoria", rotulo: "Item de vistoria" },
  vistoria: { area: "vistoria", rotulo: "Vistoria" },
  item_vistoriado: { area: "vistoria", rotulo: "Item vistoriado" },
  disciplina: { area: "horario_oficial", rotulo: "Disciplina" },
  docente: { area: "horario_oficial", rotulo: "Docente" },
  versao_horario: { area: "horario_oficial", rotulo: "Versão do horário" },
  turma: { area: "alocacao", rotulo: "Turma" },
  disciplina_turma: { area: "alocacao", rotulo: "Disciplina da turma" },
  disciplina_turma_docente: { area: "alocacao", rotulo: "Docente da disciplina" },
  aula: { area: "alocacao", rotulo: "Aula" },
  aula_faixa: { area: "alocacao", rotulo: "Faixa da aula" },
  aula_docente: { area: "alocacao", rotulo: "Docente da aula" },
  alocacao: { area: "alocacao", rotulo: "Alocação" },
  uso_fixo: { area: "alocacao", rotulo: "Uso fixo" },
  destinacao: { area: "alocacao", rotulo: "Destinação" },
  reserva_recorrente: { area: "disponibilidade_e_reservas", rotulo: "Série de reservas" },
  reserva: { area: "disponibilidade_e_reservas", rotulo: "Reserva" },
  reserva_faixa: { area: "disponibilidade_e_reservas", rotulo: "Faixa da reserva" },
  eventualidade: { area: "disponibilidade_e_reservas", rotulo: "Eventualidade" },
  eventualidade_ocorrencia: { area: "disponibilidade_e_reservas", rotulo: "Ocorrência da eventualidade" },
  eventualidade_faixa_destino: { area: "disponibilidade_e_reservas", rotulo: "Faixa de destino" },
  versao_mapa: { area: "mapa_de_salas", rotulo: "Versão do mapa" },
  versao_mapa_item: { area: "mapa_de_salas", rotulo: "Item do mapa" },
} as const satisfies Record<string, { area: Area; rotulo: string }>

export type Entidade = keyof typeof ENTIDADES
export const entidade = z.enum(Object.keys(ENTIDADES) as [Entidade, ...Entidade[]])

export const ACOES = acaoHistorico.enumValues
export type Acao = (typeof ACOES)[number]
export const acao = z.enum(ACOES)

export const ROTULO_DA_ACAO: Readonly<Record<Acao, string>> = {
  inclusao: "Inclusão",
  alteracao: "Alteração",
  exclusao: "Exclusão",
}

/** Filtros do histórico completo (UC50, RF124). O período conta os dias inteiros, no fuso do campus. */
export const historico = paginacao
  .extend({
    usuarioId: id.optional(),
    entidade: entidade.optional(),
    acao: acao.optional(),
    /** Busca por um registro: a chave dele, como aparece no histórico. */
    registroId: z.string().trim().min(1).optional(),
    de: data.optional(),
    ate: data.optional(),
  })
  .refine((f) => !f.de || !f.ate || f.de <= f.ate, { message: "O fim vem depois do início.", path: ["ate"] })
export type FiltrosDoHistorico = z.input<typeof historico>

/** Histórico de um registro (UC47). */
export const historicoDoRegistro = paginacao.extend({
  entidade,
  registroId: z.string().trim().min(1),
})
export type HistoricoDoRegistro = z.input<typeof historicoDoRegistro>

export interface CampoAlterado {
  /** O nome da coluna no banco, como o gatilho gravou. */
  campo: string
  antes: unknown
  depois: unknown
  /** O nome do campo na tela, como "Nome no horário" ou "Sala". */
  rotulo: string
  /** Os valores como a tela mostra: o id da sala vira o código, a data vira dd/mm/aaaa, o vazio vira "vazio". */
  antesTexto: string
  depoisTexto: string
}

export interface EntradaDoHistorico {
  id: number
  /** Momento da alteração, em ISO 8601 com fuso. */
  em: string
  usuario: { id: number; nome: string }
  acao: Acao
  entidade: string
  /** Nome do tipo de registro na tela, como "Sala". */
  rotulo: string
  registroId: string
  /** Como reconhecer o registro na tela: o código da sala, o nome da turma; sem nome conhecido, o id. */
  identificacao: string
  /** Na inclusão e na exclusão, todos os campos; na alteração, só os que mudaram. */
  campos: CampoAlterado[]
  detalhe: string | null
}
