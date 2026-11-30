/**
 * Turnos e faixas de horário (UC04).
 *
 * Os turnos são fixos (Manhã, Tarde e Noite). As faixas padrão são da
 * instituição: o semestre novo copia o padrão, e mudar o padrão vale para o
 * semestre de trabalho e o em preparação. Os encerrados guardam as faixas que
 * tinham. A faixa é identificada pela ordem no turno, então a que muda de
 * horário mantém o id, e as aulas, reservas e eventualidades continuam
 * ligadas a ela. Por isso só a última faixa do turno pode sair: tirar uma do
 * meio mudaria o horário das seguintes.
 */
import { comAutor, type Executor, schema, type Transacao } from "@aloca/database"
import { cadastros as c, type Lista, nada } from "@aloca/contracts"
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm"

import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"

/** `07:00:00` do banco vira `07:00`. */
const horaCurta = (hora: string) => hora.slice(0, 5)

type Faixa = { id: number; turnoId: number; ordem: number; inicio: string; fim: string }

async function lerTurnosCom(db: Executor, faixas: Faixa[], turnoId?: number): Promise<c.TurnoComFaixas[]> {
  const turnos = await db
    .select()
    .from(schema.turno)
    .where(turnoId === undefined ? undefined : eq(schema.turno.id, turnoId))
    .orderBy(asc(schema.turno.ordem))
  return turnos.map((turno) => ({
    id: turno.id,
    nome: turno.nome,
    faixas: faixas
      .filter((f) => f.turnoId === turno.id)
      .sort((a, b) => a.ordem - b.ordem)
      .map((f) => ({ id: f.id, ordem: f.ordem, inicio: horaCurta(f.inicio), fim: horaCurta(f.fim) })),
  }))
}

async function lerTurnos(db: Executor, semestreId: number) {
  const faixas = await db.select().from(schema.faixaHorario).where(eq(schema.faixaHorario.semestreId, semestreId))
  return lerTurnosCom(db, faixas)
}

async function lerPadrao(db: Executor, turnoId?: number) {
  const faixas = await db
    .select()
    .from(schema.faixaPadrao)
    .where(turnoId === undefined ? undefined : eq(schema.faixaPadrao.turnoId, turnoId))
  return lerTurnosCom(db, faixas, turnoId)
}

export const listarTurnos = consulta({
  area: "cadastros",
  entrada: c.listarTurnos,
  async executar(ctx, { semestreId }): Promise<Lista<c.TurnoComFaixas>> {
    const [semestre] = await ctx.db.select().from(schema.semestre).where(eq(schema.semestre.id, semestreId))
    if (!semestre) throw new NaoEncontrado("Semestre não encontrado. Atualize a tela e tente de novo.")
    return { itens: await lerTurnos(ctx.db, semestreId) }
  },
})

/** As faixas padrão da instituição, por turno. */
export const listarFaixasPadrao = consulta({
  area: "cadastros",
  entrada: nada,
  async executar(ctx): Promise<Lista<c.TurnoComFaixas>> {
    return { itens: await lerPadrao(ctx.db) }
  },
})

/**
 * Uma mudança das faixas padrão por vez, e a cópia para um semestre novo espera
 * a mudança terminar. Sem isso, o semestre criado durante a edição ficaria com
 * as faixas antigas.
 */
