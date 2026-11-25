"use server"

import type { vistoria } from "@aloca/contracts"
import { concluirVistoria, descartarRascunho, salvarRascunho } from "@aloca/services"

import { semestreDaTelaId } from "@/lib/server/contexto"
import { executarAcao, type Resultado } from "@/lib/server/resultado"

/** A contagem da tela, sem o semestre: ele é o da tela, lido no servidor. */
export type ContagemDaTela = Omit<vistoria.SalvarRascunho, "semestreId">

/** Guarda a contagem como rascunho; a conclusão é outra ação (UC24). */
export async function salvarRascunhoAction(contagem: ContagemDaTela): Promise<Resultado<vistoria.Vistoria>> {
  return executarAcao(async (ctx) => salvarRascunho(ctx, { ...contagem, semestreId: await semestreDaTelaId(ctx) }))
}

/** Conclui a vistoria: as cadeiras em condições passam a ser a capacidade da sala (RN09, RN50). */
export async function concluirVistoriaAction(contagem: ContagemDaTela): Promise<Resultado<vistoria.VistoriaConcluida>> {
  return executarAcao(async (ctx) => concluirVistoria(ctx, { ...contagem, semestreId: await semestreDaTelaId(ctx) }))
}

export async function descartarRascunhoAction(salaId: number): Promise<Resultado<void>> {
  return executarAcao(async (ctx) => descartarRascunho(ctx, { salaId, semestreId: await semestreDaTelaId(ctx) }))
}
