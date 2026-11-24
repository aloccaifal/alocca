"use server"

import type { disponibilidade } from "@aloca/contracts"
import { alterarMotivoDaEventualidade, desfazerEventualidade, previaDoDesfazer, registrarEventualidade, salasLivres } from "@aloca/services"

import { executarAcao, type Resultado } from "@/lib/server/resultado"

/** Registra a eventualidade só para a ocorrência: não grava para outras datas (RF082, RF083, RF119 a RF121). */
export async function registrarEventualidadeAction(pedido: disponibilidade.RegistrarEventualidade): Promise<Resultado<disponibilidade.EventualidadeDaLista>> {
  return executarAcao((ctx) => registrarEventualidade(ctx, pedido))
}

/** O que desfazer faria; é consulta, e a tela não se atualiza por causa dela. */
export async function previaDoDesfazerAction(id: number): Promise<Resultado<disponibilidade.PreviaDoDesfazer>> {
  return executarAcao((ctx) => previaDoDesfazer(ctx, { id }), () => {})
}

/** Troca só o motivo da exceção ativa; a data, a turma e as faixas pedem desfazer e registrar outra (UC35). */
export async function alterarMotivoDaEventualidadeAction(
  pedido: disponibilidade.AlterarMotivoDaEventualidade,
): Promise<Resultado<disponibilidade.EventualidadeDaLista>> {
  return executarAcao((ctx) => alterarMotivoDaEventualidade(ctx, pedido))
}

export async function desfazerEventualidadeAction(pedido: disponibilidade.DesfazerEventualidade): Promise<Resultado<disponibilidade.EventualidadeDaLista>> {
  return executarAcao((ctx) => desfazerEventualidade(ctx, pedido))
}

/** As salas livres numa data e faixas, para a sala que recebe a aula; consulta, sem atualizar a tela. */
export async function salasLivresAction(pedido: disponibilidade.PedidoDeSalasLivres): Promise<Resultado<disponibilidade.SalasLivres>> {
  return executarAcao((ctx) => salasLivres(ctx, pedido), () => {})
}
