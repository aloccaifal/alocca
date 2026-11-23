"use server"

import type { disponibilidade } from "@aloca/contracts"
import { gradeDaSala } from "@aloca/services"

import { semestreDeTrabalhoId } from "@/lib/server/contexto"
import { executarAcao, type Resultado } from "@/lib/server/resultado"

/** Quantas placas se pedem de uma vez: mais que as salas do campus, para não travar o servidor com pedido absurdo. */
const MAXIMO_DE_PLACAS = 300

/**
 * As semanas típicas das salas, para imprimir várias placas. É consulta: a tela não se atualiza por
 * causa dela. Uma sala que sumiu entre a lista e o pedido recusa tudo, para a placa não sair faltando.
 */
export async function gradesDasPlacasAction(salaIds: number[]): Promise<Resultado<disponibilidade.GradeDaSala[]>> {
  return executarAcao(async (ctx) => {
    const ids = [...new Set(salaIds)].slice(0, MAXIMO_DE_PLACAS)
    const semestreId = await semestreDeTrabalhoId(ctx)
    // De poucas em poucas: cada grade lê o banco, e todas ao mesmo tempo esgotariam as conexões.
    const grades: disponibilidade.GradeDaSala[] = []
    for (let i = 0; i < ids.length; i += 8) {
      grades.push(...(await Promise.all(ids.slice(i, i + 8).map((salaId) => gradeDaSala(ctx, { salaId, semestreId })))))
    }
    return grades
  }, () => {})
}
