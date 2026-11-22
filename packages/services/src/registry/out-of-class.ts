/**
 * Disciplinas fora da sala (UC05, RN32): as que não usam a sala de referência
 * da turma, como Educação Física.
 */
import { comAutor, schema } from "@aloca/database"
import { cadastros as c, type Lista, nada } from "@aloca/contracts"
import { eq } from "drizzle-orm"

import { chaveDoNome, porNome } from "../common"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"

export const listarDisciplinasForaDaSala = consulta({
  area: "cadastros",
  entrada: nada,
  async executar(ctx): Promise<Lista<c.DisciplinaForaDaSala>> {
    const linhas = await ctx.db
      .select({ id: schema.disciplinaForaDaSala.id, nome: schema.disciplinaForaDaSala.nome })
      .from(schema.disciplinaForaDaSala)
    return { itens: linhas.sort(porNome((d) => d.nome)) }
  },
})

export const incluirDisciplinaForaDaSala = alteracao({
  area: "cadastros",
  entrada: c.incluirDisciplinaForaDaSala,
  async executar(ctx, { nome }): Promise<c.DisciplinaForaDaSala> {
    const atuais = await ctx.db.select({ nome: schema.disciplinaForaDaSala.nome }).from(schema.disciplinaForaDaSala)
    if (atuais.some((d) => chaveDoNome(d.nome) === chaveDoNome(nome))) throw new RegraRecusada(`${nome} já está na lista.`)
    return comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const [nova] = await tx
        .insert(schema.disciplinaForaDaSala)
        .values({ nome })
        .returning({ id: schema.disciplinaForaDaSala.id, nome: schema.disciplinaForaDaSala.nome })
      return nova
    })
  },
})

/** Tira da lista: a disciplina volta a usar a sala de referência da turma. */
export const removerDisciplinaForaDaSala = alteracao({
  area: "cadastros",
  entrada: c.daDisciplinaForaDaSala,
  async executar(ctx, { id }): Promise<void> {
    const removidas = await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx
        .delete(schema.disciplinaForaDaSala)
        .where(eq(schema.disciplinaForaDaSala.id, id))
        .returning({ id: schema.disciplinaForaDaSala.id }),
    )
    if (removidas.length === 0) throw new NaoEncontrado("A disciplina não está mais na lista. Atualize a tela.")
  },
})
