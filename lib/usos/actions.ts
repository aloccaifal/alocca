"use server"

import type { alocacao } from "@aloca/contracts"
import { destinarSala, registrarUsoFixo, removerDestinacao, removerUsoFixo } from "@aloca/services"

import { semestreDeTrabalhoId } from "@/lib/server/contexto"
import { executarAcao, type Resultado } from "@/lib/server/resultado"

/** O semestre é o de trabalho: a tela não o escolhe. A sala precisa estar livre no turno todo (RN31, RN33). */
export async function registrarUsoFixoAction(e: { salaId: number; turnoId: number; atividade: string }): Promise<Resultado<alocacao.UsoFixo>> {
  return executarAcao(async (ctx) => registrarUsoFixo(ctx, { ...e, semestreId: await semestreDeTrabalhoId(ctx) }))
}

export async function destinarSalaAction(e: { salaId: number; turnoId: number; cursoId: number }): Promise<Resultado<alocacao.Destinacao>> {
  return executarAcao(async (ctx) => destinarSala(ctx, { ...e, semestreId: await semestreDeTrabalhoId(ctx) }))
}

export async function removerUsoFixoAction(id: number): Promise<Resultado<void>> {
  return executarAcao((ctx) => removerUsoFixo(ctx, { id }))
}

export async function removerDestinacaoAction(id: number): Promise<Resultado<void>> {
  return executarAcao((ctx) => removerDestinacao(ctx, { id }))
}
