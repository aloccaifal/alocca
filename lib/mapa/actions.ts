"use server"

import type { mapa } from "@aloca/contracts"
import { divulgarMapa, mapaDoSemestre } from "@aloca/services"

import { semestreDeTrabalhoId } from "@/lib/server/contexto"
import { executarAcao, type Resultado } from "@/lib/server/resultado"

/**
 * Registra a versão seguinte como divulgada, com a cópia do mapa de agora. O mapa igual à última
 * versão não tem o que divulgar (RN42): a recusa volta com o motivo.
 */
export async function divulgarMapaAction(observacao: string): Promise<Resultado<mapa.VersaoDoMapa>> {
  return executarAcao(async (ctx) => divulgarMapa(ctx, { semestreId: await semestreDeTrabalhoId(ctx), observacao }))
}

/** O mapa para a exportação: o completo, ou o do filtro. É consulta, então não atualiza a tela. */
export async function mapaParaExportarAction(filtros: Omit<mapa.FiltrosDoMapa, "semestreId"> = {}): Promise<Resultado<mapa.MapaDoSemestre>> {
  return executarAcao(async (ctx) => mapaDoSemestre(ctx, { semestreId: await semestreDeTrabalhoId(ctx), ...filtros }), () => {})
}
