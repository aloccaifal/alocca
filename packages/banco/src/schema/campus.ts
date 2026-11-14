/**
 * Área 3. Campus e vistoria (modelo lógico, seção 3).
 * Blocos, salas, indisponibilidades, itens de vistoria e vistorias.
 *
 * Fica na migração `regras`, porque o Drizzle não descreve: a restrição de
 * exclusão que impede duas indisponibilidades sobrepostas na mesma sala (RN12)
 * e as visões de capacidade e de defeitos (ver `visoes.ts`).
 */
import { sql } from "drizzle-orm"
import { boolean, check, date, index, integer, pgTable, primaryKey, smallint, text, unique, uniqueIndex } from "drizzle-orm/pg-core"

import { atualizadoEm, criadoEm, id, momento } from "./comum"
import { salaSituacao, salaTipo, vistoriaSituacao } from "./enums"
import { semestre } from "./tempo"

/** Bloco do campus. Sigla em maiúsculas. */
export const bloco = pgTable(
  "bloco",
  {
    id: id(),
    sigla: text("sigla").notNull().unique(),
    nome: text("nome").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [check("bloco_sigla_check", sql`${t.sigla} = upper(${t.sigla})`)],
)

/** Sala de aula ou laboratório (RN06, RN08, RN11). */
export const sala = pgTable(
  "sala",
  {
    id: id(),
    /** Bloco com sala não se exclui (RN08). */
    blocoId: integer("bloco_id")
      .notNull()
      .references(() => bloco.id, { name: "sala_bloco_id_fkey", onDelete: "restrict" }),
    codigo: text("codigo").notNull().unique(),
    andar: smallint("andar").notNull(),
    tipo: salaTipo("tipo").notNull().default("convencional"),
    /** Como a sala aparece no horário oficial, para a importação (RF029). */
    nomeNoHorario: text("nome_no_horario").unique(),
    situacao: salaSituacao("situacao").notNull().default("ativa"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [check("sala_codigo_check", sql`${t.codigo} = upper(${t.codigo})`), index("sala_bloco_id_idx").on(t.blocoId)],
)

/** Período em que a sala não pode ser usada, como uma reforma (RN12). */
export const indisponibilidadeSala = pgTable(
  "indisponibilidade_sala",
  {
    id: id(),
    salaId: integer("sala_id")
      .notNull()
      .references(() => sala.id, { name: "indisponibilidade_sala_sala_id_fkey", onDelete: "cascade" }),
    de: date("de").notNull(),
    ate: date("ate").notNull(),
    motivo: text("motivo").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [check("indisponibilidade_sala_check", sql`${t.ate} >= ${t.de}`)],
)

/** Item do formulário de vistoria, como ventilador ou quadro. */
export const itemVistoria = pgTable(
  "item_vistoria",
  {
    id: id(),
    nome: text("nome").notNull(),
    noFormulario: boolean("no_formulario").notNull().default(true),
    ordem: smallint("ordem").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [uniqueIndex("item_vistoria_nome").on(sql`lower(${t.nome})`)],
)

/**
 * Vistoria da sala no semestre. A capacidade sai das cadeiras em condições de
 * uso da vistoria concluída mais recente (RN09, RN10, RN50).
 */
export const vistoria = pgTable(
  "vistoria",
  {
    id: id(),
    salaId: integer("sala_id")
      .notNull()
      .references(() => sala.id, { name: "vistoria_sala_id_fkey" }),
    semestreId: integer("semestre_id")
      .notNull()
      .references(() => semestre.id, { name: "vistoria_semestre_id_fkey" }),
    situacao: vistoriaSituacao("situacao").notNull().default("rascunho"),
    data: date("data"),
    cadeirasPresentes: integer("cadeiras_presentes"),
    cadeirasComProblema: integer("cadeiras_com_problema").notNull().default(0),
    cadeirasNaoVerificadas: integer("cadeiras_nao_verificadas").notNull().default(0),
    /** Calculada pelo banco: presentes menos com problema menos não verificadas. */
    cadeirasEmCondicoes: integer("cadeiras_em_condicoes").generatedAlwaysAs(
      sql`cadeiras_presentes - cadeiras_com_problema - cadeiras_nao_verificadas`,
    ),
    observacoes: text("observacoes"),
    concluidaEm: momento("concluida_em"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("vistoria_cadeiras_presentes_check", sql`${t.cadeirasPresentes} >= 0`),
    check("vistoria_cadeiras_com_problema_check", sql`${t.cadeirasComProblema} >= 0`),
    check("vistoria_cadeiras_nao_verificadas_check", sql`${t.cadeirasNaoVerificadas} >= 0`),
    check("vistoria_check", sql`${t.cadeirasComProblema} + ${t.cadeirasNaoVerificadas} <= ${t.cadeirasPresentes}`),
    check("vistoria_check1", sql`(${t.situacao} = 'concluida') = (${t.concluidaEm} is not null)`),
    // RN50: só se conclui com as cadeiras contadas e nenhuma sem verificar.
    check(
      "vistoria_check2",
      sql`${t.situacao} = 'rascunho' or (${t.cadeirasPresentes} is not null and ${t.cadeirasNaoVerificadas} = 0)`,
    ),
    unique("vistoria_sala_id_semestre_id_key").on(t.salaId, t.semestreId),
    index("vistoria_semestre_id_idx").on(t.semestreId),
  ],
)

/** Contagem de um item numa vistoria. */
export const itemVistoriado = pgTable(
  "item_vistoriado",
  {
    vistoriaId: integer("vistoria_id")
      .notNull()
      .references(() => vistoria.id, { name: "item_vistoriado_vistoria_id_fkey", onDelete: "cascade" }),
    itemVistoriaId: integer("item_vistoria_id")
      .notNull()
      .references(() => itemVistoria.id, { name: "item_vistoriado_item_vistoria_id_fkey" }),
    totalPresente: integer("total_presente").notNull().default(0),
    comProblema: integer("com_problema").notNull().default(0),
    naoVerificados: integer("nao_verificados").notNull().default(0),
    /** Calculada pelo banco: total presente menos com problema menos não verificados. */
    emCondicoes: integer("em_condicoes").generatedAlwaysAs(sql`total_presente - com_problema - nao_verificados`),
    problema: text("problema"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    primaryKey({ name: "item_vistoriado_pkey", columns: [t.vistoriaId, t.itemVistoriaId] }),
    check("item_vistoriado_total_presente_check", sql`${t.totalPresente} >= 0`),
    check("item_vistoriado_com_problema_check", sql`${t.comProblema} >= 0`),
    check("item_vistoriado_nao_verificados_check", sql`${t.naoVerificados} >= 0`),
    check("item_vistoriado_check", sql`${t.comProblema} + ${t.naoVerificados} <= ${t.totalPresente}`),
    index("item_vistoriado_item_vistoria_id_idx").on(t.itemVistoriaId),
  ],
)

export type Bloco = typeof bloco.$inferSelect
export type NovoBloco = typeof bloco.$inferInsert
export type Sala = typeof sala.$inferSelect
export type NovaSala = typeof sala.$inferInsert
export type IndisponibilidadeSala = typeof indisponibilidadeSala.$inferSelect
export type NovaIndisponibilidadeSala = typeof indisponibilidadeSala.$inferInsert
export type ItemVistoria = typeof itemVistoria.$inferSelect
export type NovoItemVistoria = typeof itemVistoria.$inferInsert
export type Vistoria = typeof vistoria.$inferSelect
export type NovaVistoria = typeof vistoria.$inferInsert
export type ItemVistoriado = typeof itemVistoriado.$inferSelect
export type NovoItemVistoriado = typeof itemVistoriado.$inferInsert
