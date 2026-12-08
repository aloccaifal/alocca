import { describe, expect, it } from "vitest"

import type { ConversionContext, ConvertedClass, ConvertedLesson } from "./converter"
import { aplicarCorrecoes, correcaoDe, correcaoPronta, naoReconhecida } from "./corrections"
import { classesPayload } from "./payload"

const timeSlots: ConversionContext["timeSlots"] = {
  Manhã: [1, 2, 3].map((p) => ({ periodo: p, horario: ["7h00", "7h50", "8h40"][p - 1] })),
  Tarde: [],
  Noite: [],
}

function lida(part: Partial<ConvertedLesson> = {}, aula: Partial<ConvertedLesson["lesson"]> = {}): ConvertedLesson {
  return {
    id: "3|911C|Manhã|Terça|1|1",
    lesson: {
      curso: "Desenvolvimento de Sistemas",
      codigo: "911C",
      turno: "Manhã",
      dia: "Terça",
      faixa: 1,
      disciplina: "FÍSICA",
      docente: "ANA RIBEIRA",
      local: "LAB. 1-04 (30)",
      ...aula,
    },
    status: "ok",
    action: "inclui",
    note: "Laboratório: LAB. 1-04 (30)",
    lab: "LAB. 1-04 (30)",
    mismatch: null,
    ambiguous: false,
    groups: [{ disciplina: "FÍSICA", docente: "ANA RIBEIRA", lab: "LAB. 1-04 (30)" }],
    schedule: { inicio: "07:00", fim: "07:50" },
    pagina: 3,
    verbatimTitle: "DESENVOLVIMENTO DE SISTEMAS-911C",
    ...part,
  }
}

const turma = (lessons: ConvertedLesson[]): ConvertedClass => ({
  codigo: "911C",
  courseInPdf: "DESENVOLVIMENTO DE SISTEMAS",
  courseAcronym: "DS",
  turno: "Manhã",
  nivel: null,
  pagina: 3,
  verbatimTitle: "DESENVOLVIMENTO DE SISTEMAS-911C",
  lessons,
  situacao: "ok",
  reason: null,
})

