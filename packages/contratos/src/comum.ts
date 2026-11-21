/**
 * Peças comuns aos contratos: identificador, data, paginação e listas.
 */
import { z } from "zod"

/** Identificador de um registro do banco (chave `serial`). */
export const id = z.number().int().positive()

const FORMATO_DE_DATA = /^\d{4}-\d{2}-\d{2}$/

/**
 * Data da agenda, sem hora e sem fuso: `aaaa-mm-dd` (A11). Recusa a data que
 * não existe, como 2026-02-30.
 */
export const data = z
  .string()
  .regex(FORMATO_DE_DATA, "Use o formato aaaa-mm-dd.")
  .refine((texto) => {
    const instante = new Date(`${texto}T00:00:00Z`)
    return !Number.isNaN(instante.getTime()) && instante.toISOString().startsWith(texto)
  }, "Esta data não existe.")

/** Texto obrigatório, sem espaços nas pontas. */
export const texto = z.string().trim().min(1, "Preencha este campo.")

/** Busca livre: vazia vira `undefined`. */
export const busca = z
  .string()
  .trim()
  .optional()
  .transform((valor) => (valor ? valor : undefined))

/** Entrada das operações que não recebem nada. */
export const nada = z.object({}).strict().optional()

export const POR_PAGINA_PADRAO = 20
export const POR_PAGINA_MAXIMO = 100

/** Página pedida das listas que crescem sem limite (histórico, reservas, vistorias). */
export const paginacao = z.object({
  pagina: z.number().int().min(1).default(1),
  porPagina: z.number().int().min(1).max(POR_PAGINA_MAXIMO).default(POR_PAGINA_PADRAO),
})
export type Paginacao = z.output<typeof paginacao>

/** Lista que vem inteira. O objeto em volta deixa a resposta crescer sem quebrar quem usa. */
export interface Lista<T> {
  itens: T[]
}

/** Lista paginada, com o total de itens. */
export interface ListaPaginada<T> extends Lista<T> {
  total: number
  pagina: number
  porPagina: number
}
