/**
 * Agenda acadêmica (UC29; RF118; RN51, RN52, RN56).
 *
 * A agenda não é gravada: sai de `uso_da_sala`, que já aplica a grade com a
 * sala vigente na data, o dia sem aula, a indisponibilidade, as exceções, as
 * trocas de sala numa data, os remanejamentos e as reservas, nessa ordem
 * (RN52). As ocorrências dizem por que uma faixa ficou livre.
 */
import { type Executor, schema, usosDaSala } from "@aloca/database"
import { disponibilidade as c } from "@aloca/contracts"
import { and, eq, gte, inArray, isNull, lte, or } from "drizzle-orm"

import { hoje } from "../common"
import { NaoEncontrado } from "../errors"
import { consulta } from "../operation"
import { diaDaSemana, lerFaixas, salaDaAgenda, salasDaAgenda, turnosDasFaixas } from "./common"
import { type Chegada, chegadasNaData, type Ocorrencia, ocorrenciasNaData, type OcorrenciasDaData } from "./occurrences"

/** As turmas que têm a sala como sala de referência na data, pela vigência (RN23). */
async function turmasDeReferencia(db: Executor, semestreId: number, data: string, salaIds: number[]) {
  if (salaIds.length === 0) return []
  const { turmaSalaReferencia: v, turma } = schema
  return db
    .select({ salaId: v.salaId, turma: { id: turma.id, nome: turma.nome, turnoId: turma.turnoId } })
    .from(v)
    .innerJoin(turma, eq(turma.id, v.turmaId))
    .where(
      and(
        eq(turma.semestreId, semestreId),
        inArray(v.salaId, salaIds),
        lte(v.vigenteDesde, data),
        or(isNull(v.vigenteAte), gte(v.vigenteAte, data)),
      ),
    )
}

/** Por que a turma da sala de referência não está nela (RN32). */
export function foraDaSalaDe(oc: Ocorrencia, salaId: number): c.LiberacaoNaAgenda | null {
  if (oc.salas.some((s) => s.id === salaId)) return null
  return {
    tipo: "turma_fora_da_sala",
    turma: { id: oc.turma.id, nome: oc.turma.nome },
    disciplina: oc.disciplina,
    motivo: oc.foraDaSala ?? (oc.salas.length ? "outra_sala" : "sem_sala"),
    sala: oc.salas[0]?.codigo ?? null,
  }
}

/** A faixa que a eventualidade liberou na sala de origem (RN34). */
function liberadaPor(oc: Ocorrencia): c.LiberacaoNaAgenda | null {
  const ev = oc.eventualidade
  if (!ev) return null
  const turma = { id: oc.turma.id, nome: oc.turma.nome }
  switch (ev.tipo) {
    case "turma_fora":
      return { tipo: "turma_fora", eventualidadeId: ev.id, turma, motivo: ev.motivo }
    case "aula_nao_ocorre":
      return { tipo: "aula_nao_ocorre", eventualidadeId: ev.id, turma, disciplina: oc.disciplina, motivo: ev.motivo }
    case "troca_na_data":
      return { tipo: "troca_na_data", eventualidadeId: ev.id, turma, disciplina: oc.disciplina, salaDestino: ev.salaDestino?.codigo ?? null, motivo: ev.motivo }
    case "remanejamento":
      return {
        tipo: "remanejamento",
        eventualidadeId: ev.id,
        turma,
        disciplina: oc.disciplina,
        para: { data: ev.dataDestino!, sala: ev.salaDestino?.codigo ?? null, faixas: ev.faixasDestino },
        motivo: ev.motivo,
      }
  }
}

/**
 * A agenda de cada sala na data, nas faixas pedidas: os usos de `uso_da_sala`
 * com o que a tela mostra, e o que deixou cada faixa livre.
 */
