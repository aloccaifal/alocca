import { beforeEach, describe, expect, it } from "vitest"

import { avisoAtual, excluirAula, resetarTurmas, salvarAula, turmaPorId } from "./loja"
import type { PropostaAula } from "./aula-editor"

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
