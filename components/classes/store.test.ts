import { beforeEach, describe, expect, it } from "vitest"

import {
  ajustarSalaDaDisciplina,
  alterarDisciplina,
  avisoAtual,
  definirEstimativa,
  excluirAula,
  excluirDisciplina,
  incluirTurma,
  resetarTurmas,
  salvarAula,
  turmaPorId,
  restaurarHorarioDoBanco,
  aplicarHorarioOficial,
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

describe("incluirTurma", () => {
  beforeEach(resetarTurmas)

  it("adds the class at the end and says what comes next", () => {
    const r = incluirTurma({
      codigo: "914C",
      curso: "Desenvolvimento de Sistemas",
      turno: "Manhã",
      alunos: 38,
      ingresso: true,
      vagas: 40,
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const nova = turmaPorId(r.id)!
    expect(nova.codigo).toBe("914C")
    expect(nova.alunos).toBe(38)
    expect(nova.vagas).toBe(40)
    expect(nova.manual).toBe(true)
    expect(avisoAtual()).toBe("Turma 914C incluída. Agora inclua as aulas dela.")
  })

  it("refuses a code the semester already has, whatever the case", () => {
    const r = incluirTurma({
      codigo: "912c",
      curso: "Desenvolvimento de Sistemas",
      turno: "Manhã",
      ingresso: false,
    })
    expect(r).toEqual({
      ok: false,
      motivo:
        "Já existe a turma 912C (Desenvolvimento de Sistemas, Manhã) neste semestre. O nome não pode se repetir (RN07).",
    })
  })

  it("refuses an estimate that is not above zero", () => {
    const r = incluirTurma({
      codigo: "915C",
      curso: "Química",
      turno: "Tarde",
      alunos: 0,
      ingresso: false,
    })
    expect(r).toEqual({
      ok: false,
      motivo: "A estimativa de alunos deve ser um número maior que zero.",
    })
  })

  it("asks for the vacancies of an entering class", () => {
    const r = incluirTurma({
      codigo: "916C",
      curso: "Química",
      turno: "Tarde",
      ingresso: true,
    })
    expect(r).toEqual({
      ok: false,
      motivo: "Informe as vagas ofertadas da turma de ingresso.",
    })
  })

  it("leaves a class without estimate out of the vacancies and into the pendências", () => {
    const r = incluirTurma({
      codigo: "917C",
      curso: "Química",
      turno: "Noite",
      ingresso: false,
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const nova = turmaPorId(r.id)!
    expect(nova.alunos).toBeUndefined()
    expect(nova.vagas).toBeUndefined()
    expect(nova.sala).toBeUndefined()
  })
})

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
