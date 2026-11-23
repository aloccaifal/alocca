/**
 * Descrição dos usos de uma sala (glossário: Uso), para as prévias e os avisos
 * de conflito (RN31, RN40).
 */
import { type Executor, schema, type UsoDaSala } from "@aloca/database"
import { disponibilidade as c } from "@aloca/contracts"
import { eq, inArray } from "drizzle-orm"

import { faixaResumida, lerFaixas } from "./common"

async function aulasDescritas(db: Executor, ids: number[]) {
  if (ids.length === 0) return new Map<number, string>()
  const { aula, disciplinaTurma, disciplina, turma } = schema
  const linhas = await db
    .select({ id: aula.id, disciplina: disciplina.nome, turma: turma.nome })
    .from(aula)
    .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, aula.disciplinaTurmaId))
    .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
    .innerJoin(turma, eq(turma.id, disciplinaTurma.turmaId))
    .where(inArray(aula.id, ids))
  return new Map(linhas.map((l) => [l.id, `${l.turma} · ${l.disciplina}`]))
}

async function eventualidadesDescritas(db: Executor, ids: number[]) {
  if (ids.length === 0) return new Map<number, string>()
  const { eventualidade, disciplinaTurma, disciplina, turma } = schema
  const linhas = await db
    .select({ id: eventualidade.id, tipo: eventualidade.tipo, disciplina: disciplina.nome, turma: turma.nome })
    .from(eventualidade)
    .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, eventualidade.disciplinaTurmaId))
    .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
    .innerJoin(turma, eq(turma.id, disciplinaTurma.turmaId))
    .where(inArray(eventualidade.id, ids))
  return new Map(
    linhas.map((l) => [l.id, `${l.turma} · ${l.disciplina} (${l.tipo === "troca_na_data" ? "troca de sala nesta data" : "aula remanejada"})`]),
  )
}

/** "912C · Física", "Uso fixo: Monitoria", "Reserva: Evento (Coordenação de Hotelaria)". */
export async function descreverUsos(db: Executor, usos: UsoDaSala[], faixas: Map<number, c.FaixaResumida> = new Map()): Promise<c.UsoNaFaixa[]> {
  if (usos.length === 0) return []
  const ids = (tipos: c.TipoDeUso[]) => [...new Set(usos.filter((u) => tipos.includes(u.tipo)).map((u) => u.referenciaId))]
  const faltam = [...new Set(usos.map((u) => u.faixaHorarioId))].filter((id) => !faixas.has(id))
  const todas = new Map(faixas)
  for (const f of await lerFaixas(db, { ids: faltam })) todas.set(f.id, faixaResumida(f))

  const [aulas, eventualidades, fixos, indisponiveis, reservas] = await Promise.all([
    aulasDescritas(db, ids(["aula"])),
    eventualidadesDescritas(db, ids(["troca_na_data", "remanejamento"])),
    ids(["uso_fixo"]).length
      ? db.select({ id: schema.usoFixo.id, atividade: schema.usoFixo.atividade }).from(schema.usoFixo).where(inArray(schema.usoFixo.id, ids(["uso_fixo"])))
      : Promise.resolve([]),
    ids(["indisponivel"]).length
      ? db
          .select({ id: schema.indisponibilidadeSala.id, motivo: schema.indisponibilidadeSala.motivo })
          .from(schema.indisponibilidadeSala)
          .where(inArray(schema.indisponibilidadeSala.id, ids(["indisponivel"])))
      : Promise.resolve([]),
    ids(["reserva"]).length
      ? db
          .select({ id: schema.reserva.id, finalidade: schema.reserva.finalidade, responsavel: schema.reserva.responsavelNome })
          .from(schema.reserva)
          .where(inArray(schema.reserva.id, ids(["reserva"])))
      : Promise.resolve([]),
  ])

  return usos.map((u) => {
    let descricao: string
    switch (u.tipo) {
      case "aula":
        descricao = aulas.get(u.referenciaId) ?? "Aula"
        break
      case "troca_na_data":
      case "remanejamento":
        descricao = eventualidades.get(u.referenciaId) ?? c.ROTULO_DO_USO[u.tipo]
        break
      case "uso_fixo":
        descricao = `Uso fixo: ${fixos.find((f) => f.id === u.referenciaId)?.atividade ?? "atividade não letiva"}`
        break
      case "indisponivel":
        descricao = `Sala indisponível: ${indisponiveis.find((i) => i.id === u.referenciaId)?.motivo ?? "manutenção"}`
        break
      case "reserva": {
        const r = reservas.find((x) => x.id === u.referenciaId)
        descricao = r ? `Reserva: ${c.ROTULO_DA_FINALIDADE[r.finalidade]} (${r.responsavel})` : "Reserva"
        break
      }
    }
    return { faixa: todas.get(u.faixaHorarioId)!, tipo: u.tipo, referenciaId: u.referenciaId, descricao }
  })
}