export async function agendaDasSalas(
  db: Executor,
  data: string,
  salas: readonly c.SalaDaAgenda[],
  faixas: readonly c.FaixaResumida[],
  dados: OcorrenciasDaData,
  chegadas: Chegada[],
): Promise<Map<number, c.CelulaDaAgenda[]>> {
  const resultado = new Map<number, c.CelulaDaAgenda[]>()
  const faixaIds = new Set(faixas.map((f) => f.id))
  const usosPorSala = new Map<number, Awaited<ReturnType<typeof usosDaSala>>>()
  for (const s of salas) usosPorSala.set(s.id, (await usosDaSala(db, s.id, data, data)).filter((u) => faixaIds.has(u.faixaHorarioId)))
  const todos = [...usosPorSala.values()].flat()
  const ids = (tipo: c.TipoDeUso) => [...new Set(todos.filter((u) => u.tipo === tipo).map((u) => u.referenciaId))]

  const [trocas, fixos, indisponiveis, reservas, referencias] = await Promise.all([
    // A troca vem da eventualidade, e não da ocorrência: ela ocupa a sala mesmo que a aula tenha saído da grade (RN57).
    ids("troca_na_data").length
      ? db
          .select({
            id: schema.eventualidade.id,
            motivo: schema.eventualidade.motivo,
            disciplina: schema.disciplina.nome,
            turma: { id: schema.turma.id, nome: schema.turma.nome },
          })
          .from(schema.eventualidade)
          .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.eventualidade.disciplinaTurmaId))
          .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
          .innerJoin(schema.turma, eq(schema.turma.id, schema.disciplinaTurma.turmaId))
          .where(inArray(schema.eventualidade.id, ids("troca_na_data")))
      : Promise.resolve([]),
    ids("uso_fixo").length
      ? db.select({ id: schema.usoFixo.id, atividade: schema.usoFixo.atividade }).from(schema.usoFixo).where(inArray(schema.usoFixo.id, ids("uso_fixo")))
      : Promise.resolve([]),
    ids("indisponivel").length
      ? db
          .select({ id: schema.indisponibilidadeSala.id, motivo: schema.indisponibilidadeSala.motivo })
          .from(schema.indisponibilidadeSala)
          .where(inArray(schema.indisponibilidadeSala.id, ids("indisponivel")))
      : Promise.resolve([]),
    ids("reserva").length
      ? db
          .select({
            id: schema.reserva.id,
            finalidade: schema.reserva.finalidade,
            responsavel: schema.reserva.responsavelNome,
            participantes: schema.reserva.participantesPrevistos,
          })
          .from(schema.reserva)
          .where(inArray(schema.reserva.id, ids("reserva")))
      : Promise.resolve([]),
    dados.semestre && !dados.diaSemAula ? turmasDeReferencia(db, dados.semestre.id, data, salas.map((s) => s.id)) : Promise.resolve([]),
  ])

  for (const sala of salas) {
    const usos = usosPorSala.get(sala.id)!
    const celulas = faixas.map((faixa): c.CelulaDaAgenda => {
      const daFaixa: c.UsoNaAgenda[] = []
      for (const u of usos.filter((x) => x.faixaHorarioId === faixa.id)) {
        if (u.tipo === "aula") {
          // `uso_da_sala` e as ocorrências leem a aula pelas mesmas condições: a aula da sala está entre elas.
          const oc = dados.ocorrencias.find((o) => o.aulaId === u.referenciaId && o.faixa.id === faixa.id)!
          daFaixa.push({
            tipo: "aula",
            aulaId: u.referenciaId,
            turma: { id: oc.turma.id, nome: oc.turma.nome },
            disciplina: oc.disciplina,
            origem: oc.salas.find((s) => s.id === sala.id)!.origem,
          })
        } else if (u.tipo === "troca_na_data") {
          const troca = trocas.find((t) => t.id === u.referenciaId)!
          const oc = dados.ocorrencias.find((o) => o.eventualidade?.id === u.referenciaId)
          daFaixa.push({
            tipo: "troca_na_data",
            eventualidadeId: u.referenciaId,
            turma: troca.turma,
            disciplina: troca.disciplina,
            salaDeOrigem: oc?.salas[0]?.codigo ?? null,
            motivo: troca.motivo,
          })
        } else if (u.tipo === "remanejamento") {
          const chegada = chegadas.find((x) => x.eventualidadeId === u.referenciaId)!
          daFaixa.push({
            tipo: "remanejamento",
            eventualidadeId: u.referenciaId,
            turma: chegada.turma,
            disciplina: chegada.disciplina,
            de: chegada.de,
            motivo: chegada.motivo,
          })
        } else if (u.tipo === "uso_fixo") {
          daFaixa.push({ tipo: "uso_fixo", usoFixoId: u.referenciaId, atividade: fixos.find((f) => f.id === u.referenciaId)!.atividade })
        } else if (u.tipo === "indisponivel") {
          daFaixa.push({ tipo: "indisponivel", indisponibilidadeId: u.referenciaId, motivo: indisponiveis.find((i) => i.id === u.referenciaId)!.motivo })
        } else {
          const r = reservas.find((x) => x.id === u.referenciaId)!
          daFaixa.push({
            tipo: "reserva",
            reservaId: u.referenciaId,
            finalidade: r.finalidade,
            responsavel: r.responsavel,
            participantesPrevistos: r.participantes,
          })
        }
      }

      // O que a grade teria nesta sala e a eventualidade tirou; e a turma da sala de referência fora dela.
      const livrePor: c.LiberacaoNaAgenda[] = []
      for (const oc of dados.ocorrencias) {
        if (oc.faixa.id !== faixa.id || !oc.salas.some((s) => s.id === sala.id)) continue
        const liberacao = liberadaPor(oc)
        if (liberacao) livrePor.push(liberacao)
      }
      for (const { turma } of referencias.filter((r) => r.salaId === sala.id && r.turma.turnoId === faixa.turnoId)) {
        const daTurma = dados.ocorrencias.filter((o) => o.turma.id === turma.id && o.faixa.id === faixa.id)
        if (daTurma.length === 0) livrePor.push({ tipo: "aula_vaga", turma: { id: turma.id, nome: turma.nome } })
        for (const oc of daTurma) {
          const fora = foraDaSalaDe(oc, sala.id)
          if (fora) livrePor.push(fora)
        }
      }
      return { faixaId: faixa.id, usos: daFaixa, livrePor }
    })
    resultado.set(sala.id, celulas)
  }
  return resultado
}

