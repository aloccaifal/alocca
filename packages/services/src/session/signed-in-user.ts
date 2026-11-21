/**
 * Quem entrou (UC44): nome, papéis e permissões, para o cabeçalho, os menus e
 * os botões que dependem do nível de cada área.
 */
import { schema } from "@aloca/database"
import { papeisDoUsuario } from "@aloca/database/auth"
import { nada, type QuemEntrou } from "@aloca/contracts"
import { eq } from "drizzle-orm"

import { NaoEncontrado } from "../errors"
import { daSessao } from "../operation"

/** Primeira letra do primeiro e do último nome, como no protótipo. */
export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/)
  const ultima = partes.length > 1 ? partes.at(-1) : undefined
  return ((partes[0]?.[0] ?? "") + (ultima?.[0] ?? "")).toUpperCase()
}

export const quemEntrou = daSessao({
  entrada: nada,
  async executar(ctx): Promise<QuemEntrou> {
    const [usuario] = await ctx.db
      .select({ id: schema.usuario.id, nome: schema.usuario.nome, login: schema.usuario.login })
      .from(schema.usuario)
      .where(eq(schema.usuario.id, ctx.usuario.id))
    if (!usuario) throw new NaoEncontrado("Usuário não encontrado.")
    return {
      ...usuario,
      iniciais: iniciais(usuario.nome),
      papeis: await papeisDoUsuario(ctx.db, usuario.id),
      permissoes: ctx.permissoes,
    }
  },
})
