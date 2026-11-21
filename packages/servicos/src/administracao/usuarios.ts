/**
 * Usuários (UC48, RF098): incluir, alterar, desativar, reativar e redefinir a senha.
 *
 * A inclusão, a desativação e a nova senha usam o serviço de usuários do banco
 * (`@aloca/banco/autenticacao`), que grava a conta no formato do Better Auth.
 */
import { comAutor, type Executor, schema } from "@aloca/banco"
import {
  desativarUsuario as desativarNoBanco,
  incluirUsuario as incluirNoBanco,
  reativarUsuario as reativarNoBanco,
  redefinirSenha as redefinirNoBanco,
} from "@aloca/banco/autenticacao"
import { administracao as c, type Lista, nada } from "@aloca/contratos"
import { and, asc, eq, inArray, or, sql } from "drizzle-orm"

import { NaoEncontrado, RegraRecusada } from "../erros"
import { alteracao, consulta } from "../operacao"
import { chaveDoNome, exigirQuemAltereAdministracao, gerarSenha, travarMudancasDeAdministracao } from "./comum"

/** Usuários com os papéis, em ordem de nome. `ids` limita a busca. */
async function lerUsuarios(db: Executor, ids?: readonly number[]): Promise<c.UsuarioDaLista[]> {
  const usuarios = await db
    .select({
      id: schema.usuario.id,
      nome: schema.usuario.nome,
      login: schema.usuario.login,
      email: schema.usuario.email,
      ramal: schema.usuario.ramal,
      ativo: schema.usuario.ativo,
    })
    .from(schema.usuario)
    .where(ids ? inArray(schema.usuario.id, [...ids]) : undefined)
    .orderBy(asc(schema.usuario.nome))

  const papeis = await db
    .select({ usuarioId: schema.usuarioPapel.usuarioId, id: schema.papel.id, nome: schema.papel.nome })
    .from(schema.usuarioPapel)
    .innerJoin(schema.papel, eq(schema.papel.id, schema.usuarioPapel.papelId))
    .where(ids ? inArray(schema.usuarioPapel.usuarioId, [...ids]) : undefined)
    .orderBy(asc(schema.papel.nome))

  return usuarios
    .sort((a, b) => chaveDoNome(a.nome).localeCompare(chaveDoNome(b.nome)))
    .map((u) => ({
      ...u,
      papeis: papeis.filter((p) => p.usuarioId === u.id).map(({ id, nome }) => ({ id, nome })),
    }))
}

async function lerUsuario(db: Executor, id: number) {
  const [usuario] = await lerUsuarios(db, [id])
  if (!usuario) throw new NaoEncontrado("Usuário não encontrado.")
  return usuario
}

/** Recusa papel que não existe, com o nome de quem pediu na mensagem. */
async function conferirPapeis(db: Executor, papelIds: readonly number[]) {
  const existentes = await db
    .select({ id: schema.papel.id })
    .from(schema.papel)
    .where(inArray(schema.papel.id, [...papelIds]))
  if (existentes.length !== papelIds.length) {
    throw new RegraRecusada("Um dos papéis marcados não existe mais. Atualize a tela e tente de novo.")
  }
}

/** Recusa o login ou o e-mail que outra conta já usa, com a mensagem da tela. */
async function conferirRepetidos(db: Executor, dados: { login?: string; email: string }, exceto?: number) {
  const mesmoEmail = sql`lower(${schema.usuario.email}) = lower(${dados.email})`
  const mesmoLogin = dados.login ? sql`lower(${schema.usuario.login}) = lower(${dados.login})` : undefined
  const outros = await db
    .select({ id: schema.usuario.id, login: schema.usuario.login, email: schema.usuario.email })
    .from(schema.usuario)
    .where(or(mesmoEmail, mesmoLogin))
  const outro = outros.find((u) => u.id !== exceto)
  if (!outro) return
  if (dados.login && outro.login.toLowerCase() === dados.login.toLowerCase()) {
    throw new RegraRecusada(`Já existe o usuário ${dados.login.toLowerCase()}.`)
  }
  throw new RegraRecusada(`O e-mail ${dados.email} já é de outra conta.`)
}

