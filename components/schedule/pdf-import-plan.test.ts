import { describe, expect, it } from "vitest"
import type { ConvertedClass } from "@/lib/official-schedule/converter"
import { importPlan, approvedClasses, writableClasses } from "./pdf-import-plan"

function schoolClass(part: Partial<ConvertedClass>): ConvertedClass {
  return {
    codigo: "211C", courseInPdf: "EDIFICAÇÕES", courseAcronym: "EDI", turno: "Manhã", nivel: null,
    pagina: 8, verbatimTitle: "EDIFICAÇÕES-211C", lessons: [], situacao: "ok", reason: null, ...part,
  }
}
function lesson(ambiguous = false): ConvertedClass["lessons"][number] {
  return {
    id: "8|211C|Manhã|Segunda|1|1",
    lesson: { curso: "Edificações", codigo: "211C", turno: "Manhã", dia: "Segunda", faixa: 1, disciplina: "M", docente: "A", local: "" },
    status: ambiguous ? "revisar" : "ok", action: "inclui", note: "", lab: null,
    mismatch: null, schedule: { inicio: "07:00", fim: "07:50" }, ambiguous, pagina: 8, verbatimTitle: "T",
  }
}

describe("planoDaImportacao", () => {
  it("separa o que entra sozinho do curso que falta criar", () => {
    const plan = importPlan([
      schoolClass({ codigo: "914C", lessons: [lesson(), lesson()] }),
      schoolClass({ codigo: "311C", courseInPdf: "MECÂNICA", courseAcronym: null, situacao: "problema", lessons: [lesson()] }),
    ])
    expect(plan.ready.map((t) => t.codigo)).toEqual(["914C"])
    expect(plan.missingCourses).toEqual([
      { nome: "MECÂNICA", sigla: "MECANICA", nivel: null, classes: 1, lessons: 1, possible: null },
    ])
  })

  it("não oferece cadastro para turma de curso sem nenhuma aula", () => {
    const plan = importPlan([
      schoolClass({ codigo: "700C", courseInPdf: "ARTESANATO", courseAcronym: null, situacao: "problema", lessons: [] }),
    ])
    expect(plan.missingCourses).toEqual([])
    expect(plan.withoutGrid).toEqual(["700C"])
  })

  it("ordena os cursos faltando pelo que destrava mais aula, e soma turmas do mesmo curso", () => {
    const plan = importPlan([
      schoolClass({ codigo: "111C", courseInPdf: "MECÂNICA", courseAcronym: null, lessons: [lesson()] }),
      schoolClass({ codigo: "112C", courseInPdf: "MECÂNICA", courseAcronym: null, lessons: [lesson(), lesson(), lesson()] }),
      schoolClass({ codigo: "222C", courseInPdf: "ARTESANATO", courseAcronym: null, lessons: [lesson()] }),
    ])
    expect(plan.missingCourses.map((c) => [c.nome, c.classes, c.lessons])).toEqual([["MECÂNICA", 2, 4], ["ARTESANATO", 1, 1]])
  })

  it("pendência é só célula ambígua: desacordo de relógio não entra na lista", () => {
    const plan = importPlan([
      schoolClass({ codigo: "914C", lessons: [lesson(true)] }),
      schoolClass({ codigo: "915C", courseAcronym: null, courseInPdf: "MECÂNICA", lessons: [lesson(true)] }),
      schoolClass({ codigo: "916C", lessons: [lesson()] }),
    ])
    expect(plan.ambiguous.map((t) => t.codigo).sort()).toEqual(["914C", "915C"])
  })
})

describe("turmasGravaveis", () => {
  it("nunca escreve turma de curso não cadastrado, nem turma pulada", () => {
    const all = [
      schoolClass({ codigo: "914C" }),
      schoolClass({ codigo: "311C", courseAcronym: null, courseInPdf: "MECÂNICA" }),
      schoolClass({ codigo: "431C" }),
    ]
    expect(writableClasses(all).map((t) => t.codigo)).toEqual(["914C", "431C"])
    expect(writableClasses(all, { "431c|Manhã": "pulada" }).map((t) => t.codigo)).toEqual(["914C"])
  })
})

  it("marca o curso que pode já existir no cadastro, escrito de outro jeito", () => {
    const plan = importPlan(
      [schoolClass({ codigo: "431C", courseInPdf: "ELETROTÉNICA", courseAcronym: null, lessons: [lesson()] })],
      [{ sigla: "ELE", nome: "Eletrotécnica" }],
    )
    expect(plan.missingCourses[0].possible).toEqual({ sigla: "ELE", nome: "Eletrotécnica" })
  })


describe("turmasAprovadas", () => {
  it("sem decisão não é aprovação", () => {
    const all = [schoolClass({ codigo: "914C" }), schoolClass({ codigo: "431C" })]
    expect(approvedClasses(all, { "914c|Manhã": "aprovada" }).map((t) => t.codigo)).toEqual(["914C"])
    expect(approvedClasses(all, {})).toEqual([])
  })
})
