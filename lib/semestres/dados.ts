import "server-only"

import type { semestres } from "@aloca/contracts"
import { listarDiasSemAula, listarSemestres } from "@aloca/services"

import { contextoDoUsuario } from "@/lib/server/contexto"

/**
 * Os semestres do banco e os dias sem aula de um deles: o escolhido na tela, senão o de trabalho, senão o
 * primeiro da lista (UC01, RN36).
 */
export async function lerSemestres(escolhido: number | undefined): Promise<{
  semestres: semestres.SemestreDaLista[]
  dias: semestres.DiaSemAula[]
  /** De qual semestre são os dias; nulo sem semestre. */
  diasDe: number | null
}> {
  const ctx = await contextoDoUsuario()
  const { itens } = await listarSemestres(ctx, undefined)
  const alvo = itens.find((s) => s.id === escolhido) ?? itens.find((s) => s.situacao === "de_trabalho") ?? itens[0]
  if (!alvo) return { semestres: [], dias: [], diasDe: null }
  const { itens: dias } = await listarDiasSemAula(ctx, { semestreId: alvo.id })
  return { semestres: itens, dias, diasDe: alvo.id }
}
