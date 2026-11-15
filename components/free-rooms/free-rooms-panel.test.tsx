import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { FreeRoomsPanel } from "./free-rooms-panel"

afterEach(cleanup)

const renderPainel = () => render(<FreeRoomsPanel />)

const codigoDaPrimeiraSala = () =>
  [...document.querySelectorAll("tbody tr td:first-child b")].map((b) => b.textContent)

describe("FreeRoomsPanel", () => {
  it("lists the rooms free in the asked slots and keeps out the ones with class", () => {
    renderPainel()
    const codigos = codigoDaPrimeiraSala()
    expect(codigos).toContain("BPRI-1-11")
    expect(codigos).not.toContain("BPRI-1-24")
    expect(screen.getByText(/salas livres/)).toBeTruthy()
  })

  it("says why each room stayed on the list", () => {
    renderPainel()
    expect(screen.getAllByText("livre").length).toBeGreaterThan(0)
  })

  it("says the campus has no regular class on a weekend", () => {
    renderPainel()
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-04-18" } })
    expect(screen.getByText("Fim de semana.")).toBeTruthy()
  })

  it("names the holiday when the day has no class", () => {
    renderPainel()
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-04-21" } })
    expect(screen.getByText("21/04/2026 é dia sem aula.")).toBeTruthy()
    expect(screen.getByText(/Tiradentes/)).toBeTruthy()
  })

  it("asks for a slot when nothing was chosen", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: "1ª · 7h00" }))
    fireEvent.click(screen.getByRole("button", { name: "2ª · 7h50" }))
    expect(
      screen.getByText("Escolha ao menos uma faixa de horário."),
    ).toBeTruthy()
  })

  it("drops the room whose equipment the class needs is broken", () => {
    renderPainel()
    // 5ª aula da manhã: a BPRI-1-07 está livre, mas o ar-condicionado está quebrado.
    fireEvent.click(screen.getByRole("button", { name: "1ª · 7h00" }))
    fireEvent.click(screen.getByRole("button", { name: "2ª · 7h50" }))
    fireEvent.click(screen.getByRole("button", { name: "5ª · 10h40" }))
    expect(codigoDaPrimeiraSala()).toContain("BPRI-1-07")

    fireEvent.click(screen.getByRole("checkbox", { name: "Ar-condicionado" }))
    expect(codigoDaPrimeiraSala()).not.toContain("BPRI-1-07")
  })

  it("hands the room, the date and the slots to the reservation screen", () => {
    renderPainel()
    const link = screen.getAllByRole("link", { name: "Reservar" })[0]
    const href = link.getAttribute("href") ?? ""
    expect(href).toContain("/salas/reservas?")
    expect(href).toContain("nova=1")
    expect(href).toContain("data=2026-04-15")
    expect(href).toContain("turno=Manh%C3%A3")
    expect(href).toContain("faixas=1%2C2")
  })

  it("counts the rooms that stayed out and says nothing invented about them", () => {
    renderPainel()
    expect(screen.getByText(/salas ficaram de fora/)).toBeTruthy()
  })
})
