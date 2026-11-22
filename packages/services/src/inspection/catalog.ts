/**
 * Catálogo de itens de vistoria (UC23).
 *
 * O item que sai do formulário não é apagado: as vistorias anteriores
 * continuam com o que contaram dele.
 */
import { comAutor, type Executor, schema } from "@aloca/database"
import { type Lista, nada, vistoria as c } from "@aloca/contracts"
import { asc, eq, max } from "drizzle-orm"

import { chaveDoNome } from "../common"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"

async function lerItem(db: Executor, id: number): Promise<c.ItemDoCatalogo> {
  const [item] = await db
    .select({
      id: schema.itemVistoria.id,
      nome: schema.itemVistoria.nome,
      noFormulario: schema.itemVistoria.noFormulario,
      ordem: schema.itemVistoria.ordem,
    })
    .from(schema.itemVistoria)
    .where(eq(schema.itemVistoria.id, id))
  if (!item) throw new NaoEncontrado("O item não está no catálogo. Atualize a tela e tente de novo.")
  return item
}

async function conferirNome(db: Executor, nome: string, exceto?: number) {
  const itens = await db.select({ id: schema.itemVistoria.id, nome: schema.itemVistoria.nome }).from(schema.itemVistoria)
  if (itens.some((i) => i.id !== exceto && chaveDoNome(i.nome) === chaveDoNome(nome))) {
    throw new RegraRecusada("Já existe esse item no catálogo.")
  }
}

export const listarItensVistoria = consulta({
  area: "vistoria",
  entrada: nada,
  async executar(ctx): Promise<Lista<c.ItemDoCatalogo>> {
    const itens = await ctx.db
      .select({
        id: schema.itemVistoria.id,
        nome: schema.itemVistoria.nome,
        noFormulario: schema.itemVistoria.noFormulario,
        ordem: schema.itemVistoria.ordem,
      })
      .from(schema.itemVistoria)
      .orderBy(asc(schema.itemVistoria.ordem), asc(schema.itemVistoria.id))
    return { itens }
  },
})

/** Inclui o item no fim do formulário. */
export const incluirItemVistoria = alteracao({
  area: "vistoria",
  entrada: c.incluirItem,
  async executar(ctx, { nome }): Promise<c.ItemDoCatalogo> {
    await conferirNome(ctx.db, nome)
    const id = await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const [{ ultima }] = await tx.select({ ultima: max(schema.itemVistoria.ordem) }).from(schema.itemVistoria)
      const [novo] = await tx
        .insert(schema.itemVistoria)
        .values({ nome, ordem: (ultima ?? 0) + 1 })
        .returning({ id: schema.itemVistoria.id })
      return novo.id
    })
    return lerItem(ctx.db, id)
  },
})

/** Renomeia. As vistorias anteriores passam a mostrar o nome novo. */
export const renomearItemVistoria = alteracao({
  area: "vistoria",
  entrada: c.renomearItem,
  async executar(ctx, { id, nome }): Promise<c.ItemDoCatalogo> {
    await lerItem(ctx.db, id)
    await conferirNome(ctx.db, nome, id)
    await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx.update(schema.itemVistoria).set({ nome }).where(eq(schema.itemVistoria.id, id)),
    )
    return lerItem(ctx.db, id)
  },
})

function noFormulario(valor: boolean) {
  return alteracao({
    area: "vistoria",
    entrada: c.doItem,
    async executar(ctx, { id }): Promise<c.ItemDoCatalogo> {
      await lerItem(ctx.db, id)
      await comAutor(ctx.db, ctx.usuario.id, (tx) =>
        tx.update(schema.itemVistoria).set({ noFormulario: valor }).where(eq(schema.itemVistoria.id, id)),
      )
      return lerItem(ctx.db, id)
    },
  })
}

/** O item sai do formulário de vistoria, sem apagar o que as vistorias anteriores contaram. */
export const tirarItemDoFormulario = noFormulario(false)

/** O item volta ao formulário de vistoria. */
export const devolverItemAoFormulario = noFormulario(true)
