import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { AulaConvertida, TurmaConvertida } from "@/lib/horario-oficial/conversor"
import { ConferenciaTurma, chaveTurma } from "./conferencia-turma"

function aula(parte: Partial<AulaConvertida> = {}): AulaConvertida {
  return {
    aula: {
      curso: "Edificações",
      codigo: "211C",
      turno: "Tarde",
      dia: "Terça",
      faixa: 2,
      disciplina: "Matemática",
      docente: "Ana Braga",
      local: "",
    },
    estado: "ok",
    acao: "inclui",
    nota: "",
    laboratorio: null,
    descompasso: null,
    horario: { inicio: "07:00", fim: "07:50" },
    ambigua: false,
    pagina: 47,
    tituloVerbatim: "EDIFICAÇÕES-211C",
    ...parte,
  }
}

function turma(parte: Partial<TurmaConvertida> = {}): TurmaConvertida {
  return {
    codigo: "211C",
    cursoNoPdf: "EDIFICAÇÕES",
    cursoSigla: "EDIF",
    turno: "Tarde",
    nivel: null,
    pagina: 47,
    tituloVerbatim: "EDIFICAÇÕES-211C",
    aulas: [aula()],
    situacao: "ok",
    motivo: null,
    ...parte,
  }
}

function renderizar(parte: Partial<TurmaConvertida> = {}, decisao: "aprovada" | "pulada" | null = null) {
  const props = {
    turma: turma(parte),
    indice: 4,
    total: 57,
    decisao,
    onAprovar: vi.fn(),
    onPular: vi.fn(),
    onCadastrarCurso: vi.fn(),
  }
  render(<ConferenciaTurma {...props} />)
  return props
}

describe("chaveTurma", () => {
  it("monta codigo em minúsculas e turno como veio", () => {
    expect(chaveTurma(turma())).toBe("211c|Tarde")
  })
  it("sem turno usa o marcador literal, sem colidir com um turno real", () => {
    expect(chaveTurma(turma({ turno: null }))).toBe("211c|")
    expect(chaveTurma(turma({ turno: "Tarde" }))).not.toBe(chaveTurma(turma({ turno: null })))
  })
})

describe("ConferenciaTurma", () => {
  afterEach(cleanup)

  it("mostra código, turno, página do PDF e a posição no total de turmas", () => {
    renderizar()
    expect(screen.getByText("211C")).toBeTruthy()
    expect(screen.getByText(/Tarde/)).toBeTruthy()
    expect(screen.getByText(/página 47/)).toBeTruthy()
    expect(screen.getByText("4 de 57")).toBeTruthy()
  })

  it("turma sem curso cadastrado oferece cadastrar com o nome que o PDF escreveu", () => {
    const props = renderizar({ cursoSigla: null, situacao: "problema", motivo: "Curso não cadastrado." })
    fireEvent.click(screen.getByRole("button", { name: /cadastrar curso EDIFICAÇÕES/i }))
    expect(props.onCadastrarCurso).toHaveBeenCalledWith("EDIFICAÇÕES")
  })

  it("turma com curso cadastrado não oferece cadastro", () => {
    renderizar()
    expect(screen.queryByRole("button", { name: /cadastrar curso/i })).toBeNull()
  })

  it("aprovar e pular reportam a chave da turma", () => {
    const props = renderizar()
    fireEvent.click(screen.getByRole("button", { name: "Aprovar turma" }))
    expect(props.onAprovar).toHaveBeenCalledWith("211c|Tarde")
    fireEvent.click(screen.getByRole("button", { name: "Pular turma" }))
    expect(props.onPular).toHaveBeenCalledWith("211c|Tarde")
  })

  it("mostra a decisão já tomada, para a pessoa saber o que marcou", () => {
    renderizar({}, "aprovada")
    expect(screen.getByText(/aprovada/i)).toBeTruthy()
    cleanup()
    renderizar({}, "pulada")
    expect(screen.getByText(/pulada/i)).toBeTruthy()
  })

  it("turma sem aula avisa que aprovar não grava nada", () => {
    renderizar({ aulas: [], situacao: "problema", motivo: "Grade vazia." })
    expect(screen.getByText(/nenhuma aula/i)).toBeTruthy()
  })

  it("mostra o título verbatim do PDF junto do curso, para conferir o casamento", () => {
    renderizar()
    expect(screen.getByText(/no PDF: “EDIFICAÇÕES-211C”/)).toBeTruthy()
  })

  it("lista só as aulas daquela turma, com página, dia, faixa e situação", () => {
    const segunda = aula({
      aula: { ...aula().aula, dia: "Quinta", faixa: 3 },
      estado: "revisar",
      nota: "célula ambígua",
    })
    renderizar({ aulas: [aula(), segunda] })
    expect(screen.getByText("Terça")).toBeTruthy()
    expect(screen.getByText("Quinta")).toBeTruthy()
    expect(screen.getByText("2")).toBeTruthy()
    expect(screen.getByText("3")).toBeTruthy()
    expect(screen.getByText(/a revisar/)).toBeTruthy()
  })
})
