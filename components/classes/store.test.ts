import { beforeEach, describe, expect, it } from "vitest"

import {
  ajustarSalaDaDisciplina,
  alterarDisciplina,
  avisoAtual,
  definirEstimativa,
  excluirAula,
  excluirDisciplina,
  resetarTurmas,
  salvarAula,
  turmaPorId,
} from "./store"
import { gradeDaTurma } from "./detail-logic"
import type { PropostaAula } from "./lesson-editor"

const proposta = (ajustes: Partial<PropostaAula> = {}): PropostaAula => ({
  disciplina: "Física",
  docente: "Ana Buarque",
  alunos: null,
  local: "referencia",
  turno: "Manhã",
  dia: "Quinta",
  faixas: [6],
  ...ajustes,
})

describe("salvarAula", () => {
  beforeEach(resetarTurmas)

  it("writes the class into the slot it was given", () => {
    expect(salvarAula("912c-manha", proposta())).toBe(true)
    expect(turmaPorId("912c-manha")?.gradeEditada).toMatchObject({
      "Quinta-6": { disciplina: "Física" },
    })
  })

  it("writes one slot per chosen time", () => {
    salvarAula("912c-manha", proposta({ dia: "Terça", faixas: [1, 2] }))
    // Segunda 1ª tem Biologia: a turma não ocupa o mesmo horário duas vezes.
    expect(salvarAula("912c-manha", proposta({ dia: "Segunda", faixas: [1] }))).toBe(
      false,
    )
  })

  it("records a class outside the shift as a class without a room", () => {
    salvarAula("912c-manha", proposta({ turno: "Noite" }))
    expect(turmaPorId("912c-manha")?.aulasSemSala).toMatchObject([
      { disciplina: "Física", motivo: "Contraturno" },
    ])
    expect(turmaPorId("912c-manha")?.gradeEditada).toBeUndefined()
  })

  it("tells what the class that was written did", () => {
    salvarAula("912c-manha", proposta())
    expect(avisoAtual()).toContain("Física")
  })

  it("refuses to write over a slot the class already uses", () => {
    expect(
      salvarAula("912c-manha", proposta({ dia: "Segunda", faixas: [1] })),
    ).toBe(false)
    expect(turmaPorId("912c-manha")?.gradeEditada).toBeUndefined()
  })
})

describe("excluirAula", () => {
  beforeEach(resetarTurmas)

  it("leaves the slot free and says so", () => {
    expect(excluirAula("912c-manha", "Segunda-1")).toBe(true)
    expect(turmaPorId("912c-manha")?.gradeEditada).toMatchObject({ "Segunda-1": null })
    expect(avisoAtual()).toContain("aula vaga")
  })
})

describe("definirEstimativa", () => {
  beforeEach(resetarTurmas)

  it("writes how many students the class is expected to have", () => {
    expect(definirEstimativa("912c-manha", 28)).toBe(true)
    expect(turmaPorId("912c-manha")?.alunos).toBe(28)
    expect(avisoAtual()).toContain("28 alunos")
  })

  it("refuses a number that is not a class", () => {
    expect(definirEstimativa("912c-manha", 0)).toBe(false)
    expect(turmaPorId("912c-manha")?.alunos).toBe(35)
  })
})

describe("ajustarSalaDaDisciplina", () => {
  beforeEach(resetarTurmas)

  it("keeps the room chosen for that subject only", () => {
    expect(
      ajustarSalaDaDisciplina("912c-manha", "Biologia", {
        sala: "BPRI-1-04",
        alunos: 30,
      }),
    ).toBe(true)
    expect(turmaPorId("912c-manha")?.ajustes).toMatchObject({ Biologia: "BPRI-1-04" })
    expect(turmaPorId("912c-manha")?.qtdDisciplina).toMatchObject({ Biologia: 30 })
  })

  it("lets the subject go back to the reference room", () => {
    ajustarSalaDaDisciplina("912c-manha", "Biologia", { sala: "BPRI-1-04", alunos: null })
    expect(
      ajustarSalaDaDisciplina("912c-manha", "Biologia", {
        sala: "referencia",
        alunos: null,
      }),
    ).toBe(true)
    expect(turmaPorId("912c-manha")?.ajustes).toEqual({})
  })
})

describe("alterarDisciplina", () => {
  beforeEach(resetarTurmas)

  it("renames every slot of the subject", () => {
    expect(
      alterarDisciplina("912c-manha", "Biologia", {
        nome: "Biologia Aplicada",
        docente: "Ana Buarque",
      }),
    ).toBe(true)
    const grade = gradeDaTurma(turmaPorId("912c-manha")!)
    expect(grade.filter((a) => a.disciplina === "Biologia")).toHaveLength(0)
    expect(grade.filter((a) => a.disciplina === "Biologia Aplicada").length).toBeGreaterThan(0)
  })

  it("refuses a name the class already has", () => {
    expect(
      alterarDisciplina("912c-manha", "Biologia", { nome: "História", docente: "" }),
    ).toBe(false)
    expect(turmaPorId("912c-manha")?.gradeEditada).toBeUndefined()
  })

  it("carries the room and the quantity of the subject to the new name", () => {
    ajustarSalaDaDisciplina("912c-manha", "Biologia", { sala: "BPRI-1-04", alunos: 30 })
    alterarDisciplina("912c-manha", "Biologia", { nome: "Biologia Aplicada", docente: "" })
    const depois = turmaPorId("912c-manha")!
    expect(depois.ajustes).toMatchObject({ "Biologia Aplicada": "BPRI-1-04" })
    expect(depois.qtdDisciplina).toMatchObject({ "Biologia Aplicada": 30 })
    expect(depois.ajustes?.Biologia).toBeUndefined()
  })

  it("keeps the room of the subject when only the teacher changes", () => {
    ajustarSalaDaDisciplina("912c-manha", "Biologia", { sala: "BPRI-1-04", alunos: null })
    alterarDisciplina("912c-manha", "Biologia", { nome: "Biologia", docente: "Caio Ribeiro" })
    const depois = turmaPorId("912c-manha")!
    expect(depois.ajustes).toMatchObject({ Biologia: "BPRI-1-04" })
    expect(
      gradeDaTurma(depois).find((a) => a.disciplina === "Biologia")?.sala,
    ).toBe("BPRI-1-04")
  })
})

describe("excluirDisciplina", () => {
  beforeEach(resetarTurmas)

  it("leaves every slot of the subject free", () => {
    expect(excluirDisciplina("912c-manha", "Biologia")).toBe(true)
    const grade = gradeDaTurma(turmaPorId("912c-manha")!)
    expect(grade.filter((a) => a.disciplina === "Biologia")).toHaveLength(0)
    expect(avisoAtual()).toContain("Biologia")
  })
})
