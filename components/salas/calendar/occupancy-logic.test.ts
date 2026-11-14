import { afterEach, describe, expect, it } from "vitest"

import { turmas } from "../classes/classes-data"
import { aulasSemSala } from "../fits/fits-data"
import { encaixarAula, resetarEncaixes } from "../fits/fits-store"
import { resetarUsos } from "../uses/uses-store"
import {
  desfazerExcecao,
  registrarRemanejamento,
  registrarTrocaPontual,
  resetarEventualidades,
} from "./eventuality-store"
import { ocupacaoDaSala, reservavelNaCelula, salasLivresEm } from "./occupancy-logic"

/** 15/04/2026 é quarta-feira, dentro do semestre e sem ser feriado. */
const QUARTA = "2026-04-15"

const celula = (codigo: string, periodo: number, turno = "Manhã" as const) =>
  ocupacaoDaSala(codigo, turno, QUARTA, turmas)[periodo - 1]

afterEach(() => {
  resetarEncaixes()
  resetarUsos()
  resetarEventualidades()
})

describe("ocupação de uma sala num dia", () => {
  it("shows the class of the class that owns the room", () => {
    const grade = ocupacaoDaSala("BPRI-1-24", "Manhã", QUARTA, turmas)
    const aulas = grade.filter((c) => c.tipo === "aula" && c.turma === "912C")
    expect(aulas.length).toBeGreaterThan(0)
    expect(aulas[0].detalhe).toBeTruthy()
  })

  it("keeps the fixed use over every slot of the turn", () => {
    const grade = ocupacaoDaSala("BPRI-1-21", "Manhã", QUARTA, turmas)
    expect(grade.every((c) => c.tipo === "fixo")).toBe(true)
    expect(grade[0].texto).toBe("Sala de projetos e monitoria")
  })

  it("puts the reservation on the slots it asked for", () => {
    expect(celula("BPRI-1-07", 1)).toMatchObject({ tipo: "reserva", texto: "Evento" })
    expect(celula("BPRI-1-07", 2).detalhe).toBe("Coordenação de Hotelaria")
  })

  it("frees the slot of a class that will not happen", () => {
    const grade = ocupacaoDaSala("BPRI-1-24", "Manhã", "2026-04-08", turmas)
    expect(grade[1]).toMatchObject({
      tipo: "excecao",
      texto: "Docente em capacitação",
      turma: "912C",
    })
  })

  it("gives the class back when the exception is undone", () => {
    desfazerExcecao("e2")
    const grade = ocupacaoDaSala("BPRI-1-24", "Manhã", "2026-04-08", turmas)
    expect(grade[1]).toMatchObject({ tipo: "aula", turma: "912C" })
  })

  it("says the whole day is a day without class", () => {
    const grade = ocupacaoDaSala("BPRI-1-24", "Manhã", "2026-04-21", turmas)
    expect(grade.every((c) => c.tipo === "sem-aula" && c.texto === "Tiradentes")).toBe(
      true,
    )
  })

  it("marks the room unavailable in the window the inspection wrote", () => {
    const grade = ocupacaoDaSala("BELE-1-02", "Manhã", "2026-04-10", turmas)
    expect(grade.every((c) => c.tipo === "indisponivel")).toBe(true)
    expect(grade[0].detalhe).toBe("Pintura")
  })

  it("moves the class to the other room only on that date", () => {
    registrarTrocaPontual({
      turma: "912C",
      disciplina: "Biologia",
      data: QUARTA,
      turno: "Manhã",
      faixas: [1],
      de: "BPRI-1-24",
      para: "BPRI-1-11",
      motivo: "Projetor quebrado",
    })
    expect(celula("BPRI-1-24", 1)).toMatchObject({
      tipo: "fora",
      texto: "Aula na BPRI-1-11",
    })
    expect(celula("BPRI-1-11", 1)).toMatchObject({ tipo: "aula", turma: "912C" })
  })

  it("refuses to write an eventuality on a date that already went by", () => {
    const recado = registrarTrocaPontual({
      turma: "912C",
      disciplina: "Biologia",
      data: "2026-04-01",
      turno: "Manhã",
      faixas: [1],
      de: "BPRI-1-24",
      para: "BPRI-1-11",
      motivo: "Tentativa",
    })
    expect(recado).toMatchObject({ ok: false })
  })

  it("frees the origin slot and fills the destination slot when moved", () => {
    registrarRemanejamento({
      turma: "912C",
      disciplina: "Biologia",
      data: QUARTA,
      turno: "Manhã",
      faixa: 1,
      sala: "BPRI-1-24",
      dataDestino: "2026-04-16",
      turnoDestino: "Manhã",
      faixaDestino: 6,
      salaDestino: "BPRI-1-11",
      motivo: "Docente no congresso",
    })
    expect(celula("BPRI-1-24", 1).texto).toBe("Aula remanejada")
    expect(
      ocupacaoDaSala("BPRI-1-11", "Manhã", "2026-04-16", turmas)[5],
    ).toMatchObject({ tipo: "aula", turma: "912C" })
  })

  it("shows the class that got a room in Encaixes", () => {
    const aula = aulasSemSala[0]
    encaixarAula(aula, "BPRI-1-11")
    const grade = ocupacaoDaSala("BPRI-1-11", aula.turno, QUARTA, turmas)
    const ocupada = grade.filter((c) => aula.faixas.includes(c.periodo))
    expect(ocupada.every((c) => c.tipo === "aula")).toBe(true)
    expect(ocupada[0].detalhe).toContain("encaixe")
  })
})

