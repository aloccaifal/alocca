import "server-only"

import type { disponibilidade } from "@aloca/contracts"
import { agendaDoDia, eventualidadesDoPeriodo } from "@aloca/services"

import { diasDaSemana } from "@/components/agenda/agenda-filters"
import { contextoDoUsuario } from "@/lib/server/contexto"

/** A agenda de um dia: cada sala ativa por faixa, com os usos e as eventualidades (RF118). */
export async function lerAgendaDoDia(pedido: disponibilidade.PedidoDaAgenda): Promise<disponibilidade.AgendaDoDia> {
  const ctx = await contextoDoUsuario()
  return agendaDoDia(ctx, pedido)
}

/** A semana de uma sala: a agenda de cada dia útil, filtrada nela. */
export async function lerSemanaDaSala(salaId: number, data: string): Promise<disponibilidade.AgendaDoDia[]> {
  const ctx = await contextoDoUsuario()
  return Promise.all(diasDaSemana(data).map((dia) => agendaDoDia(ctx, { data: dia, salaId })))
}

/** As eventualidades, os dias sem aula, as indisponibilidades e as reservas do período. */
export async function lerEventualidades(filtros: disponibilidade.FiltrosDasEventualidades): Promise<disponibilidade.EventualidadesDoPeriodo> {
  const ctx = await contextoDoUsuario()
  return eventualidadesDoPeriodo(ctx, filtros)
}
