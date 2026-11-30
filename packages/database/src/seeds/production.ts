/**
 * Semente de produção: o que todo ambiente precisa para começar, inclusive a
 * implantação. O administrador inicial (num banco sem usuários), os papéis de
 * referência e as faixas de horário padrão. O resto entra pela importação do
 * horário oficial e pelas telas.
 */
import { and, asc, count, eq } from "drizzle-orm"

import { permissao, usuario, usuarioPapel } from "../schema"
import { comAutor } from "../transaction"
import type { Executor } from "../types"
import { incluirPrimeiroAdministrador } from "../users"
import { SementeRecusada } from "./errors"
import { gravarPapeisDeReferencia } from "./reference"
import { gravarFaixasPadrao } from "./time-slots"

/** O usuário que a semente cria num banco sem usuários. A senha vem de `ADMIN_SENHA`. */
export const ADMINISTRADOR_INICIAL = { nome: "Administrador", login: "admin", email: "admin@ifal.edu.br" } as const

export interface ResultadoDaReferencia {
  administradorCriado: boolean
  /** Quem ficou como autor das gravações no histórico. */
  autor: { id: number; login: string }
  papeis: string[]
  faixasIncluidas: number
}

/**
 * Cria o administrador inicial se o banco não tem usuários e grava os papéis
 * e as faixas padrão que faltam. O autor é o usuário ativo mais antigo que
 * altera a Administração, a mesma regra que impede desativar o último deles. Pode rodar de novo: não duplica nada nem
 * desfaz o que as telas mudaram (menos as permissões do Administrador, que
 * ficam sempre com tudo liberado).
 */
export async function semearReferencia(
  db: Executor,
  opcoes: { senhaDoAdministrador?: string },
): Promise<ResultadoDaReferencia> {
  const [{ usuarios }] = await db.select({ usuarios: count() }).from(usuario)
  let administradorCriado = false
  if (usuarios === 0) {
    if (!opcoes.senhaDoAdministrador) {
      throw new SementeRecusada("Defina ADMIN_SENHA no .env para criar o administrador inicial.")
    }
    await incluirPrimeiroAdministrador(db, { ...ADMINISTRADOR_INICIAL, senha: opcoes.senhaDoAdministrador })
    administradorCriado = true
  }

  const [autor] = await db
    .select({ id: usuario.id, login: usuario.login })
    .from(usuario)
    .innerJoin(usuarioPapel, eq(usuarioPapel.usuarioId, usuario.id))
    .innerJoin(permissao, eq(permissao.papelId, usuarioPapel.papelId))
    .where(and(eq(usuario.ativo, true), eq(permissao.area, "administracao"), eq(permissao.nivel, "consultar_e_alterar")))
    .orderBy(asc(usuario.id))
    .limit(1)
  if (!autor) {
    throw new SementeRecusada("Nenhum usuário ativo pode alterar a Administração para registrar a semente no histórico.")
  }

  const { papeis, faixasIncluidas } = await comAutor(
    db,
    autor.id,
    async (tx) => ({ papeis: [...(await gravarPapeisDeReferencia(tx)).keys()], faixasIncluidas: await gravarFaixasPadrao(tx) }),
    { detalhe: "Semente de referência" },
  )
  return { administradorCriado, autor, papeis, faixasIncluidas }
}
