import type { alocacao } from "@aloca/contracts"

import type { Resultado } from "@/lib/server/resultado"

/** O pedido da prévia: sem `aPartirDe`, a primeira data em que a mudança pode valer. */
export type PedidoDePrevia = { turmaId: number; salaId: number; aPartirDe?: string }

/**
 * As Server Actions da página de alocação, no formato em que a página as entrega ao painel.
 * Só tipos: este módulo não puxa o código do servidor para o cliente.
 */
export type AcoesDaAlocacao = {
  previa: (e: PedidoDePrevia) => Promise<Resultado<alocacao.PreviaDaSala>>
  alocar: (e: alocacao.DefinirSalaDeReferencia) => Promise<Resultado<alocacao.SalaGravada>>
  trocar: (e: alocacao.TrocarSala) => Promise<Resultado<alocacao.SalaGravada>>
}
