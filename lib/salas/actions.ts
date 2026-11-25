"use server"

import type { cadastros, historico, ListaPaginada, vistoria } from "@aloca/contracts"
import {
  alterarSala,
  desativarSala,
  encerrarIndisponibilidade,
  excluirBloco,
  incluirBloco,
  incluirSala,
  marcarIndisponibilidade,
  previaDaIndisponibilidade,
  reativarSala,
  historicoDoRegistro,
  renomearBloco,
  vistoriasDaSala,
} from "@aloca/services"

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

export async function marcarIndisponibilidadeAction(entrada: cadastros.MarcarIndisponibilidade): Promise<Resultado<cadastros.SalaDaLista>> {
  return executarAcao((ctx) => marcarIndisponibilidade(ctx, entrada))
}

export async function encerrarIndisponibilidadeAction(id: number): Promise<Resultado<cadastros.SalaDaLista>> {
  return executarAcao((ctx) => encerrarIndisponibilidade(ctx, { id }))
}

/** Consulta: não grava nada, então a tela não precisa ser atualizada. */
export async function previaDaIndisponibilidadeAction(entrada: {
  salaId: number
  de: string
  ate: string
}): Promise<Resultado<{ itens: cadastros.UsoAtingido[] }>> {
  return executarAcao((ctx) => previaDaIndisponibilidade(ctx, entrada), () => {})
}

/** As vistorias concluídas da sala, para a ficha. Uma sala tem poucas (uma por semestre): cabem numa página. É consulta. */
export async function vistoriasDaSalaAction(salaId: number): Promise<Resultado<ListaPaginada<vistoria.VistoriaAnterior>>> {
  return executarAcao((ctx) => vistoriasDaSala(ctx, { salaId, pagina: 1, porPagina: 100 }), () => {})
}

/** As últimas alterações da sala, como o histórico do banco as registrou (UC47). É consulta. */
export async function historicoDaSalaAction(salaId: number): Promise<Resultado<ListaPaginada<historico.EntradaDoHistorico>>> {
  return executarAcao((ctx) => historicoDoRegistro(ctx, { entidade: "sala", registroId: String(salaId), pagina: 1, porPagina: 20 }), () => {})
}
