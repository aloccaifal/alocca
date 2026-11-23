/**
 * Reservas (UC34, UC39): prévia, reserva numa data e em série, alteração,
 * cancelamento, lista e detalhe. As gravações usam datas do 2026.2, de hoje
 * (22/11/2026) em diante.
 */
import { type Executor, schema } from "@aloca/database"
import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import type { Contexto } from "../../src/context"
import type { EntradaInvalida } from "../../src/errors"
import { incluirTurma } from "../../src/allocation/classes"
import { incluirAula } from "../../src/allocation/lessons"
import { alocarSalaDeReferencia } from "../../src/allocation/reference-room"
import { incluirDisciplina } from "../../src/allocation/subjects"
import { agendaDoDia } from "../../src/availability/agenda"
import {
  alterarReserva,
  cancelarReserva,
  cancelarSerie,
  detalharReserva,
  listarReservas,
  previaDaAlteracao,
  previaDaReserva,
  registrarReserva,
} from "../../src/availability/bookings"
import { salasLivres } from "../../src/availability/free-rooms"
import { marcarIndisponibilidade } from "../../src/registry/rooms"
import { marcarDiaSemAula } from "../../src/semesters/school-days"
import { fixarHoje, recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()
fixarHoje()

const SEGUNDA = "2026-11-23"
const QUARTA = "2026-11-25"

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala", valor: string) {
  const t = schema[tabela]
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : schema.sala.codigo
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

/** Faixas de um turno do 2026.2, pela ordem (1 é a 1ª aula). */
async function faixas(db: Executor, turnoId: number, ordens: number[]) {
  const semestreId = await idDe(db, "semestre", "2026.2")
  const linhas = await db
    .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, semestreId), eq(schema.faixaHorario.turnoId, turnoId)))
  return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
}

const dados = {
  responsavelNome: "Coordenação de Informática",
  responsavelVinculo: "setor do campus",
  finalidade: "evento" as const,
  participantesPrevistos: 30,
}

/** Uma reserva numa data, como pré-condição de outro teste. */
async function reservar(ctx: Contexto, db: Executor, sala: string, data: string, turnoId: number, ordens: number[], mais: Partial<typeof dados> = {}) {
  const { reservas } = await registrarReserva(ctx, {
    salaId: await idDe(db, "sala", sala),
    faixaIds: await faixas(db, turnoId, ordens),
    quando: { repeticao: "uma_data", data },
    ...dados,
    ...mais,
    confirmarCapacidade: true,
  })
  return reservas[0]
}

