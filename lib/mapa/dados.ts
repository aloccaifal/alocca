import "server-only"

import type { mapa } from "@aloca/contracts"
import { mapaDoSemestre, versoesDoMapa } from "@aloca/services"
import { unstable_rethrow } from "next/navigation"
import { cache } from "react"

import { type ResumoDoMapa, resumoDoMapa } from "@/components/room-map/map-view"
import { contextoDoUsuario, semestreDeTrabalhoId } from "@/lib/server/contexto"
import { paraResultado } from "@/lib/server/resultado"

/** O mapa do semestre de trabalho, filtrado por bloco, curso e turno (ids do banco), como na exportação. */
export async function lerMapa(filtros: Omit<mapa.FiltrosDoMapa, "semestreId"> = {}): Promise<mapa.MapaDoSemestre> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDeTrabalhoId(ctx)
  return mapaDoSemestre(ctx, { semestreId, ...filtros })
}

/** As versões divulgadas, da mais recente à primeira, cada uma com o que mudou em relação à anterior. */
export async function lerVersoesDoMapa(): Promise<mapa.VersaoDoMapa[]> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDeTrabalhoId(ctx)
  return (await versoesDoMapa(ctx, { semestreId })).itens
}

/**
 * A situação do mapa inteiro em relação à última versão divulgada. Numa mesma requisição, as telas que
 * a mostram leem uma vez só. `undefined` quando não dá para ler (sem permissão, banco fora): quem
 * mostra o botão de divulgar o desenha sem os números.
 */
export const lerResumoDoMapa = cache(async (): Promise<ResumoDoMapa | undefined> => {
  try {
    return resumoDoMapa(await lerMapa())
  } catch (erro) {
    unstable_rethrow(erro)
    // Um erro inesperado ainda vai para o log.
    paraResultado(erro)
    return undefined
  }
})
