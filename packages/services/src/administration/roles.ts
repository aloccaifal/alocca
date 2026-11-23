/**
 * Papéis e permissões (UC49; RF099, RF100).
 *
 * Cada papel tem um nível em cada área. O papel Administrador é fixo: não se
 * exclui, não se renomeia, e a Administração dele é sempre consultar e
 * alterar, para alguém sempre poder devolver o acesso a quem ficou de fora.
 */
import { comAutor, type Executor, schema, type Transacao } from "@aloca/database"
import { administracao as c, AREAS, type Lista, nada, type Nivel, type Permissoes } from "@aloca/contracts"
import { asc, eq } from "drizzle-orm"

import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { chaveDoNome, exigirQuemAltereAdministracao, travarMudancasDeAdministracao } from "./common"

function semAcessoEmTudo(): Permissoes {
  return Object.fromEntries(AREAS.map((area) => [area, "sem_acesso"])) as Permissoes
}

async function lerPapeis(db: Executor, id?: number): Promise<c.PapelDaLista[]> {
  const papeis = await db
    .select({ id: schema.papel.id, nome: schema.papel.nome, descricao: schema.papel.descricao })
    .from(schema.papel)
    .where(id === undefined ? undefined : eq(schema.papel.id, id))
    .orderBy(asc(schema.papel.id))
  const permissoes = await db.select().from(schema.permissao)
  const usuarios = await db
    .select({
      papelId: schema.usuarioPapel.papelId,
      id: schema.usuario.id,
      nome: schema.usuario.nome,
      ativo: schema.usuario.ativo,
    })
    .from(schema.usuarioPapel)
    .innerJoin(schema.usuario, eq(schema.usuario.id, schema.usuarioPapel.usuarioId))

  return papeis.map((p) => {
    const niveis = semAcessoEmTudo()
    for (const linha of permissoes) if (linha.papelId === p.id) niveis[linha.area] = linha.nivel
    return {
      ...p,
      permissoes: niveis,
      usuarios: usuarios
        .filter((u) => u.papelId === p.id)
        .map(({ id: usuarioId, nome, ativo }) => ({ id: usuarioId, nome, ativo }))
        .sort((a, b) => chaveDoNome(a.nome).localeCompare(chaveDoNome(b.nome))),
      fixo: p.nome === c.PAPEL_ADMINISTRADOR,
    }
  })
}

async function lerPapel(db: Executor, id: number) {
  const [papel] = await lerPapeis(db, id)
  if (!papel) throw new NaoEncontrado("Papel não encontrado.")
  return papel
}

/** Recusa nome que outro papel já usa, sem diferença de acento nem de maiúsculas. */
async function conferirNome(db: Executor, nome: string, exceto?: number) {
  const papeis = await db.select({ id: schema.papel.id, nome: schema.papel.nome }).from(schema.papel)
  const repetido = papeis.find((p) => p.id !== exceto && chaveDoNome(p.nome) === chaveDoNome(nome))
  if (repetido) throw new RegraRecusada(`Já existe um papel com o nome ${repetido.nome}.`)
}

async function gravarPermissoes(tx: Transacao, papelId: number, niveis: Permissoes) {
  await tx
    .insert(schema.permissao)
    .values(AREAS.map((area) => ({ papelId, area, nivel: niveis[area] })))
    .onConflictDoNothing()
}

export const listarPapeis = consulta({
  area: "administracao",
  entrada: nada,
  async executar(ctx): Promise<Lista<c.PapelDaLista>> {
    return { itens: await lerPapeis(ctx.db) }
  },
})

/**
 * Inclui o papel com as permissões da base escolhida: consultar todas as áreas
 * menos a Administração (padrão do protótipo), nenhuma, ou as de outro papel.
 */
export const incluirPapel = alteracao({
  area: "administracao",
  entrada: c.incluirPapel,
  async executar(ctx, { nome, descricao, base }): Promise<c.PapelDaLista> {
    await conferirNome(ctx.db, nome)

    let niveis = semAcessoEmTudo()
    if (base.tipo === "consultar") {
      for (const area of AREAS) niveis[area] = area === "administracao" ? "sem_acesso" : "consultar"
    } else if (base.tipo === "copiar") {
      niveis = { ...(await lerPapel(ctx.db, base.papelId)).permissoes }
    }

    const id = await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const [novo] = await tx.insert(schema.papel).values({ nome, descricao }).returning({ id: schema.papel.id })
      await gravarPermissoes(tx, novo.id, niveis)
      return novo.id
    })
    return lerPapel(ctx.db, id)
  },
})

/** Renomeia ou muda a descrição. O papel Administrador não muda de nome. */
export const alterarPapel = alteracao({
  area: "administracao",
  entrada: c.alterarPapel,
  async executar(ctx, { id, nome, descricao }): Promise<c.PapelDaLista> {
    const atual = await lerPapel(ctx.db, id)
    if (atual.fixo && nome !== atual.nome) {
      throw new RegraRecusada(
        "O papel Administrador não muda de nome: é ele que devolve o acesso a quem ficou de fora.",
      )
    }
    await conferirNome(ctx.db, nome, id)
    await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx.update(schema.papel).set({ nome, descricao }).where(eq(schema.papel.id, id)),
    )
    return lerPapel(ctx.db, id)
  },
})

/** Exclui o papel que ninguém tem. O papel Administrador não se exclui. */
export const excluirPapel = alteracao({
  area: "administracao",
  entrada: c.doPapel,
  async executar(ctx, { id }): Promise<void> {
    const papel = await lerPapel(ctx.db, id)
    if (papel.fixo) {
      throw new RegraRecusada(
        "O papel Administrador não se exclui: é ele que devolve o acesso a quem ficou de fora.",
      )
    }
    if (papel.usuarios.length) {
      throw new RegraRecusada(
        `O papel ${papel.nome} está com ${papel.usuarios.map((u) => u.nome).join(", ")}. Tire o papel desses usuários antes de excluir.`,
      )
    }
    await comAutor(ctx.db, ctx.usuario.id, (tx) => tx.delete(schema.papel).where(eq(schema.papel.id, id)))
  },
})

/**
 * Muda uma célula da matriz: o nível de um papel numa área. A Administração do
 * papel Administrador é fixa, e a mudança é recusada se nenhuma conta ativa
 * ficar podendo alterar a Administração.
 */
export const definirPermissao = alteracao({
  area: "administracao",
  entrada: c.definirPermissao,
  async executar(ctx, { papelId, area, nivel }): Promise<c.PapelDaLista> {
    const papel = await lerPapel(ctx.db, papelId)
    if (c.celulaFixa(papel.nome, area) && nivel !== "consultar_e_alterar") {
      throw new RegraRecusada(
        "A permissão de Administração do papel Administrador é fixa: sem ela ninguém recuperaria o acesso.",
      )
    }
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      await travarMudancasDeAdministracao(tx)
      await tx
        .insert(schema.permissao)
        .values({ papelId, area, nivel: nivel as Nivel })
        .onConflictDoUpdate({ target: [schema.permissao.papelId, schema.permissao.area], set: { nivel } })
      await exigirQuemAltereAdministracao(tx)
    })
    return lerPapel(ctx.db, papelId)
  },
})
