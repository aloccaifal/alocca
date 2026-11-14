import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { RoomMapPanel } from "./room-map-panel"

afterEach(cleanup)

const codigosDaTabela = () =>
  [...document.querySelectorAll("tbody tr td:first-child b")].map((b) => b.textContent)

describe("RoomMapPanel", () => {
  it("lists the rooms with what each turn holds", () => {
    render(<RoomMapPanel />)
    expect(codigosDaTabela()).toContain("BPRI-1-21")
    expect(screen.getAllByText("Sala de projetos e monitoria").length).toBeGreaterThan(0)
  })

  it("shows the observation column when one turn is chosen", () => {
    render(<RoomMapPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Noite" }))
    expect(screen.getByRole("columnheader", { name: "Observação" })).toBeTruthy()
    expect(screen.getByText("Acima da capacidade")).toBeTruthy()
  })

  it("warns about the classes with no room and links to allocate them", () => {
    render(<RoomMapPanel />)
    expect(screen.getByText("Turmas sem sala de referência")).toBeTruthy()
    const link = screen.getByRole("link", { name: "911C" })
    expect(link.getAttribute("href")).toBe("/alocacao/turmas/911c-manha/alocar")
  })

  it("filters the rooms by block", () => {
    render(<RoomMapPanel />)
    fireEvent.click(screen.getByLabelText("Bloco"))
    fireEvent.click(screen.getByRole("option", { name: "Bloco de Química" }))
    const codigos = codigosDaTabela()
    expect(codigos.length).toBeGreaterThan(0)
    expect(codigos.every((c) => c?.startsWith("BQUI"))).toBe(true)
  })

  it("goes back to every turn when the neutral option is chosen", () => {
    render(<RoomMapPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Noite" }))
    fireEvent.click(screen.getByRole("button", { name: "Todos" }))
    expect(screen.getAllByText("Turmas sem sala de referência").length).toBe(1)
    expect(
      (screen.getByRole("button", { name: "Todos" }) as HTMLButtonElement).getAttribute(
        "aria-pressed",
      ),
    ).toBe("true")
    expect(screen.getByRole("columnheader", { name: "Manhã" })).toBeTruthy()
  })

  it("keeps the actions that need a service focusable and aria-disabled", () => {
    render(<RoomMapPanel />)
    for (const nome of [
      "Versões",
      "Placas das salas",
      "Exportar",
      "Marcar versão como divulgada",
    ]) {
      const botao = screen.getByRole("button", { name: nome }) as HTMLButtonElement
      expect(botao.disabled).toBe(false)
      expect(botao.getAttribute("aria-disabled")).toBe("true")
    }
  })
})