/** A célula envolve a turma: aula dela, ou faixa que ela deixou livre. */
function envolve(celula: c.CelulaDaAgenda, turmaId: number) {
  return (
    celula.usos.some((u) => "turma" in u && u.turma.id === turmaId) || celula.livrePor.some((l) => l.turma.id === turmaId)
  )
}

/** A agenda de um dia: cada sala ativa por faixa de horário, com os usos e as eventualidades (RF118). */
export const agendaDoDia = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.agendaDoDia,
  async executar(ctx, { data, turnoId, blocoId, salaId, turmaId }): Promise<c.AgendaDoDia> {
    const dados = await ocorrenciasNaData(ctx.db, data)
    const faixas = dados.semestre ? await lerFaixas(ctx.db, { semestreId: dados.semestre.id, turnoId }) : []
    const salas = (await salasDaAgenda(ctx.db, { blocoId, ids: salaId ? [salaId] : undefined })).filter((s) => salaId || !s.desativada)
    if (salaId && salas.length === 0) throw new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
    const chegadas = dados.semestre ? await chegadasNaData(ctx.db, data) : []
    const celulas = await agendaDasSalas(ctx.db, data, salas, faixas, dados, chegadas)
    const linhas = salas
      .map((s) => ({ sala: salaDaAgenda(s), celulas: celulas.get(s.id)! }))
      .filter((l) => !turmaId || l.celulas.some((celula) => envolve(celula, turmaId)))
    return {
      data,
      diaDaSemana: diaDaSemana(data),
      semestre: dados.semestre && { id: dados.semestre.id, codigo: dados.semestre.codigo },
      diaSemAula: dados.diaSemAula,
      soConsulta: data < hoje(),
      turnos: turnosDasFaixas(faixas),
      salas: linhas,
    }
  },
})
