/**
 * Blocos (UC20, RN08).
 */
import { comAutor, type Executor, schema } from "@aloca/database"
import { cadastros as c, type Lista, nada } from "@aloca/contracts"
import { asc, count, eq } from "drizzle-orm"

import { listaPorExtenso } from "../availability/common"
import { chaveDoNome } from "../common"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"

async function lerBlocos(db: Executor, id?: number): Promise<c.BlocoDaLista[]> {
  const { bloco, sala } = schema
  return db
    .select({ id: bloco.id, sigla: bloco.sigla, nome: bloco.nome, salas: count(sala.id) })
    .from(bloco)
    .leftJoin(sala, eq(sala.blocoId, bloco.id))
    .where(id === undefined ? undefined : eq(bloco.id, id))
    .groupBy(bloco.id)
    .orderBy(asc(bloco.sigla))
}

async function lerBloco(db: Executor, id: number) {
  const [bloco] = await lerBlocos(db, id)
  if (!bloco) throw new NaoEncontrado("Bloco não encontrado. Atualize a tela e tente de novo.")
  return bloco
}

async function conferirNome(db: Executor, nome: string, exceto?: number) {
  const blocos = await db.select({ id: schema.bloco.id, nome: schema.bloco.nome }).from(schema.bloco)
  if (blocos.some((b) => b.id !== exceto && chaveDoNome(b.nome) === chaveDoNome(nome))) {
    throw new RegraRecusada(`Já existe um bloco com o nome ${nome}.`)
  }
}

export const listarBlocos = consulta({
  area: "cadastros",
  entrada: nada,
  async executar(ctx): Promise<Lista<c.BlocoDaLista>> {
    return { itens: await lerBlocos(ctx.db) }
  },
})

export const incluirBloco = alteracao({
  area: "cadastros",
  entrada: c.incluirBloco,
  async executar(ctx, { sigla, nome }): Promise<c.BlocoDaLista> {
    const [existente] = await ctx.db.select({ id: schema.bloco.id }).from(schema.bloco).where(eq(schema.bloco.sigla, sigla))
    if (existente) throw new RegraRecusada(`Já existe o bloco ${sigla}.`)
    await conferirNome(ctx.db, nome)
    const id = await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const [novo] = await tx.insert(schema.bloco).values({ sigla, nome }).returning({ id: schema.bloco.id })
      return novo.id
    })
    return lerBloco(ctx.db, id)
  },
})

/** Muda o nome. A sigla não muda: ela está no código das salas (RN06). */
export const renomearBloco = alteracao({
  area: "cadastros",
  entrada: c.renomearBloco,
  async executar(ctx, { id, nome }): Promise<c.BlocoDaLista> {
    await lerBloco(ctx.db, id)
    await conferirNome(ctx.db, nome, id)
    await comAutor(ctx.db, ctx.usuario.id, (tx) => tx.update(schema.bloco).set({ nome }).where(eq(schema.bloco.id, id)))
    return lerBloco(ctx.db, id)
  },
})

/** "BEDI-1-01 e BEDI-1-02 (desativada)": as salas do bloco, em ordem de código (RF004). */
async function salasLigadas(db: Executor, blocoId: number) {
  const { sala } = schema
  const salas = await db
    .select({ codigo: sala.codigo, situacao: sala.situacao })
    .from(sala)
    .where(eq(sala.blocoId, blocoId))
    .orderBy(asc(sala.codigo))
  return listaPorExtenso(salas.map((s) => (s.situacao === "desativada" ? `${s.codigo} (desativada)` : s.codigo)))
}

/**
 * Exclui o bloco sem salas. Bloco com sala não se exclui (RN08): a recusa
 * lista as salas ligadas (RF004), as que deixaram de existir são desativadas, e
 * o bloco continua no histórico. Os cursos que tinham o bloco como referência
 * ficam sem bloco.
 */
export const excluirBloco = alteracao({
  area: "cadastros",
  entrada: c.doBloco,
  async executar(ctx, { id }): Promise<void> {
    const bloco = await lerBloco(ctx.db, id)
    if (bloco.salas > 0) {
      const umaSo = bloco.salas === 1
      throw new RegraRecusada(
        `O ${bloco.nome} tem ${bloco.salas} ${umaSo ? "sala ligada" : "salas ligadas"}: ${await salasLigadas(ctx.db, id)}. Desative as salas que deixaram de existir; o bloco continua no histórico.`,
        { regra: "RN08" },
      )
    }
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      await tx.update(schema.curso).set({ blocoReferenciaId: null }).where(eq(schema.curso.blocoReferenciaId, id))
      await tx.delete(schema.bloco).where(eq(schema.bloco.id, id))
    })
  },
})
