import { beforeEach, describe, expect, it } from "vitest"

import {
  aplicarHorarioOficial,
  resetarTurmas,
  restaurarHorarioDoBanco,
  turmasAtuais,
} from "./store"

import { gradeDaTurma } from "./detail-logic"

const turmaPorId = (id: string) => turmasAtuais().find((t) => t.id === id)

describe("id das turmas que vêm do horário oficial", () => {
  beforeEach(resetarTurmas)

  const aula = (codigo: string, turno: "Manhã" | "Tarde" | "Noite" = "Manhã") => ({
    curso: "Artesanato",
    codigo,
    turno,
    dia: "Segunda" as const,
    faixa: 1,
    disciplina: "Desenho",
    docente: "",
    local: "",
  })

  it("restaurar do banco gera id que cabe na URL sem codificar", () => {
    restaurarHorarioDoBanco([aula("PROEJA EM ARTESANATO - 1º P")])
    expect(turmaPorId("proeja-em-artesanato-1-p-manha")?.codigo).toBe("PROEJA EM ARTESANATO - 1º P")
  })

  it("aplicar o horário oficial gera o mesmo id", () => {
    aplicarHorarioOficial([aula("777Z", "Noite"), aula("888Q")])
    expect(turmaPorId("777z-noite")).toBeDefined()
    expect(turmaPorId("888q-manha")).toBeDefined()
  })

  it("turma do banco que já existe no fixture continua com o id do fixture", () => {
    restaurarHorarioDoBanco([aula("211C")])
    expect(turmaPorId("211c-manha")?.gradeEditada).toBeDefined()
  })
})

describe("restaurar o horário do banco", () => {
  beforeEach(resetarTurmas)

  const aula = (codigo: string, faixa: number, dia: "Segunda" | "Terça" = "Segunda") => ({
    curso: "Edificações",
    codigo,
    turno: "Manhã" as const,
    dia,
    faixa,
    disciplina: "Desenho",
    docente: "",
    local: "",
  })

  it("a faixa que o banco não trouxe fica vaga, não com a aula do modelo do protótipo", () => {
    restaurarHorarioDoBanco([aula("211C", 1)])
    const grade = gradeDaTurma(turmaPorId("211c-manha")!)
    expect(grade.find((c) => c.dia === "Segunda" && c.periodo === 1)?.disciplina).toBe("Desenho")
    expect(grade.filter((c) => !(c.dia === "Segunda" && c.periodo === 1)).every((c) => c.tipo === "vaga")).toBe(true)
  })

  it("turma do banco que some da leitura seguinte perde as aulas que o banco encerrou", () => {
    restaurarHorarioDoBanco([aula("777Z", 1), aula("211C", 1)])
    restaurarHorarioDoBanco([aula("211C", 1)])
    const turma = turmaPorId("777z-manha")!
    expect(turma.codigo).toBe("777Z")
    expect(gradeDaTurma(turma).every((c) => c.tipo === "vaga")).toBe(true)
  })
})
