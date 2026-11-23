import type { alocacao } from "@aloca/contracts"

import type { Resultado } from "@/lib/server/resultado"

/** O pedido de encaixe: sem `aPartirDe`, vale desde a primeira data possível. */
export type PedidoDeEncaixe = { aulaId: number; salaId: number; confirmarCapacidade?: boolean }

/**
 * As Server Actions da página de encaixes, no formato em que a página as entrega ao painel.
 * Só tipos: este módulo não puxa o código do servidor para o cliente.
 */
export type AcoesDeEncaixe = {
  encaixar: (e: PedidoDeEncaixe) => Promise<Resultado<alocacao.AulaGravada>>
  soltar: (aulaId: number) => Promise<Resultado<alocacao.AulaGravada>>
}
