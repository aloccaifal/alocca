/**
 * Área 1. Tempo (modelo lógico, 05-banco/01-modelo-logico.md).
 * Prova de conceito: por enquanto só a tabela turno.
 */
import { pgTable, smallint, text } from "drizzle-orm/pg-core"

/** Manhã, Tarde e Noite. Tabela fixa: fica fora do histórico. */
export const turno = pgTable("turno", {
  id: smallint("id").primaryKey(),
  nome: text("nome").notNull().unique(),
  ordem: smallint("ordem").notNull().unique(),
})
