import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import FixedUsesPage from "./page"

afterEach(cleanup)

const renderPagina = () => render(<FixedUsesPage />)

describe("FixedUsesPage", () => {
  it("says what the screen is and what it does", () => {
    renderPagina()
    expect(
      screen.getByRole("heading", { name: "Usos fixos e destinações" }),
    ).toBeTruthy()
    expect(
      screen.getByText(/Turnos inteiros de salas reservados no semestre/),
    ).toBeTruthy()
  })

  it("shows the two lists the semester opened with", () => {
    renderPagina()
    expect(screen.getByText("Usos fixos não letivos")).toBeTruthy()
    expect(screen.getByText("Destinações")).toBeTruthy()
  })

  it("keeps the import action focusable and marked aria-disabled", () => {
    renderPagina()
    const botao = screen.getByRole("button", {
      name: "Importar planilha",
    }) as HTMLButtonElement
    // disabled de verdade tiraria o botão da ordem de tab, e o motivo no tooltip
    // só existiria para quem usa mouse.
    expect(botao.disabled).toBe(false)
    expect(botao.getAttribute("aria-disabled")).toBe("true")
  })
})
