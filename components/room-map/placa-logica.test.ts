import { beforeEach, describe, expect, it } from "vitest"

import { turmas as fixture, type Turno } from "../classes/classes-data"
import { docentePorDisciplina } from "../classes/detail-data"
import { aulasSemSala } from "../fits/fits-data"
import { encaixarAula, resetarEncaixes, salasDadasAtuais } from "../fits/fits-store"
import { salaAtual } from "../registry/registry-store"
import { registrarUsoFixo, resetarUsos } from "../uses/uses-store"

import {
  fimDaFaixa,
  horarioDe,
  linhasDaPlaca,
  ocorrenciasDaSala,
  rotuloDoIntervalo,
  turnosComAula,
  type CelulaPlaca,
} from "./placa-logica"

const sala = (codigo: string) => salaAtual(codigo)!
const linhas = (turno: Turno, codigo: string) =>
  linhasDaPlaca({ sala: sala(codigo), turno, turmas: fixture, encaixes: salasDadasAtuais() })
const ocupadas = (turno: Turno, codigo: string): CelulaPlaca[] =>
  linhas(turno, codigo).flatMap((l) =>
    l.celulas.flatMap((c) => (c && c.tipo === "bloco" ? [c.celula] : [])),
  )
const cobertos = (turno: Turno, codigo: string) =>
  ocupadas(turno, codigo).reduce((total, c) => total + c.span, 0)

beforeEach(() => {
  resetarEncaixes()
  resetarUsos()
})

describe("horário da faixa", () => {
  it("writes the hour the way the sheet does", () => {
    expect(horarioDe("7h00")).toBe("7:00")
    expect(horarioDe("11h30")).toBe("11:30")
  })

  it("ends the slot 50 minutes after it starts", () => {
    expect(fimDaFaixa("7h00")).toBe("7:50")
    expect(fimDaFaixa("11h30")).toBe("12:20")
  })

  it("names the break between two turns", () => {
    expect(rotuloDoIntervalo("Manhã", "Tarde")).toBe("Intervalo entre turnos · 12:20 às 13:30")
  })

  it("keeps quiet about a break that would come out backwards", () => {
    expect(rotuloDoIntervalo("Tarde", "Noite")).toBe("Intervalo entre turnos")
  })
})

describe("linhasDaPlaca", () => {
  it("shows the class the room is the reference for", () => {
    const celulas = ocupadas("Manhã", "BPRI-1-24")
    expect(celulas.length).toBeGreaterThan(0)
    expect(celulas.every((c) => c.sub === "912C")).toBe(true)
    expect(celulas.every((c) => !c.fixo)).toBe(true)
  })

  it("names the subject and the teacher of each lesson", () => {
    const [primeira] = ocupadas("Manhã", "BPRI-1-24")
    expect(primeira.disciplina).not.toBe("")
    expect(primeira.docente).toBe(docentePorDisciplina[primeira.disciplina])
  })

  it("puts the fixed use in every slot of the turn", () => {
    registrarUsoFixo(
      { sala: "BPRI-2-20", turno: "Manhã", atividade: "Semana da engenharia" },
      [],
    )
    expect(cobertos("Manhã", "BPRI-2-20")).toBe(30)
    expect(ocupadas("Manhã", "BPRI-2-20").every((c) => c.fixo)).toBe(true)
    expect(ocupadas("Manhã", "BPRI-2-20").every((c) => c.span === 6)).toBe(true)
  })

  it("shows an encaixe in the room it was placed in", () => {
    const aula = aulasSemSala.find((a) => a.disciplina === "Física")!
    encaixarAula(aula, "BPRI-2-05")
    const celulas = linhas(aula.turno, "BPRI-2-05")
      .filter((l) => aula.faixas.includes(l.periodo))
      .flatMap((l) => l.celulas.flatMap((c) => (c && c.tipo === "bloco" ? [c.celula] : [])))
    expect(celulas.some((c) => c.disciplina === "Física")).toBe(true)
  })

  it("joins consecutive slots of the same subject into one cell", () => {
    const ocupados = ocorrenciasDaSala(sala("BPRI-1-24"), "Manhã", fixture, {})
      .flat()
      .filter(Boolean).length
    expect(cobertos("Manhã", "BPRI-1-24")).toBe(ocupados)
    expect(Math.max(...ocupadas("Manhã", "BPRI-1-24").map((c) => c.span))).toBeGreaterThan(1)
  })

  it("keeps a cell for every day of every slot", () => {
    for (const linha of linhas("Manhã", "BPRI-1-24")) {
      expect(linha.celulas.length).toBe(5)
    }
  })

  it("writes start and end of each slot", () => {
    expect(linhas("Manhã", "BPRI-1-24")[0]).toMatchObject({
      periodo: 1,
      inicio: "7:00",
      fim: "7:50",
    })
  })

  it("leaves a room nothing to show in a turn it is not used in", () => {
    expect(ocupadas("Noite", "BPRI-1-11").length).toBe(0)
  })
})

describe("turnosComAula", () => {
  it("lists the turns the room is used in", () => {
    expect(turnosComAula({ sala: sala("BPRI-1-24"), turmas: fixture, encaixes: {} })).toEqual([
      "Manhã",
    ])
  })

  it("counts a fixed use as using the room", () => {
    registrarUsoFixo({ sala: "BPRI-2-20", turno: "Tarde", atividade: "Projeto transversal" }, [])
    expect(turnosComAula({ sala: sala("BPRI-2-20"), turmas: fixture, encaixes: {} })).toContain(
      "Tarde",
    )
  })

  it("says nothing about a room nobody uses", () => {
    expect(turnosComAula({ sala: sala("BPRI-1-11"), turmas: fixture, encaixes: {} })).toEqual([])
  })
})
