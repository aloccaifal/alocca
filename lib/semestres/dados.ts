import "server-only"

import type { semestres } from "@aloca/contracts"
import { listarDiasSemAula, listarSemestres, previaDaHeranca } from "@aloca/services"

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

/**
 * O semestre em preparação, pelo código da URL, e o que o anterior deixa herdar (UC02). Nulo quando o
 * semestre não existe ou não está mais em preparação: só ele se prepara.
 */
export async function lerPreparacao(
  codigo: string,
  /** O semestre de origem escolhido na tela; sem ele, o imediatamente anterior. */
  origemId?: number,
): Promise<{ destino: semestres.SemestreDaLista; previa: semestres.PreviaDaHeranca } | null> {
  const ctx = await contextoDoUsuario()
  const { itens } = await listarSemestres(ctx, undefined)
  const destino = itens.find((s) => s.codigo === codigo && s.situacao === "em_preparacao")
  if (!destino) return null
  return { destino, previa: await previaDaHeranca(ctx, { semestreId: destino.id, ...(origemId ? { origemId } : {}) }) }
}
