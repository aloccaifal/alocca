import "server-only"

import type { cadastros } from "@aloca/contracts"
import { listarBlocos, listarItensVistoria, listarSalas, SemPermissao } from "@aloca/services"

import { contextoDoUsuario } from "@/lib/server/contexto"

/** Todas as salas e blocos do banco, para a tela de cadastro. */
export async function lerCadastroDeSalas(): Promise<{ salas: cadastros.SalaDaLista[]; blocos: cadastros.BlocoDaLista[] }> {
  const ctx = await contextoDoUsuario()
  const [salas, blocos] = await Promise.all([listarSalas(ctx, {}), listarBlocos(ctx, undefined)])
  return { salas: salas.itens, blocos: blocos.itens }
}

/**
 * Os nomes dos itens do formulário de vistoria, para filtrar salas pelo que funciona (RF045).
 * Quem não consulta vistorias fica sem esse filtro, em vez de sem a página.
 */
export async function lerItensDeVistoria(): Promise<string[]> {
  const ctx = await contextoDoUsuario()
  try {
    const { itens } = await listarItensVistoria(ctx, undefined)
    return itens.filter((i) => i.noFormulario).map((i) => i.nome)
  } catch (erro) {
    if (erro instanceof SemPermissao) return []
    throw erro
  }
}
