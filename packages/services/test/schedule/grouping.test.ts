import type { horario } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { groupLessons } from "../../src/schedule/grouping"

function linha(parcial: Partial<horario.AulaImportada>): horario.AulaImportada {
  return {
    schoolClass: "211C",
    turno: "Manhã",
    courseAcronym: "EDI",
    courseName: "Edificações",
    nivel: "Técnico integrado",
    dia: "Segunda",
    order: 1,
    inicio: "07:00",
    fim: "07:50",
    disciplina: "Matemática",
    docente: null,
    lab: null,
    ...parcial,
  }
}

describe("groupLessons", () => {
  it("junta faixas seguidas da mesma disciplina no dia", () => {
    expect(groupLessons([linha({ order: 2 }), linha({ order: 1 })])).toEqual([
      {
        schoolClass: "211C",
        turno: "Manhã",
        courseAcronym: "EDI",
        disciplina: "Matemática",
        dia: "Segunda",
        orders: [1, 2],
        lab: null,
        docentes: [],
        dividida: false,
      },
    ])
  })

  it("faixas com buraco viram duas aulas", () => {
    const grupos = groupLessons([linha({ order: 1 }), linha({ order: 2 }), linha({ order: 4 })])
    expect(grupos.map((g) => g.orders)).toEqual([[1, 2], [4]])
  })

  it("laboratório diferente separa", () => {
    const grupos = groupLessons([linha({ order: 1, lab: "LAB 3" }), linha({ order: 2 })])
    expect(grupos.map((g) => [g.orders, g.lab])).toEqual([
      [[1], "LAB 3"],
      [[2], null],
    ])
  })

  it("disciplinas diferentes na mesma faixa não se juntam", () => {
    const grupos = groupLessons([linha({ order: 3, disciplina: "Física" }), linha({ order: 3, disciplina: "Química" })])
    expect(grupos.map((g) => [g.disciplina, g.orders])).toEqual([
      ["Física", [3]],
      ["Química", [3]],
    ])
  })

  it("linha repetida não repete faixa", () => {
    expect(groupLessons([linha({}), linha({})]).map((g) => g.orders)).toEqual([[1]])
  })

  it("RF021: a mesma disciplina em dois laboratórios na faixa vira dois grupos, cada um com o seu docente", () => {
    const grupos = groupLessons([
      linha({ dia: "Terça", order: 3, docente: "Ana Ribeiro", lab: "LAB. 1-04 (30)" }),
      linha({ dia: "Terça", order: 3, docente: "Bruno Leal", lab: "LAB 1-03 (30)" }),
      linha({ dia: "Terça", order: 4, docente: "Ana Ribeiro", lab: "lab. 1-04 (30)" }),
    ])
    expect(grupos.map((g) => [g.orders, g.lab, g.docentes, g.dividida])).toEqual([
      [[3, 4], "LAB. 1-04 (30)", ["Ana Ribeiro"], true],
      [[3], "LAB 1-03 (30)", ["Bruno Leal"], true],
    ])
  })

  it("a linha sem laboratório na faixa de um laboratório fica no grupo dele", () => {
    const grupos = groupLessons([linha({ docente: "Ana Ribeiro", lab: "LAB 3" }), linha({ docente: "Bruno Leal / Ana Ribeiro" })])
    expect(grupos.map((g) => [g.orders, g.lab, g.docentes, g.dividida])).toEqual([[[1], "LAB 3", ["Ana Ribeiro", "Bruno Leal"], false]])
  })

  it("turno diferente com o mesmo código é outra turma", () => {
    const grupos = groupLessons([linha({}), linha({ turno: "Tarde" })])
    expect(grupos.map((g) => g.turno)).toEqual(["Manhã", "Tarde"])
  })
})