describe("prévia e reserva numa data (UC34; RF074 a RF076; RN31, RN35, RN39)", () => {
  it("previews, asks for confirmation above the capacity and books the room only on that date", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const salaId = await idDe(db, "sala", "BINF-1-07")
      const pedido = { salaId, faixaIds: await faixas(db, 1, [1, 2]), quando: { repeticao: "uma_data" as const, data: QUARTA } }
      const previa = await previaDaReserva(ctx, { ...pedido, participantesPrevistos: 40 })
      expect(previa).toMatchObject({
        sala: { codigo: "BINF-1-07", capacidade: 30 },
        livres: 1,
        datas: [{ data: QUARTA, livre: true, conflitos: [], diaSemAula: null, outrasSalas: [] }],
        capacidade: { participantes: 40, capacidade: 30, situacao: "acima" },
        precisaConfirmar: true,
      })
      expect(previa.avisos).toEqual(["São 40 participantes para 30 cadeiras na BINF-1-07. Confirme para reservar acima da capacidade (RN39)."])

      const erro = await recusa(registrarReserva(ctx, { ...pedido, ...dados, participantesPrevistos: 40 }), "regra")
      expect(erro.regra).toBe("RN39")
      const { reservas, serie, retiradas } = await registrarReserva(ctx, { ...pedido, ...dados, participantesPrevistos: 40, confirmarCapacidade: true })
      expect({ serie, retiradas }).toEqual({ serie: null, retiradas: [] })
      expect(reservas).toMatchObject([
        {
          data: QUARTA,
          sala: { codigo: "BINF-1-07" },
          faixas: [{ ordem: 1, turno: "Manhã" }, { ordem: 2, turno: "Manhã" }],
          responsavel: { nome: "Coordenação de Informática", vinculo: "setor do campus", contato: null },
          finalidade: "evento",
          participantesPrevistos: 40,
          acimaDaCapacidadeConfirmada: true,
          situacao: "ativa",
          cancelamento: null,
          podeMudar: true,
        },
      ])
      // Só naquela data (RN35): na quarta seguinte, a sala segue livre.
      const naData = await agendaDoDia(ctx, { data: QUARTA, salaId, turnoId: 1 })
      expect(naData.salas[0].celulas[0].usos).toMatchObject([{ tipo: "reserva", reservaId: reservas[0].id, finalidade: "evento" }])
      const depois = await agendaDoDia(ctx, { data: "2026-12-02", salaId, turnoId: 1 })
      expect(depois.salas[0].celulas.every((x) => x.usos.length === 0)).toBe(true)
    })
  })

  it("does not ask for confirmation when the participants fit", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const reserva = await reservar(ctx, db, "BINF-1-07", QUARTA, 1, [1], { participantesPrevistos: 30 })
      expect(reserva.acimaDaCapacidadeConfirmada).toBe(false)
      const previa = await previaDaReserva(ctx, {
        salaId: await idDe(db, "sala", "BINF-1-07"),
        faixaIds: await faixas(db, 1, [3]),
        quando: { repeticao: "uma_data", data: QUARTA },
        participantesPrevistos: 30,
      })
      expect(previa).toMatchObject({ capacidade: { situacao: "cabe" }, precisaConfirmar: false, avisos: [] })
    })
  })

  it("refuses a slot the room already uses and says which use (RF075, RN31)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await reservar(ctx, db, "BPRI-1-17", QUARTA, 1, [1], { responsavelNome: "Coordenação de Hotelaria" })
      const pedido = { salaId: await idDe(db, "sala", "BPRI-1-17"), faixaIds: await faixas(db, 1, [1, 2]), quando: { repeticao: "uma_data" as const, data: QUARTA } }
      const previa = await previaDaReserva(ctx, pedido)
      expect(previa.livres).toBe(0)
      expect(previa.datas[0]).toMatchObject({ livre: false, conflitos: [{ tipo: "reserva", descricao: "Reserva: Evento (Coordenação de Hotelaria)", faixa: { ordem: 1 } }] })
      expect(previa.datas[0].outrasSalas.length).toBeGreaterThan(0)
      expect(previa.datas[0].outrasSalas.map((s) => s.codigo)).not.toContain("BPRI-1-17")
      const erro = await recusa(registrarReserva(ctx, { ...pedido, ...dados }), "conflito")
      expect(erro).toMatchObject({ regra: "RN31", message: "A BPRI-1-17 já tem uso em 25/11 nessas faixas de horário (RN31). Abra a prévia de novo e escolha outra sala, data ou faixa." })
      expect(erro.paraATela().conflitos).toMatchObject([{ data: QUARTA, tipo: "reserva" }])
    })
  })

  it("counts the class in the room, which the day without classes frees (RN31, RN36, RN58)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome: "931C" })
      const detalhe = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Matemática" })
      await incluirAula(ctx, { disciplinaTurmaId: detalhe.disciplinas[0].id, diaSemana: 1, faixaIds: await faixas(db, 1, [1, 2]) })
      await alocarSalaDeReferencia(ctx, { turmaId: turma.id, salaId: await idDe(db, "sala", "BPRI-1-24"), confirmarCapacidade: true })

      const naSegunda = { salaId: await idDe(db, "sala", "BPRI-1-24"), faixaIds: await faixas(db, 1, [2, 3]) }
      const comAula = await previaDaReserva(ctx, { ...naSegunda, quando: { repeticao: "uma_data", data: SEGUNDA } })
      expect(comAula.datas[0].conflitos).toMatchObject([{ tipo: "aula", descricao: "931C · Matemática", faixa: { ordem: 2 } }])

      await marcarDiaSemAula(ctx, { data: "2026-11-30", motivo: "Recesso" })
      const semAula = await previaDaReserva(ctx, { ...naSegunda, quando: { repeticao: "uma_data", data: "2026-11-30" } })
      expect(semAula.datas[0]).toMatchObject({ livre: true, diaSemAula: "Recesso" })
      expect(semAula.avisos).toEqual(["30/11 (Recesso) é dia sem aula: as aulas regulares não acontecem (RN58)."])
      const { reservas } = await registrarReserva(ctx, { ...naSegunda, quando: { repeticao: "uma_data", data: "2026-11-30" }, ...dados })
      expect(reservas[0].data).toBe("2026-11-30")
    })
  })

  it("refuses an unavailable room, a deactivated room, a past date and a Sunday (RN11, RN12, RN56)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const bpri111 = await idDe(db, "sala", "BPRI-1-11")
      await marcarIndisponibilidade(ctx, { salaId: bpri111, de: "2026-12-01", ate: "2026-12-04", motivo: "Pintura" })
      const faixaIds = await faixas(db, 2, [1])
      const indisponivel = await previaDaReserva(ctx, { salaId: bpri111, faixaIds, quando: { repeticao: "uma_data", data: "2026-12-02" } })
      expect(indisponivel.datas[0].conflitos).toMatchObject([{ tipo: "indisponivel", descricao: "Sala indisponível: Pintura" }])
      await recusa(registrarReserva(ctx, { salaId: bpri111, faixaIds, quando: { repeticao: "uma_data", data: "2026-12-02" }, ...dados }), "conflito")

      const desativada = await recusa(
        registrarReserva(ctx, { salaId: await idDe(db, "sala", "BPRI-T-01"), faixaIds, quando: { repeticao: "uma_data", data: QUARTA }, ...dados }),
        "regra",
      )
      expect(desativada).toMatchObject({ regra: "RN11", message: "A BPRI-T-01 está desativada e não recebe reservas (RN11)." })
      const passada = await recusa(previaDaReserva(ctx, { salaId: bpri111, faixaIds, quando: { repeticao: "uma_data", data: "2026-11-20" } }), "regra")
      expect(passada).toMatchObject({ regra: "RN56", message: "A data 20/11/2026 já passou: datas passadas são só para consulta (RN56)." })
      const domingo = await recusa(previaDaReserva(ctx, { salaId: bpri111, faixaIds, quando: { repeticao: "uma_data", data: "2026-11-29" } }), "regra")
      expect(domingo.message).toBe("29/11/2026 é domingo: escolha datas de segunda a sábado.")
      const foraDoSemestre = await recusa(previaDaReserva(ctx, { salaId: bpri111, faixaIds, quando: { repeticao: "uma_data", data: "2027-01-11" } }), "regra")
      expect(foraDoSemestre.message).toBe("11/01/2027 fica fora do semestre 2026.2 (03/08/2026 a 18/12/2026), o das faixas de horário.")
    })
  })
})

