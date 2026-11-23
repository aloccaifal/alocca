import "server-only"

import type { alocacao } from "@aloca/contracts"
import { aulasSemSala, salasParaEncaixe } from "@aloca/services"

import { contextoDoUsuario, semestreDeTrabalhoId } from "@/lib/server/contexto"

/** As aulas do semestre sem sala e as que já receberam encaixe (com a sala), para a tela poder soltá-las. */
export async function lerAulasParaEncaixe(): Promise<alocacao.AulaSemSala[]> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDeTrabalhoId(ctx)
  const { itens } = await aulasSemSala(ctx, { semestreId, incluirEncaixadas: true })
  return itens
}

/** As salas livres em todas as faixas da aula, da capacidade mais perto da quantidade, com os filtros dados. */
export async function lerSalasParaEncaixe(aulaId: number, filtros: alocacao.FiltrosDeSala = {}): Promise<alocacao.SalasParaEncaixe> {
  const ctx = await contextoDoUsuario()
  return salasParaEncaixe(ctx, { aulaId, filtros })
}
