import { describe, expect, it } from "vitest"

import type { ConvertedClass, ConvertedLesson } from "./converter"
import { classesPayload, comCaixaDoBanco } from "./payload"

function lesson(disciplina: string, docente: string): ConvertedLesson {
  return {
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

describe("classesPayload", () => {
  it("grava disciplina e docente com a primeira letra maiúscula, não no caixa alto do PDF", () => {
    const p = classesPayload([turma([lesson("PSICOLOGIA DAS RELAÇÕES HUMANAS", "RITA DE CASSIA / JOAO PINTO")])], "h.pdf", "pdf", { escopo: "completo" })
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
