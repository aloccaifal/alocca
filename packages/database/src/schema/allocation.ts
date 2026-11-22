/**
 * Área 4. Alocação e usos do semestre (modelo lógico, seção 4).
 * Alocação das aulas, vigências da sala de referência, usos fixos, destinações
 * e a configuração do sistema.
 *
 * A interface atribui a sala à turma, mas a alocação é gravada por aula, com
 * vigência, para guardar as mudanças no semestre.
 *
 * Fica na migração `regras`, porque o Drizzle não descreve: a restrição de
 * exclusão que impede a mesma aula na mesma sala em vigências sobrepostas (RN23).
 */
import { sql } from "drizzle-orm"
import { boolean, check, date, index, integer, numeric, pgTable, smallint, text, unique } from "drizzle-orm/pg-core"

import { usuario } from "./access"
import { aula, curso, turma } from "./academic"
import { sala } from "./campus"
import { atualizadoEm, criadoEm, id, momento } from "./common"
import { origemSala } from "./enums"
import { semestre, turno } from "./time"

/** Sala de uma aula durante uma vigência. Confirmada por um usuário (RN18). */
export const alocacao = pgTable(
  "alocacao",
  {
    id: id(),
    aulaId: integer("aula_id")
      .notNull()
      .references(() => aula.id, { name: "alocacao_aula_id_fkey", onDelete: "cascade" }),
    salaId: integer("sala_id")
      .notNull()
      .references(() => sala.id, { name: "alocacao_sala_id_fkey" }),
    origem: origemSala("origem").notNull(),
    vigenteDesde: date("vigente_desde").notNull(),
    vigenteAte: date("vigente_ate"),
    confirmadaPor: integer("confirmada_por")
      .notNull()
      .references(() => usuario.id, { name: "alocacao_confirmada_por_fkey" }),
    confirmadaEm: momento("confirmada_em").notNull().defaultNow(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("alocacao_check", sql`${t.vigenteAte} is null or ${t.vigenteAte} >= ${t.vigenteDesde}`),
    index("alocacao_sala_id_vigente_desde_idx").on(t.salaId, t.vigenteDesde),
    index("alocacao_confirmada_por_idx").on(t.confirmadaPor),
  ],
)

/**
 * Sala de referência da turma em cada vigência (RN23). A troca a partir de uma
 * data encerra a vigência anterior na véspera; `turma.sala_referencia_id` guarda
 * a sala da vigência mais recente. A aula gravada depois recebe, em cada data, a
 * sala que valia nela.
 *
 * Fica na migração `regras_sala_referencia`: a restrição de exclusão que impede
 * duas vigências sobrepostas na mesma turma.
 */
export const turmaSalaReferencia = pgTable(
  "turma_sala_referencia",
  {
    id: id(),
    turmaId: integer("turma_id")
      .notNull()
      .references(() => turma.id, { name: "turma_sala_referencia_turma_id_fkey", onDelete: "cascade" }),
    salaId: integer("sala_id")
      .notNull()
      .references(() => sala.id, { name: "turma_sala_referencia_sala_id_fkey" }),
    vigenteDesde: date("vigente_desde").notNull(),
    vigenteAte: date("vigente_ate"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("turma_sala_referencia_check", sql`${t.vigenteAte} is null or ${t.vigenteAte} >= ${t.vigenteDesde}`),
    index("turma_sala_referencia_sala_id_idx").on(t.salaId),
  ],
)

/** Atividade que ocupa a sala no turno o semestre todo, em todas as faixas (RN33). */
export const usoFixo = pgTable(
  "uso_fixo",
  {
    id: id(),
    semestreId: integer("semestre_id")
      .notNull()
      .references(() => semestre.id, { name: "uso_fixo_semestre_id_fkey" }),
    salaId: integer("sala_id")
      .notNull()
      .references(() => sala.id, { name: "uso_fixo_sala_id_fkey" }),
    turnoId: smallint("turno_id")
      .notNull()
      .references(() => turno.id, { name: "uso_fixo_turno_id_fkey" }),
    atividade: text("atividade").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    unique("uso_fixo_semestre_id_sala_id_turno_id_key").on(t.semestreId, t.salaId, t.turnoId),
    index("uso_fixo_sala_id_idx").on(t.salaId),
    index("uso_fixo_turno_id_idx").on(t.turnoId),
  ],
)

/** Curso a que a sala se destina no turno, no semestre. */
export const destinacao = pgTable(
  "destinacao",
  {
    id: id(),
    semestreId: integer("semestre_id")
      .notNull()
      .references(() => semestre.id, { name: "destinacao_semestre_id_fkey" }),
    salaId: integer("sala_id")
      .notNull()
      .references(() => sala.id, { name: "destinacao_sala_id_fkey" }),
    turnoId: smallint("turno_id")
      .notNull()
      .references(() => turno.id, { name: "destinacao_turno_id_fkey" }),
    cursoId: integer("curso_id")
      .notNull()
      .references(() => curso.id, { name: "destinacao_curso_id_fkey" }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    unique("destinacao_semestre_id_sala_id_turno_id_key").on(t.semestreId, t.salaId, t.turnoId),
    index("destinacao_sala_id_idx").on(t.salaId),
    index("destinacao_turno_id_idx").on(t.turnoId),
    index("destinacao_curso_id_idx").on(t.cursoId),
  ],
)

/**
 * Configuração do sistema, numa linha só (o id é sempre `true`), gravada pela
 * migração `carga_inicial`. Fica fora do histórico.
 */
export const configuracao = pgTable(
  "configuracao",
  {
    id: boolean("id").primaryKey().default(true),
    /** Percentual da capacidade abaixo do qual a alocação tem sobra de cadeiras (RF052, RN26). De 0,10 a 0,90. */
    limiteSobraCadeiras: numeric("limite_sobra_cadeiras", { mode: "number", precision: 3, scale: 2 })
      .notNull()
      .default(sql`0.50`),
  },
  (t) => [
    check("configuracao_id_check", sql`${t.id}`),
    check("configuracao_limite_sobra_cadeiras_check", sql`${t.limiteSobraCadeiras} between 0.10 and 0.90`),
  ],
)

export type Alocacao = typeof alocacao.$inferSelect
export type NovaAlocacao = typeof alocacao.$inferInsert
export type UsoFixo = typeof usoFixo.$inferSelect
export type NovoUsoFixo = typeof usoFixo.$inferInsert
export type Destinacao = typeof destinacao.$inferSelect
export type NovaDestinacao = typeof destinacao.$inferInsert
export type Configuracao = typeof configuracao.$inferSelect
