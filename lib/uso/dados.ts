import "server-only"

import type { disponibilidade } from "@aloca/contracts"
import { usoDasSalas } from "@aloca/services"

import type { FiltrosDoUso } from "@/components/usage/usage-filters"
import { contextoDoUsuario, semestreDeTrabalhoId } from "@/lib/server/contexto"

/**
 * O uso e o aproveitamento das salas ativas na semana típica de hoje (RF073). O tipo e o bloco
 * filtram a lista; as médias e o aproveitamento do semestre são do conjunto todo (RN38).
 */
export async function lerUsoDasSalas({ tipo, blocoId }: FiltrosDoUso): Promise<disponibilidade.UsoDasSalas> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDeTrabalhoId(ctx)
  return usoDasSalas(ctx, { semestreId, tipo, ...(blocoId === undefined ? {} : { blocoId }) })
}
