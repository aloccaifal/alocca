import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { resetarEncaixes } from "../fits/fits-store"
import { resetarUsos } from "../uses/uses-store"
import { resetarEventualidades } from "../calendar/eventuality-store"
import { SchedulePanel } from "./agenda-panel"

afterEach(() => {
  cleanup()
  resetarEncaixes()
  resetarUsos()
  resetarEventualidades()
})

const renderPainel = () => render(<SchedulePanel />)
const celula = (nome: string) => screen.getByRole("button", { name: nome })
const dialogo = () => screen.getByRole("dialog")

describe("SchedulePanel", () => {
  it("draws the rooms of the block with what each slot holds", () => {
    renderPainel()
    expect(celula("BPRI-1-24, 1ª aula: 912C")).toBeTruthy()
    expect(
      celula("BPRI-1-21, 1ª aula: Sala de projetos e monitoria"),
    ).toBeTruthy()
  })

  it("registers that the class will not happen and shows it on the grid", () => {
    renderPainel()
    fireEvent.click(celula("BPRI-1-24, 1ª aula: 912C"))
    fireEvent.change(within(dialogo()).getByLabelText("Motivo"), {
      target: { value: "Sala fechada para manutenção" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Registrar eventualidade" }))
    expect(celula("BPRI-1-24, 1ª aula: Sala fechada para manutenção")).toBeTruthy()
  })

  it("asks for the reason before it writes anything", () => {
    renderPainel()
    fireEvent.click(celula("BPRI-1-24, 1ª aula: 912C"))
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Registrar eventualidade" }))
    expect(within(dialogo()).getByRole("alert").textContent).toContain("motivo")
    // nada foi escrito: a grade continua com a aula de sempre
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Fechar" }))
    expect(celula("BPRI-1-24, 1ª aula: 912C")).toBeTruthy()
  })

  it("moves the class to another room when that is what was chosen", () => {
    renderPainel()
    fireEvent.click(celula("BPRI-1-24, 1ª aula: 912C"))
    fireEvent.click(
      within(dialogo()).getByRole("radio", {
        name: "A aula vai para outra sala só nesta data",
      }),
    )
    fireEvent.click(screen.getByLabelText("Sala que recebe a aula"))
    fireEvent.click(screen.getByRole("option", { name: "BPRI-1-11" }))
    fireEvent.change(within(dialogo()).getByLabelText("Motivo"), {
      target: { value: "Projetor quebrado" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Registrar eventualidade" }))
    expect(celula("BPRI-1-24, 1ª aula: Aula na BPRI-1-11")).toBeTruthy()
    expect(celula("BPRI-1-11, 1ª aula: 912C")).toBeTruthy()
  })

  it("lets the class move to its own room on another day", () => {
    renderPainel()
    fireEvent.click(celula("BPRI-1-24, 1ª aula: 912C"))
    fireEvent.click(
      within(dialogo()).getByRole("radio", {
        name: "A aula muda de data ou faixa de horário",
      }),
    )
    /* 24/04/2026 é sexta: a sala de referência da 912C está livre nessa faixa. */
    fireEvent.change(within(dialogo()).getByLabelText("Nova data"), {
      target: { value: "2026-04-24" },
    })
    fireEvent.click(screen.getByLabelText("Sala no destino"))
    /* A sala de referência da turma é candidato: no outro dia ela pode estar livre. */
    fireEvent.click(screen.getByRole("option", { name: "BPRI-1-24" }))
    fireEvent.change(within(dialogo()).getByLabelText("Motivo"), {
      target: { value: "Auditório reservado na quarta" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Registrar eventualidade" }))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("forgets the destination room when the date changes", () => {
    renderPainel()
    fireEvent.click(celula("BPRI-1-24, 1ª aula: 912C"))
    fireEvent.click(
      within(dialogo()).getByRole("radio", {
        name: "A aula muda de data ou faixa de horário",
      }),
    )
    fireEvent.click(screen.getByLabelText("Sala no destino"))
    fireEvent.click(screen.getByRole("option", { name: "BPRI-1-11" }))
    fireEvent.change(within(dialogo()).getByLabelText("Nova data"), {
      target: { value: "2026-04-22" },
    })
    fireEvent.change(within(dialogo()).getByLabelText("Motivo"), {
      target: { value: "Mudança de sala" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Registrar eventualidade" }))
    /* A sala escolhida era para outra data: sem reescolher, não se grava. */
    expect(
      within(dialogo()).getByText("Nenhuma sala livre nessas faixas de horário."),
    ).toBeTruthy()
  })

  it("offers the reservation on a free slot", () => {
    renderPainel()
    fireEvent.click(celula("BPRI-1-11, 1ª aula: Livre"))
    const link = within(dialogo()).getByRole("link", { name: "Reservar esta faixa" })
    expect(link.getAttribute("href")).toContain("sala=BPRI-1-11")
    expect(link.getAttribute("href")).toContain("faixas=1")
  })

  it("reads the day's eventualities beside the grid", () => {
    renderPainel()
    expect(
      screen.getByText("BPRI-1-07 · Evento · Coordenação de Hotelaria"),
    ).toBeTruthy()
  })

  it("shows the whole week of one room", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: "Semana da sala" }))
    for (const dia of ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]) {
      expect(screen.getByRole("columnheader", { name: new RegExp(dia) })).toBeTruthy()
    }
  })

  it("only consults a date that already went by", () => {
    renderPainel()
    fireEvent.change(screen.getByLabelText("Data"), {
      target: { value: "2026-04-10" },
    })
    expect(screen.getByText("Data passada: só consulta.")).toBeTruthy()
    // sexta-feira: a 3ª aula é a que acontece na sala de referência
    fireEvent.click(celula("BPRI-1-24, 3ª aula: 912C"))
    expect(
      within(dialogo()).queryByRole("button", { name: "Registrar eventualidade" }),
    ).toBeNull()
  })
})