const semestre = { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" }
const cursos = [{ sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "Técnico integrado" as const, bloco: null, inativo: false }]

describe("aplicarCorrecoes", () => {
  it("RF023: o docente lido errado e corrigido na prévia é o que vai para a gravação", () => {
    const a = lida()
    const lidaComo = correcaoDe(a)
    const correcao = { ...lidaComo, grupos: [{ ...lidaComo.grupos[0], docente: "ANA RIBEIRO" }] }
    const [corrigida] = aplicarCorrecoes([turma([a])], { [a.id]: correcao }, timeSlots)
    expect(corrigida.lessons[0]).toMatchObject({ corrigida: true, lesson: { docente: "ANA RIBEIRO" }, groups: [{ docente: "ANA RIBEIRO" }] })
    const p = classesPayload([corrigida], "h.pdf", "pdf", { escopo: "parcial", semestre, cursos })
    if ("error" in p) throw new Error(p.error)
    expect(p.lessons.map((l) => [l.disciplina, l.docente, l.lab])).toEqual([["Física", "Ana Ribeiro", "LAB. 1-04 (30)"]])
  })

  it("RF023: corrige a disciplina, a faixa e o laboratório de uma célula não reconhecida", () => {
    const a = lida({ ambiguous: true, status: "revisar", note: "outro grupo no mesmo slot: QUÍMICA" }, { disciplina: "FÍSICA / QUÍMICA" })
    expect(naoReconhecida(a)).toBe(true)
    const [t] = aplicarCorrecoes([turma([a])], { [a.id]: { dia: "Quarta", faixa: 3, grupos: [{ disciplina: "QUÍMICA", docente: "CARLA DIAS", lab: "" }] } }, timeSlots)
    expect(t.lessons[0]).toMatchObject({
      status: "ok",
      ambiguous: false,
      lab: null,
      lesson: { disciplina: "QUÍMICA", docente: "CARLA DIAS", dia: "Quarta", faixa: 3, local: "" },
      groups: [{ disciplina: "QUÍMICA", docente: "CARLA DIAS", lab: null }],
      // A 3ª aula da manhã com o horário do semestre: a faixa existe, e o banco fica com o horário dela.
      schedule: { inicio: "08:40", fim: "09:30" },
    })
    expect(naoReconhecida(t.lessons[0])).toBe(false)
  })

  it("RF023: a célula com dois grupos se corrige grupo a grupo, e cada um vai para a gravação com o seu docente e laboratório", () => {
    // Como o leitor juntou a 912C na terça: POO num laboratório com um docente, e no outro com outro.
    const a = lida(
      {
        ambiguous: true,
        status: "revisar",
        lab: "LAB. 1-02 (40) / LAB. 1-08 (20)",
        groups: [
          { disciplina: "PROGRAMAÇÃO ORIENTADA A OBJETOS", docente: "RICARDO RUBENS", lab: "LAB. 1-02 (40)" },
          { disciplina: "PROGRAMAÇÃO ORIENTADA A OBJETOS", docente: "TAMER STEFNI", lab: "LAB. 1-08 (20)" },
        ],
      },
      { disciplina: "PROGRAMAÇÃO ORIENTADA A OBJETOS", docente: "RICARDO RUBENS / TAMER STEFNI", local: "LAB. 1-02 (40) / LAB. 1-08 (20)" },
    )
    const lidaComo = correcaoDe(a)
    // A correção abre com os dois grupos, como foram lidos: nenhum some sem a pessoa tirar.
    expect(lidaComo.grupos.map((g) => [g.docente, g.lab])).toEqual([
      ["RICARDO RUBENS", "LAB. 1-02 (40)"],
      ["TAMER STEFNI", "LAB. 1-08 (20)"],
    ])
    const correcao = { ...lidaComo, grupos: [lidaComo.grupos[0], { ...lidaComo.grupos[1], docente: "TAMER STEFANI" }] }
    const [t] = aplicarCorrecoes([turma([a])], { [a.id]: correcao }, timeSlots)
    expect(t.lessons[0]).toMatchObject({
      ambiguous: false,
      corrigida: true,
      lab: "LAB. 1-02 (40) / LAB. 1-08 (20)",
      lesson: { docente: "RICARDO RUBENS / TAMER STEFANI" },
    })
    const p = classesPayload([t], "h.pdf", "pdf", { escopo: "parcial", semestre, cursos })
    if ("error" in p) throw new Error(p.error)
    expect(p.lessons.map((l) => [l.docente, l.lab])).toEqual([
      ["Ricardo Rubens", "LAB. 1-02 (40)"],
      ["Tamer Stefani", "LAB. 1-08 (20)"],
    ])
  })

  it("RF023: o grupo que o leitor inventou sai na correção, e só os que ficam vão para a gravação", () => {
    const a = lida(
      {
        ambiguous: true,
        groups: [
          { disciplina: "FÍSICA", docente: "ANA RIBEIRA", lab: "LAB. 1-04 (30)" },
          { disciplina: "ELÉTRICAS PREDIAIS", docente: "", lab: null },
        ],
      },
      { disciplina: "FÍSICA / ELÉTRICAS PREDIAIS" },
    )
    const lidaComo = correcaoDe(a)
    expect(correcaoPronta({ ...lidaComo, grupos: [] })).toBe(false)
    expect(correcaoPronta({ ...lidaComo, grupos: [...lidaComo.grupos, { disciplina: " ", docente: "", lab: "" }] })).toBe(false)
    const [t] = aplicarCorrecoes([turma([a])], { [a.id]: { ...lidaComo, grupos: [lidaComo.grupos[0]] } }, timeSlots)
    const p = classesPayload([t], "h.pdf", "pdf", { escopo: "parcial", semestre, cursos })
    if ("error" in p) throw new Error(p.error)
    expect(p.lessons.map((l) => [l.disciplina, l.docente, l.lab])).toEqual([["Física", "Ana Ribeira", "LAB. 1-04 (30)"]])
  })

  it("sem correção, as turmas ficam como foram lidas", () => {
    const classes = [turma([lida()])]
    expect(aplicarCorrecoes(classes, {}, timeSlots)).toBe(classes)
  })
})
