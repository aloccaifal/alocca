/**
 * Dias sem aula (UC01, RN36): feriado, ponto facultativo ou dia em que o campus
 * não tem aula. Na data, a grade regular não acontece e a sala fica livre para
 * reserva.
 */
import { comAutor, schema } from "@aloca/database"
import { type Lista, semestres as c } from "@aloca/contracts"
import { and, asc, eq, gte, lte } from "drizzle-orm"

import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { lerSemestre } from "./semesters"

const campos = {
  id: schema.diaSemAula.id,
  semestreId: schema.diaSemAula.semestreId,
  data: schema.diaSemAula.data,
  motivo: schema.diaSemAula.motivo,
}

export const listarDiasSemAula = consulta({
  area: "semestres",
  entrada: c.listarDiasSemAula,
  async executar(ctx, { semestreId }): Promise<Lista<c.DiaSemAula>> {
    await lerSemestre(ctx.db, semestreId)
    const itens = await ctx.db
      .select(campos)
      .from(schema.diaSemAula)
      .where(eq(schema.diaSemAula.semestreId, semestreId))
      .orderBy(asc(schema.diaSemAula.data))
    return { itens }
  },
})

/** Marca o dia no semestre em que ele cai. O semestre encerrado não muda. */
export const marcarDiaSemAula = alteracao({
  area: "semestres",
  entrada: c.marcarDiaSemAula,
  async executar(ctx, { data, motivo }): Promise<c.DiaSemAula> {
    return comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      // O semestre é lido com a linha travada: uma mudança de datas ao mesmo tempo espera
      // esta gravação, e o dia não fica fora do semestre.
      const [semestre] = await tx
        .select()
        .from(schema.semestre)
        .where(and(lte(schema.semestre.inicio, data), gte(schema.semestre.fim, data)))
        .for("update")
      if (!semestre) throw new RegraRecusada(`O dia ${data.split("-").reverse().join("/")} não cai em nenhum semestre cadastrado.`)
      if (semestre.situacao === "encerrado") throw new RegraRecusada(`O semestre ${semestre.codigo} já foi encerrado.`)
      const [marcado] = await tx
        .select({ id: schema.diaSemAula.id })
        .from(schema.diaSemAula)
        .where(and(eq(schema.diaSemAula.semestreId, semestre.id), eq(schema.diaSemAula.data, data)))
      if (marcado) throw new RegraRecusada("Este dia já está marcado como dia sem aula.")
      const [novo] = await tx.insert(schema.diaSemAula).values({ semestreId: semestre.id, data, motivo }).returning(campos)
      return novo
    })
  },
})

export const desmarcarDiaSemAula = alteracao({
  area: "semestres",
  entrada: c.doDiaSemAula,
  async executar(ctx, { id }): Promise<void> {
    const [dia] = await ctx.db.select().from(schema.diaSemAula).where(eq(schema.diaSemAula.id, id))
    if (!dia) throw new NaoEncontrado("Este dia não está marcado. Atualize a tela.")
    const semestre = await lerSemestre(ctx.db, dia.semestreId)
    if (semestre.situacao === "encerrado") throw new RegraRecusada(`O semestre ${semestre.codigo} já foi encerrado.`)
    await comAutor(ctx.db, ctx.usuario.id, (tx) => tx.delete(schema.diaSemAula).where(eq(schema.diaSemAula.id, id)))
  },
})
