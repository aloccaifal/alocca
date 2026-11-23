"use server"

import type { cadastros } from "@aloca/contracts"
import { alterarSala, desativarSala, excluirBloco, incluirBloco, incluirSala, reativarSala, renomearBloco } from "@aloca/services"

import { executarAcao, type Resultado } from "@/lib/server/resultado"

export async function incluirSalaAction(entrada: cadastros.IncluirSala): Promise<Resultado<cadastros.SalaDaLista>> {
  return executarAcao((ctx) => incluirSala(ctx, entrada))
}

export async function alterarSalaAction(entrada: cadastros.AlterarSala): Promise<Resultado<cadastros.SalaDaLista>> {
  return executarAcao((ctx) => alterarSala(ctx, entrada))
}

export async function desativarSalaAction(id: number): Promise<Resultado<cadastros.SalaDaLista>> {
  return executarAcao((ctx) => desativarSala(ctx, { id }))
}

export async function reativarSalaAction(id: number): Promise<Resultado<cadastros.SalaDaLista>> {
  return executarAcao((ctx) => reativarSala(ctx, { id }))
}

export async function incluirBlocoAction(entrada: { sigla: string; nome: string }): Promise<Resultado<cadastros.BlocoDaLista>> {
  return executarAcao((ctx) => incluirBloco(ctx, entrada))
}

export async function renomearBlocoAction(entrada: { id: number; nome: string }): Promise<Resultado<cadastros.BlocoDaLista>> {
  return executarAcao((ctx) => renomearBloco(ctx, entrada))
}

export async function excluirBlocoAction(id: number): Promise<Resultado<void>> {
  return executarAcao((ctx) => excluirBloco(ctx, { id }))
}
