import "server-only"

import type { cadastros } from "@aloca/contracts"
import { listarBlocos, listarSalas } from "@aloca/services"

import { contextoDoUsuario } from "@/lib/server/contexto"

/** Todas as salas e blocos do banco, para a tela de cadastro. */
export async function lerCadastroDeSalas(): Promise<{ salas: cadastros.SalaDaLista[]; blocos: cadastros.BlocoDaLista[] }> {
  const ctx = await contextoDoUsuario()
  const [salas, blocos] = await Promise.all([listarSalas(ctx, {}), listarBlocos(ctx, undefined)])
  return { salas: salas.itens, blocos: blocos.itens }
}
