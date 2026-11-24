import "server-only"

import type { disponibilidade } from "@aloca/contracts"
import { gradeDaSala, NaoEncontrado } from "@aloca/services"

import { contextoDoUsuario, semestreDeTrabalhoId } from "@/lib/server/contexto"

const ID_MAXIMO = 2_147_483_647

/** A semana típica da sala no semestre de trabalho; `null` se a sala não existe (ou o id nem caberia no banco). */
export async function lerGradeDaSala(salaId: number): Promise<disponibilidade.GradeDaSala | null> {
  if (!Number.isInteger(salaId) || salaId < 1 || salaId > ID_MAXIMO) return null
  const ctx = await contextoDoUsuario()
  try {
    return await gradeDaSala(ctx, { salaId, semestreId: await semestreDeTrabalhoId(ctx) })
  } catch (erro) {
    if (erro instanceof NaoEncontrado) return null
    throw erro
  }
}
