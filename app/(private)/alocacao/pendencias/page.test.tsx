import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import PendenciasPage from "./page"

afterEach(cleanup)

const renderPagina = () => render(<PendenciasPage />)

describe("PendenciasPage", () => {
  it("keeps the unpublished action focusable and marks it aria-disabled", () => {
    renderPagina()
    const botao = screen.getByRole("button", {
      name: /Marcar versão como divulgada/,
    }) as HTMLButtonElement
    // disabled de verdade tiraria o botão da ordem de tab, e o motivo no tooltip
    // só existiria para quem usa mouse.
    expect(botao.disabled).toBe(false)
    expect(botao.getAttribute("aria-disabled")).toBe("true")
  })

  it("names the controls that open the treatment screen", () => {
    renderPagina()
    expect(
      screen.getByText(/Clique no nome da turma, ou em Resolver, para tratar/),
    ).toBeTruthy()
    // A linha inteira não é clicável; a frase do protótipo prometia o que não há.
    expect(screen.queryByText(/Clique numa linha/)).toBeNull()
  })
})
