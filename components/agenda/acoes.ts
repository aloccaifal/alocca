import type { disponibilidade } from "@aloca/contracts"

import type { Resultado } from "@/lib/server/resultado"

/** As Server Actions da agenda, no formato em que a página as entrega ao painel. Só tipos. */
export type AcoesDaAgenda = {
  registrar: (pedido: disponibilidade.RegistrarEventualidade) => Promise<Resultado<disponibilidade.EventualidadeDaLista>>
  previaDoDesfazer: (id: number) => Promise<Resultado<disponibilidade.PreviaDoDesfazer>>
  desfazer: (pedido: disponibilidade.DesfazerEventualidade) => Promise<Resultado<disponibilidade.EventualidadeDaLista>>
  salasLivres: (pedido: disponibilidade.PedidoDeSalasLivres) => Promise<Resultado<disponibilidade.SalasLivres>>
}
