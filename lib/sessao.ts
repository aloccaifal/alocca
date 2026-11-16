import "server-only"

import { banco } from "@aloca/banco"
import { papeisDoUsuario, type Permissoes, permissoesDoUsuario } from "@aloca/banco/autenticacao"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"

import { autenticacao } from "./auth"

/** O que as telas recebem de quem entrou. Nada além do que elas mostram. */
export interface UsuarioDaSessao {
  id: number
  nome: string
  login: string
  /** Primeira letra do primeiro e do último nome, como no protótipo. */
  iniciais: string
  papeis: string[]
}

export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/)
  const ultima = partes.length > 1 ? partes.at(-1) : undefined
  return ((partes[0]?.[0] ?? "") + (ultima?.[0] ?? "")).toUpperCase()
}

/**
 * Quem entrou, pela sessão no banco. Sem sessão válida, vai para o login.
 * Lê a requisição, então quem chama fica dentro de um `<Suspense>` (Cache
 * Components). O `cache` evita ler a sessão duas vezes na mesma requisição.
 */
export const usuarioAtual = cache(async (): Promise<UsuarioDaSessao> => {
  const sessao = await autenticacao().api.getSession({ headers: await headers() })
  // A sessão de usuário desativado não vale, mesmo que tenha sido criada no instante
  // em que ele era desativado (RN46). O `ativo` vem do banco a cada requisição.
  if (!sessao || !sessao.user.ativo) redirect("/login")

  const id = Number(sessao.user.id)
  return {
    id,
    nome: sessao.user.name,
    login: sessao.user.username ?? "",
    iniciais: iniciais(sessao.user.name),
    papeis: await papeisDoUsuario(banco(), id),
  }
})

/** Permissões de quem entrou, por área (RF099, RF100). */
export const permissoesAtuais = cache(async (): Promise<Permissoes> => {
  const usuario = await usuarioAtual()
  return permissoesDoUsuario(banco(), usuario.id)
})
