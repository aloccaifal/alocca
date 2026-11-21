import { describe, expect, it } from "vitest"
import type { AulaConvertida, ResultadoConversao, TurmaConvertida } from "@/lib/horario-oficial/conversor"
import { gruposDaConferencia, resumoConferencia } from "./pdf-logica"

function aula(
  curso: string,
  codigo: string,
  turno: "Manhã" | "Tarde" | "Noite",
  dia: "Segunda" | "Terça" | "Quarta" | "Quinta" | "Sexta",
  faixa: number,
  estado: AulaConvertida["estado"] = "ok",
): AulaConvertida {
  return {
    aula: { curso, codigo, turno, dia, faixa, disciplina: "Matemática", docente: "Ana", local: "" },
    estado,
    acao: "inclui",
    nota: "",
    laboratorio: null,
    descompasso: null,
    pagina: 1,
    tituloVerbatim: `${curso} - ${codigo}`,
  }
}

const nada: ResultadoConversao = { turmas: [], aulas: [], ignoradas: [], problemas: [] }

function turma(codigo: string, turno: TurmaConvertida["turno"], aulas: AulaConvertida[] = []): TurmaConvertida {
  return {
    codigo,
    cursoNoPdf: "Química",
    cursoSigla: "QUI",
    turno,
    nivel: null,
    pagina: 1,
    tituloVerbatim: `QUÍMICA-${codigo}`,
    aulas,
    situacao: aulas.length ? "ok" : "problema",
    motivo: aulas.length ? null : "Grade vazia.",
  }
}

describe("gruposDaConferencia", () => {
  it("agrupa por turma e ordena por curso, dia e faixa", () => {
    const grupos = gruposDaConferencia([
      aula("Química", "211C", "Manhã", "Terça", 2),
      aula("Química", "211C", "Manhã", "Segunda", 1),
      aula("Edificações", "914C", "Tarde", "Sexta", 6),
    ])
    expect(grupos.map((g) => g.codigo)).toEqual(["914C", "211C"])
    expect(grupos[1].aulas.map((a) => `${a.aula.dia} ${a.aula.faixa}`)).toEqual(["Segunda 1", "Terça 2"])
  })

  it("separa a mesma turma em turnos diferentes", () => {
    const grupos = gruposDaConferencia([
      aula("Química", "211C", "Manhã", "Segunda", 1),
      aula("Química", "211C", "Noite", "Segunda", 1),
    ])
    expect(grupos).toHaveLength(2)
    expect(grupos.map((g) => g.turno)).toEqual(["Manhã", "Noite"])
  })

  it("conta quantas aulas do grupo precisam de revisao", () => {
    const grupos = gruposDaConferencia([
      aula("Química", "211C", "Manhã", "Segunda", 1),
      aula("Química", "211C", "Manhã", "Segunda", 2, "revisar"),
    ])
    expect(grupos[0].revisar).toBe(1)
  })

  it("lista vazia nao explode", () => {
    expect(gruposDaConferencia([])).toEqual([])
  })
})

describe("resumoConferencia", () => {
  it("conta turmas, aulas, revisoes, problemas, ignoradas e turmas sem aula", () => {
    const r: ResultadoConversao = {
      ...nada,
      aulas: [aula("Química", "211C", "Manhã", "Segunda", 1), aula("Química", "211C", "Manhã", "Segunda", 2, "revisar")],
      ignoradas: [{ pagina: 1, titulo: "CURSO DE QUÍMICA", motivo: "capa de curso ou seção" }],
      problemas: [{ pagina: 4, turma: "X", motivo: "y" }, { pagina: 5, turma: "Z", motivo: "w" }],
      turmas: [
        turma("211C", "Manhã", [
          aula("Química", "211C", "Manhã", "Segunda", 1),
          aula("Química", "211C", "Manhã", "Segunda", 2, "revisar"),
        ]),
        turma("913C", null),
      ],
    }
    expect(resumoConferencia(r)).toEqual({
      turmas: 2,
      aulas: 2,
      revisar: 1,
      descompassos: 0,
      problemas: 2,
      ignoradas: 1,
      semAula: 1,
    })
  })

  it("turma com aula e sem aula nao conta duas vezes", () => {
    const r: ResultadoConversao = {
      ...nada,
      turmas: [turma("211C", "Manhã", [aula("Química", "211C", "Manhã", "Segunda", 1)]), turma("211C", null)],
    }
    expect(resumoConferencia(r).turmas).toBe(1)
  })

  it("turma com aula em um turno e grupo sem aula em outro não conta como grade vazia", () => {
    // O curso não cadastrado cria um grupo sem turno; a turma tem aulas no outro grupo.
    const r: ResultadoConversao = {
      ...nada,
      turmas: [turma("211C", "Manhã", [aula("Química", "211C", "Manhã", "Segunda", 1)]), turma("211C", null)],
    }
    expect(resumoConferencia(r).semAula).toBe(0)
  })

  it("conta descompassos de relogio separado de celula ambigua", () => {
    const comDescompasso: AulaConvertida = {
      ...aula("Química", "211C", "Tarde", "Segunda", 1),
      descompasso: { pdf: "13:00", semestre: "13:30" },
    }
    const r: ResultadoConversao = {
      ...nada,
      aulas: [aula("Química", "211C", "Manhã", "Segunda", 1, "revisar"), comDescompasso],
    }
    const resumo = resumoConferencia(r)
    expect(resumo.revisar).toBe(1)
    expect(resumo.descompassos).toBe(1)
  })

  it("resultado vazio da zeros", () => {
    expect(resumoConferencia(nada).aulas).toBe(0)
  })
})
