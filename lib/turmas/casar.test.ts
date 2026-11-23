import { describe, expect, it } from "vitest"

import { casarTurmas } from "./casar"

const turmas = [
  { id: 1, nome: "211C Manhã" },
  { id: 2, nome: "912C Noite" },
  { id: 3, nome: "311C Manhã" },
  { id: 4, nome: "311C Noite" },
]

describe("casarTurmas", () => {
  it("casa o código sem turno, sem diferenciar caixa", () => {
    const [r] = casarTurmas([{ turma: "211c", alunos: 30 }], turmas)
    expect(r).toMatchObject({ turmaId: 1, alunos: 30 })
  })

  it("casa o nome com o turno, sem acento nem caixa", () => {
    const [a, b] = casarTurmas(
      [
        { turma: "211C Manhã", alunos: 30 },
        { turma: "311c manha", alunos: 20 },
      ],
      turmas,
    )
    expect(a.turmaId).toBe(1)
    expect(b.turmaId).toBe(3)
  })

  it("recusa o nome que o semestre não tem", () => {
    const [r] = casarTurmas([{ turma: "999Z", alunos: 30 }], turmas)
    expect(r.turmaId).toBeUndefined()
    expect(r.motivo).toBe("Turma não encontrada no semestre.")
  })

  it("recusa o código que existe em dois turnos", () => {
    const [r] = casarTurmas([{ turma: "311C", alunos: 30 }], turmas)
    expect(r.turmaId).toBeUndefined()
    expect(r.motivo).toBe("Turma ambígua: informe o turno (ex.: 211C Manhã).")
  })

  it("recusa o turno que a turma não tem", () => {
    const [r] = casarTurmas([{ turma: "211C Noite", alunos: 30 }], turmas)
    expect(r.motivo).toBe("Turma não encontrada no semestre.")
  })
})

