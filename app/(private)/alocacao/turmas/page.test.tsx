import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import ClassesPage from "./page"

afterEach(cleanup)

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

  it("keeps the two unavailable actions focusable and marked aria-disabled", () => {
    renderPagina()
    for (const nome of [
      "Importar estimativas de alunos",
      "Incluir turma",
    ]) {
      const botao = screen.getByRole("button", {
        name: nome,
      }) as HTMLButtonElement
      // disabled de verdade tiraria o botão da ordem de tab, e o motivo no
      // tooltip só existiria para quem usa mouse.
      expect(botao.disabled).toBe(false)
      expect(botao.getAttribute("aria-disabled")).toBe("true")
    }
  })

  it("shows the table with the classes it has", () => {
    renderPagina()
    expect(screen.getByText("21 turmas")).toBeTruthy()
    expect(screen.getByRole("searchbox", { name: /Buscar turma/ })).toBeTruthy()
  })
})