describe("reserva em série (UC34; RF077 a RF079)", () => {
  it("lists the dates with a use, and books the others or moves them to another room (RF078)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await reservar(ctx, db, "BPRI-2-20", "2026-12-09", 2, [4], { responsavelNome: "Grêmio estudantil" })
      const pedido = {
        salaId: await idDe(db, "sala", "BPRI-2-20"),
        faixaIds: await faixas(db, 2, [3, 4]),
        quando: { repeticao: "toda_semana" as const, de: QUARTA, ate: "2026-12-16" },
      }
      const previa = await previaDaReserva(ctx, pedido)
      expect(previa.datas.map((d) => [d.data, d.livre])).toEqual([
        [QUARTA, true],
        ["2026-12-02", true],
        ["2026-12-09", false],
        ["2026-12-16", true],
      ])
      expect(previa.livres).toBe(3)
      expect(previa.datas[2].conflitos).toMatchObject([{ tipo: "reserva", descricao: "Reserva: Evento (Grêmio estudantil)", faixa: { ordem: 4, turno: "Tarde" } }])
      const outra = previa.datas[2].outrasSalas[0]
      expect(outra).toBeDefined()

      // Sem dizer o que fazer com a data com uso, nada é gravado.
      await recusa(registrarReserva(ctx, { ...pedido, ...dados }), "conflito")
      const semEla = await registrarReserva(ctx, { ...pedido, ...dados, retirar: ["2026-12-09"] })
      expect(semEla.reservas.map((r) => r.data)).toEqual([QUARTA, "2026-12-02", "2026-12-16"])
      expect(semEla.serie).toMatchObject({ tipo: "toda_semana", rotulo: "Toda quarta de 25/11 a 16/12" })
      expect(semEla.retiradas).toEqual(["2026-12-09"])
      expect(new Set(semEla.reservas.map((r) => r.serie?.id))).toEqual(new Set([semEla.serie!.id]))
    })
  })

  it("moves a date with a use to another room, in the same series (RF078)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await reservar(ctx, db, "BPRI-2-20", "2026-12-09", 2, [4])
      const pedido = {
        salaId: await idDe(db, "sala", "BPRI-2-20"),
        faixaIds: await faixas(db, 2, [3, 4]),
        quando: { repeticao: "toda_semana" as const, de: QUARTA, ate: "2026-12-16" },
      }
      const { reservas, serie } = await registrarReserva(ctx, { ...pedido, ...dados, outraSala: [{ data: "2026-12-09", salaId: await idDe(db, "sala", "BPRI-2-05") }] })
      expect(reservas.map((r) => [r.data, r.sala.codigo])).toEqual([
        [QUARTA, "BPRI-2-20"],
        ["2026-12-02", "BPRI-2-20"],
        ["2026-12-09", "BPRI-2-05"],
        ["2026-12-16", "BPRI-2-20"],
      ])
      expect(reservas.every((r) => r.serie?.id === serie!.id)).toBe(true)
      const estranha = await recusa(registrarReserva(ctx, { ...pedido, ...dados, retirar: ["2026-12-10"] }), "regra")
      expect(estranha.message).toBe("10/12/2026 não está entre as datas da reserva.")
    })
  })

  it("gathers loose dates in one series, cancelled together from today on (RF079, RF080)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { reservas, serie } = await registrarReserva(ctx, {
        salaId: await idDe(db, "sala", "BPRI-1-11"),
        faixaIds: await faixas(db, 3, [1, 2]),
        quando: { repeticao: "datas_avulsas", datas: ["2026-12-10", "2026-11-24", "2026-12-01", "2026-11-24"] },
        ...dados,
      })
      expect(reservas.map((r) => r.data)).toEqual(["2026-11-24", "2026-12-01", "2026-12-10"])
      expect(serie).toMatchObject({ tipo: "datas_avulsas", rotulo: "Datas avulsas: 24/11, 01/12 e 10/12" })

      const { itens } = await cancelarSerie(ctx, { serieId: serie!.id, motivo: "Evento adiado" })
      expect(itens).toHaveLength(3)
      expect(itens.every((r) => r.situacao === "cancelada" && r.cancelamento?.motivo === "Evento adiado" && r.cancelamento.por === "Marina Costa")).toBe(true)
      expect(itens.every((r) => !r.podeMudar)).toBe(true)
      const deNovo = await recusa(cancelarSerie(ctx, { serieId: serie!.id, motivo: "Evento adiado" }), "regra")
      expect(deNovo.message).toBe("A série não tem reservas ativas de hoje em diante.")
    })
  })
})

