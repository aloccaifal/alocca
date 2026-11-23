/**
 * Visões dos valores calculados (modelo lógico, B4).
 *
 * As visões são criadas pela migração `regras`, em SQL. Aqui elas só são
 * declaradas (`.existing()`), para os serviços consultarem com tipos; o
 * Drizzle Kit não as gera nem as altera.
 *
 * A função `uso_da_sala(sala, de, ate)` também fica na migração `regras` e é
 * chamada pela camada de acesso a dados (fase 4).
 */
import { integer, pgView, text } from "drizzle-orm/pg-core"

/**
 * Capacidade: cadeiras em condições de uso da vistoria concluída mais recente
 * (RN09). Nula quando a sala não tem vistoria concluída: capacidade
 * desconhecida, não zero (RN10, RN50).
 */
export const vwCapacidadeSala = pgView("vw_capacidade_sala", {
  salaId: integer("sala_id").notNull(),
  vistoriaId: integer("vistoria_id"),
  semestreId: integer("semestre_id"),
  capacidade: integer("capacidade"),
}).existing()

/** Defeitos: itens com problema na vistoria que deu a capacidade (RN13). */
export const vwDefeitoSala = pgView("vw_defeito_sala", {
  salaId: integer("sala_id").notNull(),
  item: text("item").notNull(),
  comProblema: integer("com_problema").notNull(),
  problema: text("problema"),
}).existing()

/** Quantidade de alunos considerada da aula (RN15). Nula quando desconhecida (RN17). */
export const vwQuantidadeAula = pgView("vw_quantidade_aula", {
  aulaId: integer("aula_id").notNull(),
  quantidadeConsiderada: integer("quantidade_considerada"),
}).existing()

/** Quantidade de alunos considerada da turma (RN16). Nula quando desconhecida (RN17). */
export const vwQuantidadeTurma = pgView("vw_quantidade_turma", {
  turmaId: integer("turma_id").notNull(),
  quantidadeConsiderada: integer("quantidade_considerada"),
}).existing()

/** Aulas que não usam a sala de referência: disciplina fora da sala ou laboratório (RN32). */
export const vwAulaForaDaSala = pgView("vw_aula_fora_da_sala", {
  aulaId: integer("aula_id").notNull(),
  motivo: text("motivo").$type<"laboratorio" | "disciplina_fora_da_sala">().notNull(),
}).existing()

export type CapacidadeSala = typeof vwCapacidadeSala.$inferSelect
export type DefeitoSala = typeof vwDefeitoSala.$inferSelect
export type QuantidadeAula = typeof vwQuantidadeAula.$inferSelect
export type QuantidadeTurma = typeof vwQuantidadeTurma.$inferSelect
export type AulaForaDaSala = typeof vwAulaForaDaSala.$inferSelect