async function travarFaixasPadrao(tx: Transacao) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('aloca:faixas_padrao'))`)
}

/** Copia as faixas padrão para o semestre novo. Sem padrão, o semestre fica sem faixas. */
export async function copiarFaixasPadrao(tx: Transacao, semestreId: number): Promise<void> {
  await travarFaixasPadrao(tx)
  const padrao = await tx.select().from(schema.faixaPadrao)
  if (!padrao.length) return
  await tx
    .insert(schema.faixaHorario)
    .values(padrao.map((f) => ({ semestreId, turnoId: f.turnoId, ordem: f.ordem, inicio: f.inicio, fim: f.fim })))
}

/** Recusa tirar do semestre uma faixa que tem aula, reserva ou eventualidade. */
async function conferirFaixasQueSaem(tx: Transacao, semestre: { id: number; codigo: string }, turno: string, turnoId: number, n: number) {
  const { faixaHorario } = schema
  const saem = await tx
    .select({ id: faixaHorario.id, ordem: faixaHorario.ordem })
    .from(faixaHorario)
    .where(and(eq(faixaHorario.semestreId, semestre.id), eq(faixaHorario.turnoId, turnoId), gt(faixaHorario.ordem, n)))
    .orderBy(asc(faixaHorario.ordem))
  if (!saem.length) return
  const ids = saem.map((f) => f.id)
  const usadas = new Set<number>()
  for (const [tabela, coluna] of [
    [schema.aulaFaixa, schema.aulaFaixa.faixaHorarioId],
    [schema.reservaFaixa, schema.reservaFaixa.faixaHorarioId],
    [schema.eventualidadeOcorrencia, schema.eventualidadeOcorrencia.faixaHorarioId],
    [schema.eventualidadeFaixaDestino, schema.eventualidadeFaixaDestino.faixaHorarioId],
  ] as const) {
    for (const linha of await tx.selectDistinct({ id: coluna }).from(tabela).where(inArray(coluna, ids))) usadas.add(linha.id)
  }
  const primeira = saem.find((f) => usadas.has(f.id))
  if (primeira) {
    throw new RegraRecusada(
      `A ${primeira.ordem}ª aula da ${turno.toLowerCase()} está em uso no semestre ${semestre.codigo} (aulas, reservas ou eventualidades). Mova o que usa essa faixa antes de tirá-la.`,
    )
  }
}

/**
 * Grava as faixas padrão de um turno e aplica a mudança ao semestre de
 * trabalho e ao em preparação, numa transação só. A faixa que já existe muda
 * de horário e mantém o id; a que sobra sai, se nada a usa.
 */
export const salvarFaixasPadrao = alteracao({
  area: "cadastros",
  entrada: c.salvarFaixasPadrao,
  async executar(ctx, { turnoId, faixas }): Promise<c.TurnoComFaixas> {
    const [turno] = await ctx.db.select().from(schema.turno).where(eq(schema.turno.id, turnoId))
    if (!turno) throw new NaoEncontrado("Turno não encontrado.")

    const { faixaHorario, faixaPadrao } = schema
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      await travarFaixasPadrao(tx)
      for (const [i, faixa] of faixas.entries()) {
        await tx
          .insert(faixaPadrao)
          .values({ turnoId, ordem: i + 1, inicio: faixa.inicio, fim: faixa.fim })
          .onConflictDoUpdate({ target: [faixaPadrao.turnoId, faixaPadrao.ordem], set: { inicio: faixa.inicio, fim: faixa.fim } })
      }
      await tx.delete(faixaPadrao).where(and(eq(faixaPadrao.turnoId, turnoId), gt(faixaPadrao.ordem, faixas.length)))

      const alvos = await tx
        .select({ id: schema.semestre.id, codigo: schema.semestre.codigo })
        .from(schema.semestre)
        .where(inArray(schema.semestre.situacao, ["de_trabalho", "em_preparacao"]))
      for (const semestre of alvos) {
        await conferirFaixasQueSaem(tx, semestre, turno.nome, turnoId, faixas.length)
        for (const [i, faixa] of faixas.entries()) {
          await tx
            .insert(faixaHorario)
            .values({ semestreId: semestre.id, turnoId, ordem: i + 1, inicio: faixa.inicio, fim: faixa.fim })
            .onConflictDoUpdate({
              target: [faixaHorario.semestreId, faixaHorario.turnoId, faixaHorario.ordem],
              set: { inicio: faixa.inicio, fim: faixa.fim },
            })
        }
        await tx
          .delete(faixaHorario)
          .where(and(eq(faixaHorario.semestreId, semestre.id), eq(faixaHorario.turnoId, turnoId), gt(faixaHorario.ordem, faixas.length)))
      }
    })
    const [salvo] = await lerPadrao(ctx.db, turnoId)
    return salvo
  },
})
