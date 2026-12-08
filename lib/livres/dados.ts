import "server-only"

import type { cadastros, disponibilidade } from "@aloca/contracts"
import { salasLivres } from "@aloca/services"

import type { BuscaDeSalas } from "@/components/free-rooms/free-filters"
import { contextoDoUsuario } from "@/lib/server/contexto"

/**
 * O turno e as faixas da busca: o turno escolhido (ou o primeiro) e as faixas pela ordem dentro dele
 * (ou as duas primeiras). A faixa que o turno não tem é descartada. Pura, para testar sem banco.
 */
export function faixasDoTurno(
  turnos: cadastros.TurnoComFaixas[],
  { turnoId, faixas }: Pick<BuscaDeSalas, "turnoId" | "faixas"> | { turnoId?: number; faixas?: number[] },
): { turno: cadastros.TurnoComFaixas; ordens: number[]; faixaIds: number[] } {
  const turno = turnos.find((t) => t.id === turnoId) ?? turnos[0]
  const pedidas = faixas?.length ? faixas : turno.faixas.slice(0, 2).map((f) => f.ordem)
  const escolhidas = turno.faixas.filter((f) => pedidas.includes(f.ordem))
  return { turno, ordens: escolhidas.map((f) => f.ordem), faixaIds: escolhidas.map((f) => f.id) }
}

/**
 * As salas livres numa data (RF071) ou num dia da semana em todas as datas de um período (RF070), nas
 * faixas, com os filtros da busca: cadeiras no mínimo, tipo de sala, bloco e itens em funcionamento.
 */
export async function lerSalasLivres(
  pedido: ({ data: string } | { de: string; ate: string; diaSemana: number }) & {
    faixaIds: number[]
    cadeiras?: number
    tipo?: cadastros.TipoDeSala
    blocoId?: number
    itens: string[]
  },
): Promise<disponibilidade.SalasLivres> {
  const ctx = await contextoDoUsuario()
  return salasLivres(ctx, pedido)
}