export const listarUsuarios = consulta({
  area: "administracao",
  entrada: nada,
  async executar(ctx): Promise<Lista<c.UsuarioDaLista>> {
    return { itens: await lerUsuarios(ctx.db) }
  },
})

/**
 * Inclui o usuário com os papéis marcados. O sistema gera a senha, que aparece
 * uma vez só; a pessoa a troca no Perfil.
 */
export const incluirUsuario = alteracao({
  area: "administracao",
  entrada: c.incluirUsuario,
  async executar(ctx, dados): Promise<c.UsuarioComSenha> {
    await conferirPapeis(ctx.db, dados.papelIds)
    await conferirRepetidos(ctx.db, dados)
    const senha = gerarSenha()
    const novo = await incluirNoBanco(ctx.db, ctx.usuario.id, { ...dados, senha })
    return { usuario: await lerUsuario(ctx.db, novo.id), senha }
  },
})

/**
 * Altera nome, e-mail, ramal e papéis. Recusa tirar da última conta ativa a
 * permissão de alterar a Administração.
 */
export const alterarUsuario = alteracao({
  area: "administracao",
  entrada: c.alterarUsuario,
  async executar(ctx, { id, papelIds, ...dados }): Promise<c.UsuarioDaLista> {
    await conferirPapeis(ctx.db, papelIds)
    await conferirRepetidos(ctx.db, { email: dados.email }, id)
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      await travarMudancasDeAdministracao(tx)
      const [alterado] = await tx
        .update(schema.usuario)
        .set({ nome: dados.nome, email: dados.email, ramal: dados.ramal })
        .where(eq(schema.usuario.id, id))
        .returning({ id: schema.usuario.id })
      if (!alterado) throw new NaoEncontrado("Usuário não encontrado.")

      const atuais = await tx
        .select({ papelId: schema.usuarioPapel.papelId })
        .from(schema.usuarioPapel)
        .where(eq(schema.usuarioPapel.usuarioId, id))
      const antes = new Set(atuais.map((p) => p.papelId))
      const depois = new Set(papelIds)
      const sair = [...antes].filter((p) => !depois.has(p))
      const entrar = [...depois].filter((p) => !antes.has(p))
      if (sair.length) {
        await tx
          .delete(schema.usuarioPapel)
          .where(and(eq(schema.usuarioPapel.usuarioId, id), inArray(schema.usuarioPapel.papelId, sair)))
      }
      if (entrar.length) {
        await tx.insert(schema.usuarioPapel).values(entrar.map((papelId) => ({ usuarioId: id, papelId })))
      }
      await exigirQuemAltereAdministracao(tx)
    })
    return lerUsuario(ctx.db, id)
  },
})

/** Desativa e encerra as sessões (RN46). Recusa desativar a última conta que altera a Administração. */
export const desativarUsuario = alteracao({
  area: "administracao",
  entrada: c.doUsuario,
  async executar(ctx, { id }): Promise<c.UsuarioDaLista> {
    await desativarNoBanco(ctx.db, ctx.usuario.id, id)
    return lerUsuario(ctx.db, id)
  },
})

/** Reativa. A pessoa volta a entrar com a mesma senha. */
export const reativarUsuario = alteracao({
  area: "administracao",
  entrada: c.doUsuario,
  async executar(ctx, { id }): Promise<c.UsuarioDaLista> {
    await reativarNoBanco(ctx.db, ctx.usuario.id, id)
    return lerUsuario(ctx.db, id)
  },
})

/**
 * Gera uma senha nova para a pessoa, como quando ela esqueceu a sua, e encerra
 * as sessões dela. A senha aparece uma vez só.
 */
export const redefinirSenha = alteracao({
  area: "administracao",
  entrada: c.doUsuario,
  async executar(ctx, { id }): Promise<c.UsuarioComSenha> {
    const senha = gerarSenha()
    await redefinirNoBanco(ctx.db, ctx.usuario.id, id, senha)
    return { usuario: await lerUsuario(ctx.db, id), senha }
  },
})
