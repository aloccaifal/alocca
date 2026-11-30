/**
 * Área 1. Tempo (modelo lógico, seção 1).
 * Semestre, ano letivo do técnico, dias sem aula, turnos e faixas de horário.
 *
 * Fica na migração `regras`, porque o Drizzle não descreve: a restrição de
 * exclusão que impede dois semestres com períodos sobrepostos.
 */
import { sql } from "drizzle-orm"
import { check, date, index, integer, pgTable, smallint, text, time, unique, uniqueIndex } from "drizzle-orm/pg-core"

import { atualizadoEm, criadoEm, id, momento } from "./common"
import { semestreSituacao } from "./enums"

/** Manhã, Tarde e Noite. Tabela fixa, gravada pela migração `carga_inicial`: fica fora do histórico. */
export const turno = pgTable("turno", {
  id: smallint("id").primaryKey(),
  nome: text("nome").notNull().unique(),
  ordem: smallint("ordem").notNull().unique(),
})

/** Período de trabalho (RN01 a RN05). Código no formato 2026.1. */
export const semestre = pgTable(
  "semestre",
  {
    id: id(),
    codigo: text("codigo").notNull().unique(),
    inicio: date("inicio").notNull(),
    fim: date("fim").notNull(),
    situacao: semestreSituacao("situacao").notNull().default("em_preparacao"),
    /** Quando a herança do semestre anterior foi aplicada; nula enquanto não foi. */
    herancaAplicadaEm: momento("heranca_aplicada_em"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("semestre_codigo_check", sql`${t.codigo} ~ '^[0-9]{4}\\.[12]$'`),
    check("semestre_check", sql`${t.fim} > ${t.inicio}`),
    // Um só semestre de trabalho por vez.
    uniqueIndex("semestre_um_de_trabalho").on(sql`(true)`).where(sql`${t.situacao} = 'de_trabalho'`),
  ],
)

/** Ano letivo do técnico: dois semestres seguidos. */
export const anoLetivoTecnico = pgTable(
  "ano_letivo_tecnico",
  {
    id: id(),
    primeiroSemestreId: integer("primeiro_semestre_id")
      .notNull()
      .unique()
      .references(() => semestre.id, { name: "ano_letivo_tecnico_primeiro_semestre_id_fkey" }),
    segundoSemestreId: integer("segundo_semestre_id")
      .notNull()
      .unique()
      .references(() => semestre.id, { name: "ano_letivo_tecnico_segundo_semestre_id_fkey" }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [check("ano_letivo_tecnico_check", sql`${t.primeiroSemestreId} <> ${t.segundoSemestreId}`)],
)

/** Feriado, recesso ou outro dia sem aula do semestre (RN36). */
export const diaSemAula = pgTable(
  "dia_sem_aula",
  {
    id: id(),
    semestreId: integer("semestre_id")
      .notNull()
      .references(() => semestre.id, { name: "dia_sem_aula_semestre_id_fkey", onDelete: "cascade" }),
    data: date("data").notNull(),
    motivo: text("motivo").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [unique("dia_sem_aula_semestre_id_data_key").on(t.semestreId, t.data)],
)

/** Faixa de horário de um turno no semestre, de 1 a 8. */
export const faixaHorario = pgTable(
  "faixa_horario",
  {
    id: id(),
    semestreId: integer("semestre_id")
      .notNull()
      .references(() => semestre.id, { name: "faixa_horario_semestre_id_fkey", onDelete: "cascade" }),
    turnoId: smallint("turno_id")
      .notNull()
      .references(() => turno.id, { name: "faixa_horario_turno_id_fkey" }),
    ordem: smallint("ordem").notNull(),
    inicio: time("inicio").notNull(),
    fim: time("fim").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("faixa_horario_ordem_check", sql`${t.ordem} between 1 and 8`),
    check("faixa_horario_check", sql`${t.fim} > ${t.inicio}`),
    unique("faixa_horario_semestre_id_turno_id_ordem_key").on(t.semestreId, t.turnoId, t.ordem),
    index("faixa_horario_turno_id_idx").on(t.turnoId),
  ],
)

/**
 * Faixa de horário padrão da instituição: o modelo das faixas de cada semestre.
 * O semestre novo copia o padrão; mudar o padrão vale para o semestre de
 * trabalho e o em preparação. Os encerrados guardam as faixas que tinham.
 */
export const faixaPadrao = pgTable(
  "faixa_padrao",
  {
    id: id(),
    turnoId: smallint("turno_id")
      .notNull()
      .references(() => turno.id, { name: "faixa_padrao_turno_id_fkey" }),
    ordem: smallint("ordem").notNull(),
    inicio: time("inicio").notNull(),
    fim: time("fim").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("faixa_padrao_ordem_check", sql`${t.ordem} between 1 and 8`),
    check("faixa_padrao_check", sql`${t.fim} > ${t.inicio}`),
    unique("faixa_padrao_turno_id_ordem_key").on(t.turnoId, t.ordem),
  ],
)

export type Turno = typeof turno.$inferSelect
export type NovoTurno = typeof turno.$inferInsert
export type Semestre = typeof semestre.$inferSelect
export type NovoSemestre = typeof semestre.$inferInsert
export type AnoLetivoTecnico = typeof anoLetivoTecnico.$inferSelect
export type NovoAnoLetivoTecnico = typeof anoLetivoTecnico.$inferInsert
export type FaixaPadrao = typeof faixaPadrao.$inferSelect
export type NovaFaixaPadrao = typeof faixaPadrao.$inferInsert
export type DiaSemAula = typeof diaSemAula.$inferSelect
export type NovoDiaSemAula = typeof diaSemAula.$inferInsert
export type FaixaHorario = typeof faixaHorario.$inferSelect
export type NovaFaixaHorario = typeof faixaHorario.$inferInsert
