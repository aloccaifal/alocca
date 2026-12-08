import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { ConvertedLesson, ConvertedClass } from "@/lib/official-schedule/converter"
import { ClassReview, classKey } from "./class-review"

function lesson(part: Partial<ConvertedLesson> = {}): ConvertedLesson {
  return {
    id: "47|211C|Tarde|Terça|2|1",
    lesson: {
      curso: "Edificações",
      codigo: "211C",
      turno: "Tarde",
      dia: "Terça",
      faixa: 2,
      disciplina: "Matemática",
      docente: "Ana Braga",
      local: "",
    },
    status: "ok",
    action: "inclui",
    note: "",
    lab: null,
    mismatch: null,
    schedule: { inicio: "07:00", fim: "07:50" },
    ambiguous: false,
    pagina: 47,
    verbatimTitle: "EDIFICAÇÕES-211C",
    ...part,
  }
}

function schoolClass(part: Partial<ConvertedClass> = {}): ConvertedClass {
  return {
    codigo: "211C",
    courseInPdf: "EDIFICAÇÕES",
    courseAcronym: "EDIF",
    turno: "Tarde",
    nivel: null,
    pagina: 47,
    verbatimTitle: "EDIFICAÇÕES-211C",
    lessons: [lesson()],
    situacao: "ok",
    reason: null,
    ...part,
  }
}

function renderView(part: Partial<ConvertedClass> = {}, decision: "aprovada" | "pulada" | null = null) {
  const props = {
    schoolClass: schoolClass(part),
    index: 4,
    total: 57,
    decision: decision,
    onApprove: vi.fn(),
    onSkip: vi.fn(),
    onRegisterCourse: vi.fn(),
  }
  render(<ClassReview {...props} />)
  return props
}

describe("chaveTurma", () => {
  it("monta codigo em minúsculas e turno como veio", () => {
    expect(classKey(schoolClass())).toBe("211c|Tarde")
  })
  it("sem turno usa o marcador literal, sem colidir com um turno real", () => {
    expect(classKey(schoolClass({ turno: null }))).toBe("211c|")
    expect(classKey(schoolClass({ turno: "Tarde" }))).not.toBe(classKey(schoolClass({ turno: null })))
  })
})

describe("ConferenciaTurma", () => {
  afterEach(cleanup)

  it("mostra código, turno, página do PDF e a posição no total de turmas", () => {
    renderView()
    expect(screen.getByText("211C")).toBeTruthy()
    expect(screen.getByText(/Tarde/)).toBeTruthy()
    expect(screen.getByText(/página 47/)).toBeTruthy()
    expect(screen.getByText("4 de 57")).toBeTruthy()
  })

  it("turma sem curso cadastrado oferece cadastrar com o nome que o PDF escreveu", () => {
    const props = renderView({ courseAcronym: null, situacao: "problema", reason: "Curso não cadastrado." })
    fireEvent.click(screen.getByRole("button", { name: /cadastrar curso EDIFICAÇÕES/i }))
    expect(props.onRegisterCourse).toHaveBeenCalledWith("EDIFICAÇÕES")
  })

  it("turma com curso cadastrado não oferece cadastro", () => {
    renderView()
    expect(screen.queryByRole("button", { name: /cadastrar curso/i })).toBeNull()
  })

  it("aprovar e pular reportam a chave da turma", () => {
    const props = renderView()
    fireEvent.click(screen.getByRole("button", { name: "Aprovar turma" }))
    expect(props.onApprove).toHaveBeenCalledWith("211c|Tarde")
    fireEvent.click(screen.getByRole("button", { name: "Pular turma" }))
    expect(props.onSkip).toHaveBeenCalledWith("211c|Tarde")
  })

  it("mostra a decisão já tomada, para a pessoa saber o que marcou", () => {
    renderView({}, "aprovada")
    expect(screen.getByText(/aprovada/i)).toBeTruthy()
    cleanup()
    renderView({}, "pulada")
    expect(screen.getByText(/pulada/i)).toBeTruthy()
  })

  it("turma sem aula avisa que aprovar não grava nada", () => {
    renderView({ lessons: [], situacao: "problema", reason: "Grade vazia." })
    expect(screen.getByText(/nenhuma aula/i)).toBeTruthy()
  })

  it("mostra o título verbatim do PDF junto do curso, para conferir o casamento", () => {
    renderView()
    expect(screen.getByText(/no PDF: “EDIFICAÇÕES-211C”/)).toBeTruthy()
  })

  it("lista só as aulas daquela turma, com página, dia, faixa e situação", () => {
    const monday = lesson({
      lesson: { ...lesson().lesson, dia: "Quinta", faixa: 3 },
      status: "revisar",
      note: "célula ambígua",
    })
    renderView({ lessons: [lesson(), monday] })
    expect(screen.getByText("Terça")).toBeTruthy()
    expect(screen.getByText("Quinta")).toBeTruthy()
    expect(screen.getByText("2")).toBeTruthy()
    expect(screen.getByText("3")).toBeTruthy()
    expect(screen.getByText(/a revisar/)).toBeTruthy()
  })
})
