import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { resetarVersoesMapa } from "@/components/allocation/versions-store"

import BacklogPage from "./page"

afterEach(cleanup)
beforeEach(resetarVersoesMapa)

const renderPagina = () => render(<BacklogPage />)

describe("BacklogPage", () => {
  it("opens the dialog that marks the next version as published", () => {
    renderPagina()
    const botao = screen.getByRole("button", {
      name: "Marcar versão como divulgada",
    }) as HTMLButtonElement
    expect(botao.disabled).toBe(false)

    fireEvent.click(botao)
    expect(
      screen.getByText("Marcar a versão 4 como divulgada"),
    ).toBeTruthy()
    expect(screen.getByText("O sistema não envia o mapa.")).toBeTruthy()
    expect(screen.getByLabelText(/Observação para a versão/)).toBeTruthy()
  })

  it("records the version and says what happened", () => {
    renderPagina()
    fireEvent.click(
      screen.getByRole("button", { name: "Marcar versão como divulgada" }),
    )
    fireEvent.change(screen.getByLabelText(/Observação para a versão/), {
      target: { value: "enviada à D.E por e-mail" },
    })
    fireEvent.click(
      screen.getByRole("button", { name: "Marcar versão 4 como divulgada" }),
    )
    expect(screen.getByText("Versão 4 registrada como divulgada.")).toBeTruthy()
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
