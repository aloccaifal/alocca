"use server"

import type { alocacao } from "@aloca/contracts"
import { encaixarAula, soltarAula } from "@aloca/services"

import type { PedidoDeEncaixe } from "@/components/fits/acoes"
import { executarAcao, type Resultado } from "@/lib/server/resultado"

/** Acima da capacidade, a recusa vem com `regra: "RN25"`: a tela pergunta e reenvia confirmado. */
export async function encaixarAulaAction({ aulaId, salaId, confirmarCapacidade = false }: PedidoDeEncaixe): Promise<Resultado<alocacao.AulaGravada>> {
  return executarAcao((ctx) => encaixarAula(ctx, { aulaId, salaId, confirmarCapacidade }))
}

/** A aula encaixada volta a ficar sem sala, a partir da primeira data em que a mudança pode valer. */
export async function soltarAulaAction(aulaId: number): Promise<Resultado<alocacao.AulaGravada>> {
  return executarAcao((ctx) => soltarAula(ctx, { aulaId }))
}
