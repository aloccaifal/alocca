import { describe, expect, it } from "vitest"

import type { ConvertedClass, ConvertedLesson } from "./converter"
import type { LinhaHorario } from "@/components/schedule/schedule-logic"

import { classesPayload, comCaixaDoBanco, partsOf, planilhaPayload } from "./payload"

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

const semestre = { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" }

describe("classesPayload", () => {
  it("grava disciplina e docente com a primeira letra maiúscula, não no caixa alto do PDF", () => {
    const p = classesPayload([turma([lesson("PSICOLOGIA DAS RELAÇÕES HUMANAS", "RITA DE CASSIA / JOAO PINTO")])], "h.pdf", "pdf", { escopo: "completo", semestre })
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
    const p = classesPayload([turma([a])], "h.pdf", "pdf", { escopo: "completo", semestre })
    if ("error" in p) throw new Error(p.error)
    expect(p.lessons.map((l) => [l.disciplina, l.docente, l.lab])).toEqual([
      ["Robótica", "Ana Lima", "LAB DE AUTOMAÇÃO"],
      ["Sistemas de Comunicação", "Caio Reis", null],
    ])
  })

  it("a mesma disciplina em dois laboratórios continua uma aula, com os dois", () => {
    const a = comGrupos(
      [
        { disciplina: "CAD APLICADO", docente: "SUBSTITUTO 2", lab: "LAB. CAD 2" },
        { disciplina: "CAD APLICADO", docente: "SUBSTITUTO 1", lab: "LAB. CAD 3" },
      ],
      { disciplina: "CAD APLICADO", docente: "SUBSTITUTO 2 / SUBSTITUTO 1", lab: "LAB. CAD 2 / LAB. CAD 3" },
    )
    expect(partsOf(a)).toEqual([{ disciplina: "CAD APLICADO", docente: "SUBSTITUTO 2 / SUBSTITUTO 1", lab: "LAB. CAD 2 / LAB. CAD 3" }])
  })

  it("a mesma disciplina com caixa diferente nos grupos é uma aula, com o nome de um grupo só", () => {
    const a = comGrupos(
      [
        { disciplina: "CAD APLICADO", docente: "ANA LIMA", lab: "LAB. CAD 2" },
        { disciplina: "CAD Aplicado", docente: "CAIO REIS", lab: "LAB. CAD 3" },
      ],
      { disciplina: "CAD APLICADO / CAD Aplicado", docente: "ANA LIMA / CAIO REIS", lab: "LAB. CAD 2 / LAB. CAD 3" },
    )
    expect(partsOf(a)).toEqual([{ disciplina: "CAD APLICADO", docente: "ANA LIMA / CAIO REIS", lab: "LAB. CAD 2 / LAB. CAD 3" }])
  })

  it("aula sem grupos (montada fora do conversor) vai como está", () => {
    expect(partsOf(lesson("FÍSICA", "ANA"))).toEqual([{ disciplina: "FÍSICA", docente: "ANA", lab: null }])
  })
})

describe("planilhaPayload", () => {
  const turnos = [{ nome: "Manhã", faixas: [{ ordem: 1, inicio: "07:00", fim: "07:50" }, { ordem: 2, inicio: "07:50", fim: "08:40" }] }]
  const linha = (extra: Partial<LinhaHorario> = {}): LinhaHorario => ({
    cursoSigla: "DS",
    cursoNome: "Desenvolvimento de Sistemas",
    codigo: "914C",
    turnoTxt: "Manhã",
    turno: "Manhã",
    diaTxt: "Segunda",
    dia: 0,
    faixa: 1,
    disciplina: "MATEMÁTICA",
    docente: "",
    labTxt: "",
    lab: null,
    fora: false,
    ...extra,
  })

  it("monta a importação parcial da planilha, com o horário das faixas do banco", () => {
    const p = planilhaPayload([linha(), linha({ faixa: 2, dia: 1, diaTxt: "Terça", docente: "HELENA DUARTE", labTxt: "BINF-1-02", lab: { codigo: "BINF-1-02", lab: "LAB. 1-02 (40)" } as never })], "h.csv", turnos, semestre)
    if ("error" in p) throw new Error(p.error)
    expect(p).toMatchObject({ formato: "planilha", escopo: "parcial", arquivo: "h.csv", semesterCode: "2026.2", semesterStart: "2026-08-03", semesterEnd: "2026-12-18" })
    expect(p.lessons).toEqual([
      expect.objectContaining({ schoolClass: "914C", turno: "Manhã", courseAcronym: "DS", dia: "Segunda", order: 1, inicio: "07:00", fim: "07:50", disciplina: "Matemática", docente: null, lab: null }),
      expect.objectContaining({ dia: "Terça", order: 2, inicio: "07:50", fim: "08:40", docente: "Helena Duarte", lab: "LAB. 1-02 (40)" }),
    ])
  })

  it("faixa que o semestre não tem recusa a planilha, dizendo qual", () => {
    expect(planilhaPayload([linha({ faixa: 6 })], "h.csv", turnos, semestre)).toEqual({ error: "A manhã do semestre não tem a 6ª aula: confira as faixas de horário antes de importar." })
  })
})
