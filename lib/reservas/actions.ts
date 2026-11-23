"use server"

import type { disponibilidade } from "@aloca/contracts"
import {
  alterarReserva,
  cancelarReserva,
  cancelarSerie,
  previaDaAlteracao,
  previaDaReserva,
  registrarReserva,
} from "@aloca/services"

import { executarAcao, type Resultado } from "@/lib/server/resultado"

/** A prévia é consulta: não grava, e a tela não se atualiza por causa dela. */
export async function previaDaReservaAction(pedido: disponibilidade.PedidoDePreviaDaReserva): Promise<Resultado<disponibilidade.PreviaDaReserva>> {
  return executarAcao((ctx) => previaDaReserva(ctx, pedido), () => {})
}

export async function previaDaAlteracaoAction(pedido: disponibilidade.PedidoDePreviaDaAlteracao): Promise<Resultado<disponibilidade.PreviaDaReserva>> {
  return executarAcao((ctx) => previaDaAlteracao(ctx, pedido), () => {})
}

export async function registrarReservaAction(pedido: disponibilidade.RegistrarReserva): Promise<Resultado<disponibilidade.ReservasGravadas>> {
  return executarAcao((ctx) => registrarReserva(ctx, pedido))
}

export async function alterarReservaAction(pedido: disponibilidade.AlterarReserva): Promise<Resultado<{ itens: disponibilidade.ReservaDaLista[] }>> {
  return executarAcao((ctx) => alterarReserva(ctx, pedido))
}

export async function cancelarReservaAction(e: { id: number; motivo: string }): Promise<Resultado<disponibilidade.ReservaDaLista>> {
  return executarAcao((ctx) => cancelarReserva(ctx, e))
}

/** Cancela as datas da série de hoje em diante (RF080). */
export async function cancelarSerieAction(e: { serieId: number; motivo: string }): Promise<Resultado<{ itens: disponibilidade.ReservaDaLista[] }>> {
  return executarAcao((ctx) => cancelarSerie(ctx, e))
}