describe("alteração e cancelamento (UC39; RF080; RN41, RN56)", () => {
  /** Três quartas na BPRI-1-17, 3ª e 4ª aulas da manhã. */
  async function serieDeTres(ctx: Contexto, db: Executor) {
    return registrarReserva(ctx, {
      salaId: await idDe(db, "sala", "BPRI-1-17"),
      faixaIds: await faixas(db, 1, [3, 4]),
      quando: { repeticao: "toda_semana", de: QUARTA, ate: "2026-12-09" },
      ...dados,
    })
  }

  it("changes one date without counting the reservation itself as a conflict; it leaves the series", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { reservas } = await serieDeTres(ctx, db)
      const [primeira, segunda] = reservas
      const mesmaFaixa = { escopo: "data" as const, id: segunda.id, salaId: segunda.sala.id, data: segunda.data, faixaIds: segunda.faixas.map((f) => f.id) }
      const previa = await previaDaAlteracao(ctx, mesmaFaixa)
      expect(previa.datas).toMatchObject([{ data: segunda.data, livre: true }])
      const { itens } = await alterarReserva(ctx, { ...mesmaFaixa, ...dados, responsavelNome: "Ana Ribeiro", responsavelVinculo: "docente", finalidade: "reposicao" })
      expect(itens).toMatchObject([{ id: segunda.id, responsavel: { nome: "Ana Ribeiro", vinculo: "docente" }, finalidade: "reposicao", serie: null }])
      // As outras seguem na série.
      expect((await detalharReserva(ctx, { id: primeira.id })).outrasDatasDaSerie.map((r) => r.data)).toEqual(["2026-12-09"])

      // A data muda para a quinta, 5ª aula.
      const movida = await alterarReserva(ctx, { ...mesmaFaixa, data: "2026-12-03", faixaIds: await faixas(db, 1, [5]), ...dados })
      expect(movida.itens).toMatchObject([{ data: "2026-12-03", faixas: [{ ordem: 5 }] }])
      // Para cima de outra reserva, não.
      const sobre = await previaDaAlteracao(ctx, { ...mesmaFaixa, data: primeira.data })
      expect(sobre.datas[0]).toMatchObject({ livre: false, conflitos: [{ tipo: "reserva", referenciaId: primeira.id }, { tipo: "reserva", referenciaId: primeira.id }] })
      await recusa(alterarReserva(ctx, { ...mesmaFaixa, data: primeira.data, ...dados }), "conflito")
    })
  })

  it("changes the series dates from today on, keeping each date, or none of them (RF080)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { reservas } = await serieDeTres(ctx, db)
      const faixaIds = reservas[0].faixas.map((f) => f.id)
      // A BPRI-2-05 está ocupada numa das datas: a série toda fica como estava.
      await reservar(ctx, db, "BPRI-2-05", "2026-12-02", 1, [4])
      const bpri205 = await idDe(db, "sala", "BPRI-2-05")
      await recusa(alterarReserva(ctx, { escopo: "serie", id: reservas[1].id, salaId: bpri205, faixaIds, ...dados }), "conflito")
      expect((await detalharReserva(ctx, { id: reservas[0].id })).sala.codigo).toBe("BPRI-1-17")

      const { itens } = await alterarReserva(ctx, { escopo: "serie", id: reservas[1].id, salaId: await idDe(db, "sala", "BPRI-2-11"), faixaIds, ...dados, participantesPrevistos: 25 })
      expect(itens.map((r) => [r.data, r.sala.codigo, r.participantesPrevistos])).toEqual([
        [QUARTA, "BPRI-2-11", 25],
        ["2026-12-02", "BPRI-2-11", 25],
        ["2026-12-09", "BPRI-2-11", 25],
      ])
      expect(itens.every((r) => r.serie?.id === reservas[0].serie!.id)).toBe(true)
      const sozinha = await reservar(ctx, db, "BPRI-1-04", QUARTA, 1, [1])
      const semSerie = await recusa(alterarReserva(ctx, { escopo: "serie", id: sozinha.id, salaId: sozinha.sala.id, faixaIds, ...dados }), "regra")
      expect(semSerie.message).toBe("A reserva não faz parte de uma série. Altere só esta data.")
    })
  })

  it("cancels with a reason: the reservation stays, and the slot is free again (RN41)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const reserva = await reservar(ctx, db, "BPRI-1-17", QUARTA, 1, [1])
      const semMotivo = (await recusa(cancelarReserva(ctx, { id: reserva.id, motivo: "  " }), "entrada_invalida")) as EntradaInvalida
      expect(semMotivo.campos).toEqual({ motivo: ["Diga o motivo do cancelamento."] })
      const cancelada = await cancelarReserva(ctx, { id: reserva.id, motivo: "Evento adiado pela organização" })
      expect(cancelada).toMatchObject({ situacao: "cancelada", podeMudar: false, cancelamento: { motivo: "Evento adiado pela organização", por: "Marina Costa" } })
      const livres = await salasLivres(ctx, { data: QUARTA, faixaIds: reserva.faixas.map((f) => f.id) })
      expect(livres.salas.map((s) => s.sala.codigo)).toContain("BPRI-1-17")
      await reservar(ctx, db, "BPRI-1-17", QUARTA, 1, [1])
      expect((await recusa(cancelarReserva(ctx, { id: reserva.id, motivo: "De novo" }), "regra")).message).toBe("A reserva já foi cancelada.")
    })
  })

  it("does not change nor cancel a reservation whose date has passed (RN56)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const [passada] = (await listarReservas(ctx, { busca: "Hotelaria" })).itens
      expect(passada).toMatchObject({ data: "2026-04-15", podeMudar: false })
      const erro = await recusa(cancelarReserva(ctx, { id: passada.id, motivo: "Evento adiado" }), "regra")
      expect(erro).toMatchObject({ regra: "RN56", message: "A reserva de 15/04/2026 já passou: datas passadas são só para consulta (RN56)." })
      await recusa(
        alterarReserva(ctx, { escopo: "data", id: passada.id, salaId: passada.sala.id, data: QUARTA, faixaIds: await faixas(db, 1, [1]), ...dados }),
        "regra",
      )
    })
  })
})

