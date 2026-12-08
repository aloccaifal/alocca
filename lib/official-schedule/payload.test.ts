import { describe, expect, it } from "vitest"

import type { ConvertedClass, ConvertedLesson } from "./converter"
import { classesPayload, comCaixaDoBanco, partsOf } from "./payload"

function lesson(disciplina: string, docente: string): ConvertedLesson {
  return {
    id: "1|911C|Manhã|Segunda|1|1",
    lesson: { curso: "Desenvolvimento de Sistemas", codigo: "911C", turno: "Manhã", dia: "Segunda", faixa: 1, disciplina, docente, local: "" },
    status: "ok",
    action: "inclui",
    note: "",
    lab: null,
    mismatch: null,
    ambiguous: false,
    schedule: { inicio: "07:00", fim: "07:50" },
    pagina: 1,
    verbatimTitle: "DESENVOLVIMENTO DE SISTEMAS - 911C",
  }
}

const turma = (lessons: ConvertedLesson[]): ConvertedClass => ({
  codigo: "911C",
  courseInPdf: "DESENVOLVIMENTO DE SISTEMAS",
  courseAcronym: "DS",
  turno: "Manhã",
  nivel: null,
  pagina: 1,
  verbatimTitle: "DESENVOLVIMENTO DE SISTEMAS - 911C",
  lessons,
  situacao: "ok",
  reason: null,
})

const semestre = { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" }
const cursos = [{ sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "Técnico integrado" as const, bloco: null, inativo: false }]

describe("classesPayload", () => {
  it("turma de curso que não está na lista recebida fica de fora", () => {
    expect(classesPayload([turma([lesson("FÍSICA", "")])], "h.pdf", "pdf", { escopo: "completo", semestre, cursos: [] })).toEqual({
      error: "Nenhuma aula com curso cadastrado para gravar.",
    })
  })

  it("grava disciplina e docente com a primeira letra maiúscula, não no caixa alto do PDF", () => {
    const p = classesPayload([turma([lesson("PSICOLOGIA DAS RELAÇÕES HUMANAS", "RITA DE CASSIA / JOAO PINTO")])], "h.pdf", "pdf", { escopo: "completo", semestre, cursos })
    if ("error" in p) throw new Error(p.error)
    expect(p.lessons[0]).toMatchObject({ disciplina: "Psicologia das Relações Humanas", docente: "Rita de Cassia / Joao Pinto" })
  })
})

describe("comCaixaDoBanco", () => {
  it("escreve disciplina e docente como o banco guarda, para a reimportação não ver mudança falsa", () => {
    expect(comCaixaDoBanco({ disciplina: "FÍSICA GERAL III", docente: " RITA DE CASSIA " })).toEqual({
      disciplina: "Física Geral III",
      docente: "Rita de Cassia",
    })
  })
})

describe("partsOf: os grupos da faixa na importação", () => {
  const comGrupos = (groups: ConvertedLesson["groups"], juntos: { disciplina: string; docente: string; lab: string | null }) => ({
    ...lesson(juntos.disciplina, juntos.docente),
    lab: juntos.lab,
    groups,
  })

  it("disciplinas diferentes na mesma faixa são aulas diferentes, cada uma com o seu docente e laboratório", () => {
    const a = comGrupos(
      [
        { disciplina: "ROBÓTICA", docente: "ANA LIMA", lab: "LAB DE AUTOMAÇÃO" },
        { disciplina: "SISTEMAS DE COMUNICAÇÃO", docente: "CAIO REIS", lab: null },
      ],
      { disciplina: "ROBÓTICA / SISTEMAS DE COMUNICAÇÃO", docente: "ANA LIMA / CAIO REIS", lab: "LAB DE AUTOMAÇÃO" },
    )
    expect(partsOf(a)).toEqual([
      { disciplina: "ROBÓTICA", docente: "ANA LIMA", lab: "LAB DE AUTOMAÇÃO" },
      { disciplina: "SISTEMAS DE COMUNICAÇÃO", docente: "CAIO REIS", lab: null },
    ])
    const p = classesPayload([turma([a])], "h.pdf", "pdf", { escopo: "completo", semestre, cursos })
    if ("error" in p) throw new Error(p.error)
    expect(p.lessons.map((l) => [l.disciplina, l.docente, l.lab])).toEqual([
      ["Robótica", "Ana Lima", "LAB DE AUTOMAÇÃO"],
      ["Sistemas de Comunicação", "Caio Reis", null],
    ])
  })

  it("RF021: a mesma disciplina em dois laboratórios vai em duas aulas, cada uma com o seu docente e laboratório", () => {
    const a = comGrupos(
      [
        { disciplina: "CAD APLICADO", docente: "SUBSTITUTO 2", lab: "LAB. CAD 2" },
        { disciplina: "CAD APLICADO", docente: "SUBSTITUTO 1", lab: "LAB. CAD 3" },
      ],
      { disciplina: "CAD APLICADO", docente: "SUBSTITUTO 2 / SUBSTITUTO 1", lab: "LAB. CAD 2 / LAB. CAD 3" },
    )
    expect(partsOf(a)).toEqual([
      { disciplina: "CAD APLICADO", docente: "SUBSTITUTO 2", lab: "LAB. CAD 2" },
      { disciplina: "CAD APLICADO", docente: "SUBSTITUTO 1", lab: "LAB. CAD 3" },
    ])
    const p = classesPayload([turma([a])], "h.pdf", "pdf", { escopo: "completo", semestre, cursos })
    if ("error" in p) throw new Error(p.error)
    expect(p.lessons.map((l) => [l.disciplina, l.docente, l.lab])).toEqual([
      ["CAD Aplicado", "Substituto 2", "LAB. CAD 2"],
      ["CAD Aplicado", "Substituto 1", "LAB. CAD 3"],
    ])
  })

  it("a mesma disciplina com caixa diferente no mesmo laboratório é uma aula, com o nome de um grupo só", () => {
    const a = comGrupos(
      [
        { disciplina: "CAD APLICADO", docente: "ANA LIMA", lab: "LAB. CAD 2" },
        { disciplina: "CAD Aplicado", docente: "CAIO REIS", lab: "lab. cad 2" },
      ],
      { disciplina: "CAD APLICADO / CAD Aplicado", docente: "ANA LIMA / CAIO REIS", lab: "LAB. CAD 2 / lab. cad 2" },
    )
    expect(partsOf(a)).toEqual([{ disciplina: "CAD APLICADO", docente: "ANA LIMA / CAIO REIS", lab: "LAB. CAD 2" }])
  })

  it("o grupo sem laboratório da mesma disciplina fica na aula do laboratório", () => {
    const a = comGrupos(
      [
        { disciplina: "CAD APLICADO", docente: "ANA LIMA", lab: null },
        { disciplina: "CAD APLICADO", docente: "CAIO REIS", lab: "LAB. CAD 2" },
      ],
      { disciplina: "CAD APLICADO", docente: "ANA LIMA / CAIO REIS", lab: "LAB. CAD 2" },
    )
    expect(partsOf(a)).toEqual([{ disciplina: "CAD APLICADO", docente: "ANA LIMA / CAIO REIS", lab: "LAB. CAD 2" }])
  })

  it("aula sem grupos (montada fora do conversor) vai como está", () => {
    expect(partsOf(lesson("FÍSICA", "ANA"))).toEqual([{ disciplina: "FÍSICA", docente: "ANA", lab: null }])
  })
})
