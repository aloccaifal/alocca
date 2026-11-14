/**
 * Área 6. Agenda acadêmica: eventualidades (modelo lógico, seção 6).
 * Mudanças na agenda acadêmica numa data, sem alterar o horário nem a
 * alocação (RF119, RN51): turma fora, aula que não ocorre, troca de sala na
 * data e remanejamento de aula.
 *
 * `eventualidade_ocorrencia` copia aula, data e situação da eventualidade pela
 * chave estrangeira composta com `on update cascade` (B7). Assim, o índice
 * único parcial `eventualidade_uma_ativa` garante uma eventualidade ativa por
 * ocorrência (RN54) sem gatilho.
 */
import { sql } from "drizzle-orm"
import { check, date, foreignKey, index, integer, pgTable, primaryKey, smallint, text, unique, uniqueIndex } from "drizzle-orm/pg-core"

import { usuario } from "./acesso"
import { disciplinaTurma, turma } from "./academica"
import { sala } from "./campus"
import { atualizadoEm, criadoEm, id, momento } from "./comum"
import { eventualidadeSituacao, eventualidadeTipo } from "./enums"
import { faixaHorario, semestre, turno } from "./tempo"

/**
 * Eventualidade, uma tabela para os quatro tipos. As colunas obrigatórias de
 * cada tipo são conferidas pelo `check` `eventualidade_check1`.
 */