describe("lista e detalhe das reservas (UC34, UC39)", () => {
  it("lists the reservations by date, with filters and pages, counting each situation (RF080)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const todas = await listarReservas(ctx, { porPagina: 100 })
      // As 14 do protótipo, com a série "Toda quarta até 13/05" em quatro datas.
      expect(todas).toMatchObject({ total: 17, pagina: 1, porPagina: 100, porSituacao: { ativa: 15, cancelada: 2 } })
      const datas = todas.itens.map((r) => r.data)
      expect(datas).toEqual([...datas].sort())

      const segunda = await listarReservas(ctx, { pagina: 2, porPagina: 5 })
      expect(segunda.itens.map((r) => r.id)).toEqual(todas.itens.slice(5, 10).map((r) => r.id))
      expect((await listarReservas(ctx, { situacao: "cancelada" })).itens.map((r) => r.cancelamento?.motivo).sort()).toEqual([
        "Evento adiado pela organização",
        "Reunião remarcada",
      ])
      expect((await listarReservas(ctx, { busca: "bpri-2-17" })).total).toBe(4)
      expect((await listarReservas(ctx, { busca: "  GRÊMIO estudantil " })).total).toBe(2)
      expect((await listarReservas(ctx, { turnoId: 3 })).total).toBe(todas.itens.filter((r) => r.faixas[0].turnoId === 3).length)
      expect((await listarReservas(ctx, { finalidade: "reposicao" })).total).toBe(6)
      const abril = await listarReservas(ctx, { de: "2026-04-01", ate: "2026-04-30", porPagina: 100 })
      expect(abril.itens.map((r) => r.data)).toEqual(datas.filter((d) => d >= "2026-04-01" && d <= "2026-04-30"))
      // Com a situação, as contagens seguem os outros filtros.
      expect((await listarReservas(ctx, { situacao: "ativa", de: "2026-03-01", ate: "2026-03-31" })).porSituacao).toEqual({ ativa: 2, cancelada: 2 })
    })
  })

  it("details a reservation of a series with the other dates and the room's capacity", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const [primeira] = (await listarReservas(ctx, { busca: "BPRI-2-17" })).itens
      const detalhe = await detalharReserva(ctx, { id: primeira.id })
      expect(detalhe).toMatchObject({
        data: "2026-04-22",
        responsavel: { nome: "Ana Ribeiro", vinculo: "docente" },
        finalidade: "reposicao",
        serie: { tipo: "toda_semana", rotulo: "Toda quarta de 22/04 a 13/05" },
        autorizacaoAnexada: false,
      })
      expect(detalhe.outrasDatasDaSerie.map((r) => r.data)).toEqual(["2026-04-29", "2026-05-06", "2026-05-13"])
      expect(detalhe.registradaEm).toMatch(/^\d{4}-\d{2}-\d{2}T/)
      await recusa(detalharReserva(ctx, { id: 999_999 }), "nao_encontrado")
    })
  })
})

