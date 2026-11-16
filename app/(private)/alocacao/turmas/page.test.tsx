import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const push = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/alocacao/turmas",
}))

import ClassesPage from "./page"
import { resetarTurmas } from "@/components/classes/store"

afterEach(cleanup)
beforeEach(() => {
  push.mockClear()
  resetarTurmas()
})

/* Radix Select: pointer capture e scrollIntoView não existem no jsdom. */
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

const renderPagina = () => render(<ClassesPage />)

describe("ClassesPage", () => {
  it("says what the screen is and what it does", () => {
    renderPagina()
    expect(
      screen.getByRole("heading", { name: "Turmas do semestre" }),
    ).toBeTruthy()
    expect(
      screen.getByText(/Atribua a sala de referência de cada turma/),
    ).toBeTruthy()
  })

  it("opens the sheet import for the estimates", () => {
    renderPagina()
    fireEvent.click(
      screen.getByRole("button", { name: "Importar estimativas de alunos" }),
    )
    expect(
      screen.getByText("Importar estimativas de alunos por planilha"),
    ).toBeTruthy()
  })

  it("opens the form to add a class and takes you to the new class", () => {
    renderPagina()
    fireEvent.click(screen.getByRole("button", { name: "Incluir turma" }))
    fireEvent.change(screen.getByLabelText("Nome"), {
      target: { value: "914C" },
    })
    fireEvent.click(screen.getByLabelText("Curso"))
    fireEvent.click(
      screen.getByRole("option", { name: "Desenvolvimento de Sistemas" }),
    )
    fireEvent.click(
      screen.getAllByRole("button", { name: "Incluir turma" }).at(-1)!,
    )
    expect(push).toHaveBeenCalledWith("/alocacao/turmas/m22-914c")
  })

  it("shows the table with the classes it has", () => {
    renderPagina()
    expect(screen.getByText("21 turmas")).toBeTruthy()
    expect(screen.getByRole("searchbox", { name: /Buscar turma/ })).toBeTruthy()
  })
})