describe("faixa que aceita reserva", () => {
  it("accepts the free, empty and out-of-room slots", () => {
    expect(reservavelNaCelula(celula("BPRI-1-11", 1))).toBe(true)
    expect(reservavelNaCelula(celula("BPRI-1-07", 1))).toBe(false)
    expect(reservavelNaCelula(celula("BPRI-1-21", 1))).toBe(false)
  })

  it("does not reserve over a class", () => {
    const grade = ocupacaoDaSala("BPRI-1-24", "Manhã", QUARTA, turmas)
    const aula = grade.find((c) => c.tipo === "aula")
    expect(reservavelNaCelula(aula!)).toBe(false)
  })
})

describe("salas livres numa data", () => {
  it("keeps out the room that has a class in the asked slot", () => {
    const { livres, fora } = salasLivresEm({
      data: QUARTA,
      turno: "Manhã",
      faixas: [1],
      turmas,
    })
    expect(livres.every((l) => l.celulas.every((c) => c.tipo !== "aula"))).toBe(true)
    expect(fora.some((f) => f.sala.codigo === "BPRI-1-24")).toBe(true)
  })

  it("drops the room whose equipment is broken when the class needs it", () => {
    const semFiltro = salasLivresEm({
      data: QUARTA,
      turno: "Manhã",
      faixas: [5],
      turmas,
    })
    const comAr = salasLivresEm({
      data: QUARTA,
      turno: "Manhã",
      faixas: [5],
      turmas,
      filtro: { cadeiras: null, bloco: "", tipo: "", itens: ["Ar-condicionado"] },
    })
    expect(
      semFiltro.livres.some((l) => l.sala.codigo === "BPRI-1-07"),
    ).toBe(true)
    expect(comAr.livres.some((l) => l.sala.codigo === "BPRI-1-07")).toBe(false)
    expect(
      comAr.fora.find((f) => f.sala.codigo === "BPRI-1-07")?.motivo,
    ).toBe("Ar-condicionado com defeito")
  })

  it("drops the room that is too small for the class", () => {
    const { livres, fora } = salasLivresEm({
      data: QUARTA,
      turno: "Manhã",
      faixas: [5],
      turmas,
      filtro: { cadeiras: 40, bloco: "", tipo: "", itens: [] },
    })
    expect(livres.every((l) => l.sala.cadeiras === null || l.sala.cadeiras >= 40)).toBe(
      true,
    )
    expect(fora.some((f) => f.sala.codigo === "BPRI-1-21")).toBe(true)
  })
})