describe("permissão e entrada (RN45)", () => {
  it("refuses whoever has no access, and lets whoever only reads see but not change", async () => {
    await emTransacao(async (db) => {
      const soConsulta = await contextoDe(db, "joana.prado")
      const semAcesso: Contexto = { ...soConsulta, permissoes: { ...soConsulta.permissoes, disponibilidade_e_reservas: "sem_acesso" } }
      const pedido = { salaId: await idDe(db, "sala", "BPRI-1-17"), faixaIds: await faixas(db, 1, [1]), quando: { repeticao: "uma_data" as const, data: QUARTA } }
      await recusa(listarReservas(semAcesso, {}), "sem_permissao")
      await recusa(previaDaReserva(semAcesso, pedido), "sem_permissao")
      await recusa(detalharReserva(semAcesso, { id: 1 }), "sem_permissao")

      expect((await listarReservas(soConsulta, {})).total).toBe(17)
      expect((await previaDaReserva(soConsulta, pedido)).livres).toBe(1)
      await recusa(registrarReserva(soConsulta, { ...pedido, ...dados }), "sem_permissao")
      await recusa(alterarReserva(soConsulta, { escopo: "data", id: 1, salaId: pedido.salaId, data: QUARTA, faixaIds: pedido.faixaIds, ...dados }), "sem_permissao")
      await recusa(cancelarReserva(soConsulta, { id: 1, motivo: "x" }), "sem_permissao")
      await recusa(cancelarSerie(soConsulta, { serieId: 1, motivo: "x" }), "sem_permissao")
    })
  })

  it("says which field is wrong", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const erro = (await recusa(
        registrarReserva(ctx, {
          salaId: 1,
          faixaIds: [],
          quando: { repeticao: "datas_avulsas", datas: [QUARTA] },
          responsavelNome: " ",
          responsavelVinculo: "docente",
          finalidade: "evento",
          participantesPrevistos: 0,
        }),
        "entrada_invalida",
      )) as EntradaInvalida
      expect(erro.campos).toEqual({
        faixaIds: ["Marque ao menos uma faixa de horário."],
        "quando.datas": ["Inclua ao menos duas datas. Para uma data só, use Uma data."],
        responsavelNome: ["Diga quem pediu a reserva: a pessoa ou o setor."],
        participantesPrevistos: ["Informe um número maior que zero."],
      })
      const invertida = (await recusa(
        previaDaReserva(ctx, { salaId: 1, faixaIds: [1], quando: { repeticao: "toda_semana", de: "2026-12-09", ate: QUARTA } }),
        "entrada_invalida",
      )) as EntradaInvalida
      expect(invertida.campos).toEqual({ "quando.ate": ["A data final vem antes da inicial."] })
    })
  })
})
