/**
 * Turnos e faixas de horário (UC04).
 *
 * Os turnos são fixos (Manhã, Tarde e Noite). As faixas são de cada semestre e
 * só mudam no semestre em preparação: as do semestre de trabalho ficam, para
 * não desalinhar as aulas e as reservas já registradas.
 */
import { comAutor, type Executor, schema } from "@aloca/database"
import { cadastros as c, type Lista } from "@aloca/contracts"
import { and, asc, eq, gt } from "drizzle-orm"

import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"

/** `07:00:00` do banco vira `07:00`. */
const horaCurta = (hora: string) => hora.slice(0, 5)

async function lerSemestre(db: Executor, id: number) {
  const [semestre] = await db.select().from(schema.semestre).where(eq(schema.semestre.id, id))
  if (!semestre) throw new NaoEncontrado("Semestre não encontrado. Atualize a tela e tente de novo.")
  return semestre
}

async function lerTurnos(db: Executor, semestreId: number, turnoId?: number): Promise<c.TurnoComFaixas[]> {
  const turnos = await db
    .select()
    .from(schema.turno)
    .where(turnoId === undefined ? undefined : eq(schema.turno.id, turnoId))
    .orderBy(asc(schema.turno.ordem))
  const faixas = await db
    .select()
    .from(schema.faixaHorario)
    .where(eq(schema.faixaHorario.semestreId, semestreId))
    .orderBy(asc(schema.faixaHorario.ordem))
  return turnos.map((turno) => ({
    id: turno.id,
    nome: turno.nome,
    faixas: faixas
      .filter((f) => f.turnoId === turno.id)
      .map((f) => ({ id: f.id, ordem: f.ordem, inicio: horaCurta(f.inicio), fim: horaCurta(f.fim) })),
  }))
}

export const listarTurnos = consulta({
  area: "cadastros",
  entrada: c.listarTurnos,
  async executar(ctx, { semestreId }): Promise<Lista<c.TurnoComFaixas>> {
    await lerSemestre(ctx.db, semestreId)
    return { itens: await lerTurnos(ctx.db, semestreId) }
  },
})

/**
 * Grava as faixas de um turno no semestre em preparação. A faixa que já existe
 * muda de horário e mantém o id, então as aulas e as reservas ligadas a ela
 * continuam ligadas. A que sobra sai, se nada a usa.
 */
export const salvarFaixas = alteracao({
  area: "cadastros",
  entrada: c.salvarFaixas,
  async executar(ctx, { semestreId, turnoId, faixas }): Promise<c.TurnoComFaixas> {
    const semestre = await lerSemestre(ctx.db, semestreId)
    if (semestre.situacao !== "em_preparacao") {
      throw new RegraRecusada(
        `As faixas de horário de ${semestre.codigo} não mudam, para não desalinhar as aulas e reservas já registradas. A edição vale para o semestre em preparação.`,
      )
    }
    const [turno] = await ctx.db.select().from(schema.turno).where(eq(schema.turno.id, turnoId))
    if (!turno) throw new NaoEncontrado("Turno não encontrado.")

    const { faixaHorario } = schema
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      // A faixa é identificada pela ordem no turno do semestre: a que existe muda de horário.
      for (const [i, faixa] of faixas.entries()) {
        await tx
          .insert(faixaHorario)
          .values({ semestreId, turnoId, ordem: i + 1, inicio: faixa.inicio, fim: faixa.fim })
          .onConflictDoUpdate({
            target: [faixaHorario.semestreId, faixaHorario.turnoId, faixaHorario.ordem],
            set: { inicio: faixa.inicio, fim: faixa.fim },
          })
      }
      await tx
        .delete(faixaHorario)
        .where(and(eq(faixaHorario.semestreId, semestreId), eq(faixaHorario.turnoId, turnoId), gt(faixaHorario.ordem, faixas.length)))
    })
    const [salvo] = await lerTurnos(ctx.db, semestreId, turnoId)
    return salvo
  },
})
