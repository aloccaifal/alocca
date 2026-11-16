import { cleanup, fireEvent, render, screen } from "@testing-library/react"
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

  it("opens the sheet import from the toolbar", () => {
    renderPagina()
    const botao = screen.getByRole("button", { name: "Importar planilha" }) as HTMLButtonElement
    expect(botao.disabled).toBe(false)

    fireEvent.click(botao)
    expect(
      screen.getByText("Importar usos fixos e destinações por planilha"),
    ).toBeTruthy()
  })
})
