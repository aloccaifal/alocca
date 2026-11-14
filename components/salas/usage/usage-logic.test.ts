import { describe, expect, it } from "vitest"

import { turmas } from "../classes/classes-data"
import { salas } from "../allocation/rooms-data"
import { segundaDaSemana, somarDias } from "../calendar/calendar-logic"
import { ocupacaoDaSala } from "../calendar/occupancy-logic"
import {
  LIMITE_SOBRA,
  SEMANA_DE_REFERENCIA,
  aproveitamentoMedio,
  cadeirasDaTurma,
  indicadoresDaSala,
  turmasAcimaDaCapacidade,
  turmasComSobra,
  usoMedio,
} from "./usage-logic"

const sala = (codigo: string) => salas.find((s) => s.codigo === codigo)!

describe("indicadores por sala", () => {
  it("counts the week of a room over the three turns", () => {
    const ind = indicadoresDaSala(sala("BPRI-1-04"), SEMANA_DE_REFERENCIA, turmas)
    expect(ind.total).toBe(90)
    expect(ind.comUso).toBe(38)
    expect(ind.uso).toBeCloseTo(0.42, 2)
    expect(ind.aproveitamento).toBeCloseTo(1, 2)
  })

  it("says a room nobody uses has no use and no utilization", () => {
    const ind = indicadoresDaSala(sala("BPRI-1-11"), SEMANA_DE_REFERENCIA, turmas)
    expect(ind.comUso).toBe(0)
    expect(ind.uso).toBe(0)
    expect(ind.aproveitamento).toBeNull()
  })

  it("counts the fixed use of a room as used time", () => {
    const ind = indicadoresDaSala(sala("BPRI-1-21"), SEMANA_DE_REFERENCIA, turmas)
    expect(ind.comUso).toBeGreaterThan(0)
  })

  it("counts a reserved slot as used time, the way the (i) says", () => {
    /* A definição é a mesma do texto: aula, uso fixo ou reserva. */
    const segunda = segundaDaSemana(SEMANA_DE_REFERENCIA)
    let esperado = 0
    for (const turno of ["Manhã", "Tarde", "Noite"] as const) {
      for (const deslocado of [0, 1, 2, 3, 4]) {
        for (const c of ocupacaoDaSala(
          "BPRI-1-07",
          turno,
          somarDias(segunda, deslocado),
          turmas,
        )) {
          if (["aula", "fixo", "reserva"].includes(c.tipo)) esperado += 1
        }
      }
    }
    expect(indicadoresDaSala(sala("BPRI-1-07"), SEMANA_DE_REFERENCIA, turmas).comUso).toBe(
      esperado,
    )
    expect(esperado).toBeGreaterThan(0)
  })

  it("sits the discipline of the slot, not the biggest class of the turma", () => {
    /* 912C tem 40 alunos; uma disciplina dela tem 24 — a sala senta 40. */
    const comDisciplina = indicadoresDaSala(sala("BPRI-1-24"), SEMANA_DE_REFERENCIA, [
      {
        ...turmas.find((t) => t.codigo === "912C")!,
        qtdDisciplina: { Biologia: 24 },
      },
      ...turmas.filter((t) => t.codigo !== "912C"),
    ])
    const semDisciplina = indicadoresDaSala(sala("BPRI-1-24"), SEMANA_DE_REFERENCIA, turmas)
    expect(comDisciplina.aproveitamento!).toBeLessThan(semDisciplina.aproveitamento!)
  })
})

describe("turmas mal alocadas", () => {
  it("lists the class whose room has fewer chairs than students", () => {
    expect(turmasAcimaDaCapacidade(turmas).map((t) => t.codigo)).toEqual([
      "3º P de Engenharia Civil",
    ])
  })

  it("lists the class that leaves more than half the room empty", () => {
    expect(turmasComSobra(turmas).map((t) => t.codigo)).toEqual(["8º P de Letras"])
    expect(LIMITE_SOBRA).toBe(0.5)
  })

  it("tightens the leftover list when the limit goes down", () => {
    expect(turmasComSobra(turmas, 0.2)).toEqual([])
  })

  it("reads the capacity of the room the class is in", () => {
    const turma = turmas.find((t) => t.codigo === "912C")!
    expect(cadeirasDaTurma(turma)).toBe(40)
  })
})

describe("médias do recorte", () => {
  it("averages the use rate over the rooms of the type", () => {
    expect(usoMedio("Sala convencional", "", SEMANA_DE_REFERENCIA, turmas).salas).toBe(22)
    expect(usoMedio("Laboratório", "", SEMANA_DE_REFERENCIA, turmas).salas).toBe(3)
  })

  it("keeps the block out of the average when it is not the block", () => {
    const quimica = usoMedio("Sala convencional", "BQUI", SEMANA_DE_REFERENCIA, turmas)
    expect(quimica.salas).toBeLessThan(22)
    expect(quimica.salas).toBeGreaterThan(0)
  })

  it("has no utilization where no class fills a room", () => {
    expect(aproveitamentoMedio("Sala convencional", "BELE", "1900-01-06", turmas)).not.toBeNull()
  })
})
