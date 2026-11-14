import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { resetarReservas } from "./booking-store"
import { BookingsPanel } from "./bookings-panel"

afterEach(() => {
  cleanup()
  resetarReservas()
})

const dialogo = () => screen.getByRole("dialog")

describe("BookingsPanel", () => {
  it("lists the reservations of the semester", () => {
    render(<BookingsPanel />)
    expect(screen.getByText("Coordenação de Hotelaria")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Ativas 12" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Canceladas 2" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Todas 14" })).toBeTruthy()
  })

  it("registers a reservation in a room that is free", () => {
    render(<BookingsPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    fireEvent.change(within(dialogo()).getByLabelText("Responsável"), {
      target: { value: "Coordenação de Eventos" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar reserva" }))
    expect(screen.getByRole("status").textContent).toContain(
      "Reserva registrada na BPRI-1-11 em 15/04/2026.",
    )
    expect(screen.getByText("Coordenação de Eventos")).toBeTruthy()
  })

  it("keeps the save locked while the room has a class in the slot", () => {
    render(<BookingsPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    fireEvent.click(within(dialogo()).getByLabelText("Sala"))
    fireEvent.click(screen.getByRole("option", { name: "BPRI-1-24 · 40 cadeiras" }))
    expect(within(dialogo()).getByText("Sala com uso nessa data")).toBeTruthy()
    expect(
      (within(dialogo()).getByRole("button", { name: "Salvar reserva" }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it("cancels a reservation with the reason it says", () => {
    render(<BookingsPanel />)
    fireEvent.click(screen.getAllByRole("button", { name: "Cancelar reserva" })[0])
    fireEvent.change(within(dialogo()).getByLabelText("Motivo"), {
      target: { value: "Evento adiado" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Cancelar reserva" }))
    expect(screen.getByRole("status").textContent).toContain("Reserva cancelada.")
    expect(screen.getByRole("button", { name: "Ativas 11" })).toBeTruthy()
  })

  it("opens the form with the slot another screen asked for", () => {
    render(
      <BookingsPanel nova={{ sala: "BPRI-1-03", data: "2026-04-22", turno: "Manhã", faixas: [3] }} />,
    )
    expect(within(dialogo()).getByText("Nova reserva")).toBeTruthy()
    expect(within(dialogo()).getByLabelText("Primeira data").getAttribute("value")).toBe(
      "2026-04-22",
    )
  })

  it("opens a reservation to change it", () => {
    render(<BookingsPanel editarId="r2" />)
    expect(within(dialogo()).getByText("Alterar reserva da BPRI-1-07")).toBeTruthy()
    fireEvent.change(within(dialogo()).getByLabelText("Participantes"), {
      target: { value: "25" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar alteração" }))
    expect(screen.getByRole("status").textContent).toContain("alterada")
  })

  it("makes a new reservation after an edit was opened from the address", () => {
    render(<BookingsPanel editarId="r2" />)
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Cancelar" }))
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    expect(within(dialogo()).getByText("Nova reserva")).toBeTruthy()
    fireEvent.change(within(dialogo()).getByLabelText("Responsável"), {
      target: { value: "Monitoria de Cálculo" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar reserva" }))
    expect(screen.getByRole("status").textContent).toContain("Reserva registrada")
    expect(screen.getByText("Monitoria de Cálculo")).toBeTruthy()
  })

  it("keeps the dialog open when the number of participants is not a count", () => {
    render(<BookingsPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    fireEvent.change(within(dialogo()).getByLabelText("Responsável"), {
      target: { value: "Palestra" },
    })
    fireEvent.change(within(dialogo()).getByLabelText("Participantes"), {
      target: { value: "0" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar reserva" }))
    expect(within(dialogo()).getByRole("alert").textContent).toContain("participantes")
    expect(screen.queryByText("Palestra")).toBeNull()
  })

  it("narrows the list by room or responsible", () => {
    render(<BookingsPanel />)
    fireEvent.change(screen.getByRole("searchbox", { name: /Buscar sala/ }), {
      target: { value: "Hotelaria" },
    })
    expect(screen.getByText("Coordenação de Hotelaria")).toBeTruthy()
    expect(screen.queryByText("Grêmio estudantil")).toBeNull()
  })

  it("keeps the import action focusable and marked aria-disabled", () => {
    render(<BookingsPanel />)
    const botao = screen.getByRole("button", {
      name: "Importar reservas recorrentes",
    }) as HTMLButtonElement
    expect(botao.disabled).toBe(false)
    expect(botao.getAttribute("aria-disabled")).toBe("true")
  })
})
