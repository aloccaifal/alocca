import "server-only"

import type { historico as h, ListaPaginada } from "@aloca/contracts"
import { historico, listarUsuarios } from "@aloca/services"

import type { FiltrosDoHistorico } from "@/components/users/history-filters"
import { contextoDoUsuario } from "@/lib/server/contexto"

export const POR_PAGINA_DO_HISTORICO = 25

/** Todas as alterações, com os filtros da tela, e os usuários para o filtro (UC50, RF124). Só a Administração vê. */
export async function lerHistorico(
  filtros: FiltrosDoHistorico,
): Promise<{ lista: ListaPaginada<h.EntradaDoHistorico>; usuarios: { id: number; nome: string }[] }> {
  const ctx = await contextoDoUsuario()
  const [lista, usuarios] = await Promise.all([
    historico(ctx, { ...filtros, porPagina: POR_PAGINA_DO_HISTORICO }),
    listarUsuarios(ctx, undefined),
  ])
  return { lista, usuarios: usuarios.itens.map(({ id, nome }) => ({ id, nome })) }
}
