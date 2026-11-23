import "server-only"

import { banco } from "@aloca/database"
import { type Contexto, criarContexto, listarSemestres, NaoEncontrado } from "@aloca/services"

import { SEMESTRE_DE_TRABALHO } from "@/components/semesters/semester-data"
import { usuarioAtual } from "@/lib/session"

/** O contexto de quem está logado, para os serviços checarem a permissão. */
export async function contextoDoUsuario(): Promise<Contexto> {
  const usuario = await usuarioAtual()
  return criarContexto(banco(), usuario.id)
}

/** O id, no banco, do semestre em que a tela trabalha. */
export async function semestreDeTrabalhoId(ctx: Contexto): Promise<number> {
  const { itens } = await listarSemestres(ctx, undefined)
  const semestre = itens.find((s) => s.codigo === SEMESTRE_DE_TRABALHO)
  if (!semestre) throw new NaoEncontrado(`Semestre ${SEMESTRE_DE_TRABALHO} não encontrado. Atualize a tela e tente de novo.`)
  return semestre.id
}