export const eventualidade = pgTable(
  "eventualidade",
  {
    id: id(),
    semestreId: integer("semestre_id")
      .notNull()
      .references(() => semestre.id, { name: "eventualidade_semestre_id_fkey" }),
    tipo: eventualidadeTipo("tipo").notNull(),
    situacao: eventualidadeSituacao("situacao").notNull().default("ativa"),
    motivo: text("motivo").notNull(),
    /** Data original da ocorrência ou da turma fora. */
    data: date("data").notNull(),
    /** Aula alterada. Obrigatória em todos os tipos menos `turma_fora`. */
    disciplinaTurmaId: integer("disciplina_turma_id").references(() => disciplinaTurma.id, {
      name: "eventualidade_disciplina_turma_id_fkey",
    }),
    /** Só em `turma_fora` (decisão 15), como `turno_id`. */
    turmaId: integer("turma_id").references(() => turma.id, { name: "eventualidade_turma_id_fkey" }),
    turnoId: smallint("turno_id").references(() => turno.id, { name: "eventualidade_turno_id_fkey" }),
    /** Obrigatória em `troca_na_data` e `remanejamento`. */
    salaDestinoId: integer("sala_destino_id").references(() => sala.id, {
      name: "eventualidade_sala_destino_id_fkey",
    }),
    /** Obrigatória só em `remanejamento`. */
    dataDestino: date("data_destino"),
    registradaEm: momento("registrada_em").notNull().defaultNow(),
    registradaPor: integer("registrada_por")
      .notNull()
      .references(() => usuario.id, { name: "eventualidade_registrada_por_fkey" }),
    desfeitaEm: momento("desfeita_em"),
    desfeitaPor: integer("desfeita_por").references(() => usuario.id, { name: "eventualidade_desfeita_por_fkey" }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    // Alvo da chave composta de eventualidade_ocorrencia (B7).
    unique("eventualidade_id_disciplina_turma_id_data_situacao_key").on(t.id, t.disciplinaTurmaId, t.data, t.situacao),
    // RN55: a eventualidade desfeita tem momento e autor.
    check(
      "eventualidade_check",
      sql`(${t.situacao} = 'desfeita') = (${t.desfeitaEm} is not null and ${t.desfeitaPor} is not null)`,
    ),
    check(
      "eventualidade_check1",
      sql`case ${t.tipo}
    when 'turma_fora'      then ${t.turmaId} is not null and ${t.turnoId} is not null and ${t.disciplinaTurmaId} is null
                                and ${t.salaDestinoId} is null and ${t.dataDestino} is null
    when 'aula_nao_ocorre' then ${t.disciplinaTurmaId} is not null and ${t.turmaId} is null and ${t.turnoId} is null
                                and ${t.salaDestinoId} is null and ${t.dataDestino} is null
    when 'troca_na_data'   then ${t.disciplinaTurmaId} is not null and ${t.turmaId} is null and ${t.turnoId} is null
                                and ${t.salaDestinoId} is not null and ${t.dataDestino} is null
    when 'remanejamento'   then ${t.disciplinaTurmaId} is not null and ${t.turmaId} is null and ${t.turnoId} is null
                                and ${t.salaDestinoId} is not null and ${t.dataDestino} is not null
  end`,
    ),
    // Uma turma fora ativa por turma, data e turno.
    uniqueIndex("turma_fora_uma_ativa")
      .on(t.turmaId, t.data, t.turnoId)
      .where(sql`${t.tipo} = 'turma_fora' and ${t.situacao} = 'ativa'`),
    index("eventualidade_semestre_id_data_idx").on(t.semestreId, t.data),
    index("eventualidade_sala_destino_id_data_destino_idx").on(t.salaDestinoId, t.dataDestino),
    index("eventualidade_disciplina_turma_id_idx").on(t.disciplinaTurmaId),
    index("eventualidade_turma_id_idx").on(t.turmaId),
    index("eventualidade_registrada_por_idx").on(t.registradaPor),
    index("eventualidade_desfeita_por_idx").on(t.desfeitaPor),
  ],
)

/**
 * Ocorrências alteradas pela eventualidade: a mesma aula, na mesma data, em uma
 * ou mais faixas (RN53). A ocorrência é disciplina da turma, data e faixa (B9).
 */
export const eventualidadeOcorrencia = pgTable(
  "eventualidade_ocorrencia",
  {
    eventualidadeId: integer("eventualidade_id").notNull(),
    /** Faixa original da ocorrência. */
    faixaHorarioId: integer("faixa_horario_id")
      .notNull()
      .references(() => faixaHorario.id, { name: "eventualidade_ocorrencia_faixa_horario_id_fkey" }),
    /** Cópia de `eventualidade.disciplina_turma_id`, mantida pela chave composta. */
    disciplinaTurmaId: integer("disciplina_turma_id").notNull(),
    /** Cópia de `eventualidade.data`. */
    data: date("data").notNull(),
    /** Cópia de `eventualidade.situacao`. */
    situacao: eventualidadeSituacao("situacao").notNull(),
  },
  (t) => [
    primaryKey({ name: "eventualidade_ocorrencia_pkey", columns: [t.eventualidadeId, t.faixaHorarioId] }),
    foreignKey({
      // Nome cortado em 63 caracteres, como o PostgreSQL faz.
      name: "eventualidade_ocorrencia_eventualidade_id_disciplina_turma_fkey",
      columns: [t.eventualidadeId, t.disciplinaTurmaId, t.data, t.situacao],
      foreignColumns: [eventualidade.id, eventualidade.disciplinaTurmaId, eventualidade.data, eventualidade.situacao],
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    // RN54: uma eventualidade ativa por ocorrência.
    uniqueIndex("eventualidade_uma_ativa")
      .on(t.disciplinaTurmaId, t.data, t.faixaHorarioId)
      .where(sql`${t.situacao} = 'ativa'`),
    index("eventualidade_ocorrencia_faixa_horario_id_idx").on(t.faixaHorarioId),
  ],
)

/**
 * Faixas de destino do remanejamento de aula (RF121). Só eventualidade do tipo
 * `remanejamento`, conferido na aplicação.
 */
export const eventualidadeFaixaDestino = pgTable(
  "eventualidade_faixa_destino",
  {
    eventualidadeId: integer("eventualidade_id")
      .notNull()
      .references(() => eventualidade.id, {
        name: "eventualidade_faixa_destino_eventualidade_id_fkey",
        onDelete: "cascade",
      }),
    faixaHorarioId: integer("faixa_horario_id")
      .notNull()
      .references(() => faixaHorario.id, { name: "eventualidade_faixa_destino_faixa_horario_id_fkey" }),
  },
  (t) => [
    primaryKey({ name: "eventualidade_faixa_destino_pkey", columns: [t.eventualidadeId, t.faixaHorarioId] }),
    index("eventualidade_faixa_destino_faixa_horario_id_idx").on(t.faixaHorarioId),
  ],
)

export type Eventualidade = typeof eventualidade.$inferSelect
export type NovaEventualidade = typeof eventualidade.$inferInsert
export type EventualidadeOcorrencia = typeof eventualidadeOcorrencia.$inferSelect
export type NovaEventualidadeOcorrencia = typeof eventualidadeOcorrencia.$inferInsert
export type EventualidadeFaixaDestino = typeof eventualidadeFaixaDestino.$inferSelect
export type NovaEventualidadeFaixaDestino = typeof eventualidadeFaixaDestino.$inferInsert
