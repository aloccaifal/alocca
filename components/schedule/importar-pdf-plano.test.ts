import { describe, expect, it } from "vitest"
import type { TurmaConvertida } from "@/lib/horario-oficial/conversor"
import { planoDaImportacao, turmasAprovadas, turmasGravaveis } from "./importar-pdf-plano"

function turma(parte: Partial<TurmaConvertida>): TurmaConvertida {
  return {
    codigo: "211C", cursoNoPdf: "EDIFICAÇÕES", cursoSigla: "EDI", turno: "Manhã", nivel: null,
    pagina: 8, tituloVerbatim: "EDIFICAÇÕES-211C", aulas: [], situacao: "ok", motivo: null, ...parte,
  }
}
function aula(ambigua = false): TurmaConvertida["aulas"][number] {
  return {
    aula: { curso: "Edificações", codigo: "211C", turno: "Manhã", dia: "Segunda", faixa: 1, disciplina: "M", docente: "A", local: "" },
    estado: ambigua ? "revisar" : "ok", acao: "inclui", nota: "", laboratorio: null,
    descompasso: null, horario: { inicio: "07:00", fim: "07:50" }, ambigua, pagina: 8, tituloVerbatim: "T",
  }
}

describe("planoDaImportacao", () => {
  it("separa o que entra sozinho do curso que falta criar", () => {
    const plano = planoDaImportacao([
      turma({ codigo: "914C", aulas: [aula(), aula()] }),
      turma({ codigo: "311C", cursoNoPdf: "MECÂNICA", cursoSigla: null, situacao: "problema", aulas: [aula()] }),
    ])
    expect(plano.prontas.map((t) => t.codigo)).toEqual(["914C"])
    expect(plano.cursosFaltando).toEqual([
      { nome: "MECÂNICA", sigla: "MECANICA", nivel: null, turmas: 1, aulas: 1, possivel: null },
    ])
  })

  it("não oferece cadastro para turma de curso sem nenhuma aula", () => {
    const plano = planoDaImportacao([
      turma({ codigo: "700C", cursoNoPdf: "ARTESANATO", cursoSigla: null, situacao: "problema", aulas: [] }),
    ])
    expect(plano.cursosFaltando).toEqual([])
    expect(plano.semGrade).toEqual(["700C"])
  })

  it("ordena os cursos faltando pelo que destrava mais aula, e soma turmas do mesmo curso", () => {
    const plano = planoDaImportacao([
      turma({ codigo: "111C", cursoNoPdf: "MECÂNICA", cursoSigla: null, aulas: [aula()] }),
      turma({ codigo: "112C", cursoNoPdf: "MECÂNICA", cursoSigla: null, aulas: [aula(), aula(), aula()] }),
      turma({ codigo: "222C", cursoNoPdf: "ARTESANATO", cursoSigla: null, aulas: [aula()] }),
    ])
    expect(plano.cursosFaltando.map((c) => [c.nome, c.turmas, c.aulas])).toEqual([["MECÂNICA", 2, 4], ["ARTESANATO", 1, 1]])
  })

  it("pendência é só célula ambígua: desacordo de relógio não entra na lista", () => {
    const plano = planoDaImportacao([
      turma({ codigo: "914C", aulas: [aula(true)] }),
      turma({ codigo: "915C", cursoSigla: null, cursoNoPdf: "MECÂNICA", aulas: [aula(true)] }),
      turma({ codigo: "916C", aulas: [aula()] }),
    ])
    expect(plano.ambiguas.map((t) => t.codigo).sort()).toEqual(["914C", "915C"])
  })
})

describe("turmasGravaveis", () => {
  it("nunca escreve turma de curso não cadastrado, nem turma pulada", () => {
    const todas = [
      turma({ codigo: "914C" }),
      turma({ codigo: "311C", cursoSigla: null, cursoNoPdf: "MECÂNICA" }),
      turma({ codigo: "431C" }),
    ]
    expect(turmasGravaveis(todas).map((t) => t.codigo)).toEqual(["914C", "431C"])
    expect(turmasGravaveis(todas, { "431c|Manhã": "pulada" }).map((t) => t.codigo)).toEqual(["914C"])
  })
})

  it("marca o curso que pode já existir no cadastro, escrito de outro jeito", () => {
    const plano = planoDaImportacao(
      [turma({ codigo: "431C", cursoNoPdf: "ELETROTÉNICA", cursoSigla: null, aulas: [aula()] })],
      [{ sigla: "ELE", nome: "Eletrotécnica" }],
    )
    expect(plano.cursosFaltando[0].possivel).toEqual({ sigla: "ELE", nome: "Eletrotécnica" })
  })


describe("turmasAprovadas", () => {
  it("sem decisão não é aprovação", () => {
    const todas = [turma({ codigo: "914C" }), turma({ codigo: "431C" })]
    expect(turmasAprovadas(todas, { "914c|Manhã": "aprovada" }).map((t) => t.codigo)).toEqual(["914C"])
    expect(turmasAprovadas(todas, {})).toEqual([])
  })
})
