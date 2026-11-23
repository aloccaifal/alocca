import type { disponibilidade } from "@aloca/contracts"

import type { Resultado } from "@/lib/server/resultado"

/**
 * As Server Actions da tela de reservas, no formato em que a página as entrega ao painel. Só tipos:
 * este módulo não puxa o código do servidor para o cliente.
 */
export type AcoesDeReservas = {
  previa: (pedido: disponibilidade.PedidoDePreviaDaReserva) => Promise<Resultado<disponibilidade.PreviaDaReserva>>
  previaDaAlteracao: (pedido: disponibilidade.PedidoDePreviaDaAlteracao) => Promise<Resultado<disponibilidade.PreviaDaReserva>>
  registrar: (pedido: disponibilidade.RegistrarReserva) => Promise<Resultado<disponibilidade.ReservasGravadas>>
  alterar: (pedido: disponibilidade.AlterarReserva) => Promise<Resultado<{ itens: disponibilidade.ReservaDaLista[] }>>
  cancelar: (e: { id: number; motivo: string }) => Promise<Resultado<disponibilidade.ReservaDaLista>>
  cancelarSerie: (e: { serieId: number; motivo: string }) => Promise<Resultado<{ itens: disponibilidade.ReservaDaLista[] }>>
}
