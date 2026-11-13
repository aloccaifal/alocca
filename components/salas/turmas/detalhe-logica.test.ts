import { describe, expect, it } from "vitest"

import {
  aulasSemSalaDaTurma,
  dadosDaTurma,
  disciplinasDaTurma,
  gradeDaTurma,
} from "./detalhe-logica"
import { turmas } from "./turmas-data"

const porId = (id: string) => {
  const turma = turmas.find((t) => t.id === id)
  if (!turma) throw new Error(`turma ${id} não existe no fixture`)
  return turma
}

const a912 = porId("912c-manha")
const a911 = porId("911c-manha")

describe("gradeDaTurma", () => {
  it("fills the 30 slots of the week and leaves one free", () => {
    const grade = gradeDaTurma(a912)
    expect(grade).toHaveLength(30)
    expect(grade.filter((a) => a.tipo === "vaga")).toHaveLength(1)
  })

  it("puts the class reference room in the regular classes", () => {
    const grade = gradeDaTurma(a912)
    const biologia = grade.filter((a) => a.disciplina === "Biologia")
    expect(biologia.length).toBeGreaterThan(0)
    expect(biologia.every((a) => a.sala === "BPRI-1-24")).toBe(true)
  })

  it("sends the course subject to its own lab", () => {
    const grade = gradeDaTurma(a912)
    const web = grade.filter((a) => a.disciplina === "Programação Web")
    expect(web.length).toBeGreaterThan(0)
    expect(web.every((a) => a.sala === "BINF-1-02")).toBe(true)
    expect(web.every((a) => a.tipo === "laboratorio")).toBe(true)
  })

  it("keeps physical education outside the room", () => {
    const grade = gradeDaTurma(a912)
    expect(
      grade.every((a) => a.disciplina !== "Educação Física" || a.tipo === "fora"),
    ).toBe(true)
  })

  it("keeps classes in the grid when the class has no room yet", () => {
    const grade = gradeDaTurma(a911)
    const referencia = grade.filter((a) => a.tipo === "referencia")
    expect(referencia.length).toBeGreaterThan(0)
    expect(referencia.every((a) => a.sala === null)).toBe(true)
  })

  it("uses the shift timetable of the class", () => {
    const noite = gradeDaTurma(porId("3p-eng-civil-noite"))
    expect(noite.find((a) => a.periodo === 1)?.horario).toBe("18h30")
  })

  it("does not put two classes of the shift in the same slots", () => {
    // Mesma sala, horários diferentes: senão a alocação nunca veria sala
    // parcialmente livre.
    const das = (id: string) =>
      new Set(
        gradeDaTurma(porId(id))
          .filter((a) => a.tipo === "referencia")
          .map((a) => `${a.dia}-${a.periodo}`),
      )
    const a911 = das("911c-manha")
    const a912 = das("912c-manha")
    const compartilhados = [...a912].filter((h) => a911.has(h)).length
    expect(compartilhados).toBeLessThan(a912.size)
    expect(compartilhados).toBeGreaterThan(0)
  })
})

describe("dadosDaTurma", () => {
  it("reports the numbers the prototype shows for 912C", () => {
    expect(dadosDaTurma(a912)).toEqual({
      situacao: "alocada",
      sala: "BPRI-1-24",
      cadeiras: 40,
      estimativa: 35,
      quantidade: 35,
      bloco: "Bloco de Informática",
      aulasNaSemana: 29,
      origem: "horário oficial",
      turmaOrigem: "911C (ano letivo 2025.1/2025.2) · 30 aprovados + 5 retidos",
      estimativaAlteradaEm: "10/02/2026",
    })
  })

  it("leaves what the design does not say unset", () => {
    const dados = dadosDaTurma(a911)
    expect(dados.situacao).toBe("sem-sala")
    expect(dados.sala).toBeNull()
    expect(dados.turmaOrigem).toBeNull()
    expect(dados.estimativaAlteradaEm).toBeNull()
  })

  it("counts the class without an estimate as unknown, not zero", () => {
    expect(dadosDaTurma(porId("1p-gestao-turismo-noite")).estimativa).toBeNull()
  })
})

describe("disciplinasDaTurma", () => {
  it("lists each subject once, in the order the prototype lists them", () => {
    const disciplinas = disciplinasDaTurma(a912)
    expect(disciplinas.map((d) => d.disciplina)).toEqual([
      "Biologia",
      "Língua Inglesa",
      "Programação Web",
      "Sociologia",
      "Língua Portuguesa",
      "História",
      "Educação Física",
      "Química",
    ])
    expect(disciplinas[0]).toEqual({
      disciplina: "Biologia",
      docente: "Tânia Rocha",
      alunos: 35,
      sala: "BPRI-1-24",
      origem: "Sala de referência",
      ajustaSala: true,
    })
  })

  it("offers Ajustar sala only where the class uses the reference room", () => {
    const disciplinas = disciplinasDaTurma(a912)
    const web = disciplinas.find((d) => d.disciplina === "Programação Web")
    const fisica = disciplinas.find((d) => d.disciplina === "Educação Física")
    expect(web).toMatchObject({ origem: "Horário oficial", ajustaSala: false })
    expect(fisica).toMatchObject({
      origem: "Disciplina fora da sala",
      ajustaSala: false,
    })
  })
})

describe("aulasSemSalaDaTurma", () => {
  it("shows the class pendências of that same class", () => {
    expect(aulasSemSalaDaTurma(a912)).toEqual([
      {
        id: "aula-912c-fisica",
        disciplina: "Física",
        quando: "quarta-feira, 2ª aula da manhã",
        motivo: "Aula sem sala",
      },
    ])
  })

  it("is empty for a class without those pendências", () => {
    expect(aulasSemSalaDaTurma(porId("721c-tarde"))).toEqual([])
  })
})
