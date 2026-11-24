import "server-only"

import { cache } from "react"

import { banco } from "@aloca/database"
import { type Contexto, criarContexto, listarSemestres, NaoEncontrado } from "@aloca/services"

import { usuarioAtual } from "@/lib/session"

/** O contexto de quem está logado, para os serviços checarem a permissão. */
export async function contextoDoUsuario(): Promise<Contexto> {
  const usuario = await usuarioAtual()
  return criarContexto(banco(), usuario.id)
}

export type SemestreDeTrabalho = {
  id: number
  codigo: string
  inicio: string
  fim: string
  /** O ano letivo do técnico, como "2026.1/2026.2", quando o semestre já forma um. */
  anoLetivo: string | null
}

/**
 * O semestre em que as telas trabalham: o que o banco marca como de trabalho. Os semestres são criados
 * um por vez, e quem administra escolhe qual é o de trabalho em Semestres.
 */
export async function semestreDeTrabalho(ctx: Contexto): Promise<SemestreDeTrabalho> {
  const { itens } = await listarSemestres(ctx, undefined)
  const semestre = itens.find((s) => s.situacao === "de_trabalho")
  if (!semestre) throw new NaoEncontrado("Nenhum semestre de trabalho. Em Semestres, torne um semestre o de trabalho.")
  return { id: semestre.id, codigo: semestre.codigo, inicio: semestre.inicio, fim: semestre.fim, anoLetivo: semestre.anoLetivo?.nome ?? null }
}

/** O id, no banco, do semestre em que a tela trabalha. */
export async function semestreDeTrabalhoId(ctx: Contexto): Promise<number> {
  return (await semestreDeTrabalho(ctx)).id
}

/** O semestre de trabalho de quem está logado, lido uma vez por requisição, para as páginas. */
export const lerSemestreDeTrabalho = cache(async (): Promise<SemestreDeTrabalho> => semestreDeTrabalho(await contextoDoUsuario()))
