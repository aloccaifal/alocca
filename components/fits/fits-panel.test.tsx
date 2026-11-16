import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"

import { resetarTurmas } from "../classes/store"
import { encaixarAula, resetarEncaixes, salasDadasAtuais } from "./fits-store"
import { FitsPanel } from "./fits-panel"
import { aulasSemSala } from "./fits-data"

afterEach(cleanup)
beforeEach(() => {
  resetarTurmas()
  resetarEncaixes()
})

const renderPainel = (aulaInicial?: string) =>
  render(<FitsPanel aulaInicial={aulaInicial} />)

const aulasSemSalaFixture = (id: string) => {
  const aula = aulasSemSala.find((a) => a.id === id)
  if (!aula) throw new Error(`aula ${id} não existe no fixture`)
  return aula
}

describe("FitsPanel", () => {
  it("lists the classes waiting for a room with their reason", () => {
    renderPainel()
    expect(screen.getByText("912C")).toBeTruthy()
    expect(screen.getByText("Reoferta de Biologia")).toBeTruthy()
    expect(screen.getAllByText("Contraturno").length).toBeGreaterThan(0)
  })

  it("counts the pending classes in the card header", () => {
    renderPainel()
    expect(screen.getByText("6 pendentes")).toBeTruthy()
  })

  it("opens the first class waiting for a room and lists rooms free in its slots", () => {
    renderPainel()
    expect(document.body.textContent).toMatch(/salas? livres? nessas faixas/)
    expect(screen.getAllByText("Encaixar").length).toBeGreaterThan(0)
  })

  it("shows the class asked for in the link", () => {
    renderPainel("aula-reoferta-biologia")
    expect(
      screen.getByText("Reoferta de Biologia · Biologia"),
    ).toBeTruthy()
  })

  it("narrows the list with the search box", () => {
    renderPainel()
    fireEvent.change(screen.getByRole("searchbox", { name: /Buscar turma/ }), {
      target: { value: "Desenho" },
    })
    expect(
      screen
        .getAllByRole("button")
        .filter((b) => b.getAttribute("aria-current") !== null),
    ).toHaveLength(1)
    expect(screen.getByText("211C")).toBeTruthy()
  })

  it("filters by reason using the chips", () => {
    renderPainel()
    fireEvent.click(
      screen.getByRole("button", { name: "Filtrar por motivo: Reoferta" }),
    )
    expect(screen.getByText("Reoferta de Biologia")).toBeTruthy()
    expect(screen.queryByText("Desenho Técnico")).toBeNull()
  })

  it("gives a room to a class and says so", () => {
    renderPainel("aula-912c-fisica")
    const primeira = screen.getAllByText("Encaixar")[0]
    fireEvent.click(primeira)
    expect(screen.getByRole("status").textContent).toContain("encaixada na")
    expect(salasDadasAtuais()["aula-912c-fisica"]).toBeTruthy()
  })

  it("keeps a class already given a room out of the list until asked", () => {
    encaixarAula(aulasSemSalaFixture("aula-912c-fisica"), "BPRI-1-11")
    renderPainel()
    expect(screen.queryByText("912C")).toBeNull()
    fireEvent.click(screen.getByLabelText("Mostrar já encaixadas"))
    expect(screen.getByText("912C")).toBeTruthy()
    expect(screen.getAllByText("BPRI-1-11").length).toBeGreaterThan(0)
  })

  it("takes the room back from the room row itself", () => {
    encaixarAula(aulasSemSalaFixture("aula-912c-fisica"), "BPRI-1-11")
    renderPainel("aula-912c-fisica")
    fireEvent.click(screen.getByRole("button", { name: "Remover encaixe" }))
    expect(salasDadasAtuais()).toEqual({})
    expect(screen.getByRole("status").textContent).toContain(
      "voltou para as pendências",
    )
  })

  it("shows the conflict warning for a class in conflict", () => {
    renderPainel("aula-912c-fisica")
    expect(
      screen.getByText(
        "A aula mudou de dia ou de faixa de horário, e a sala de referência já tem uso na nova faixa.",
      ),
    ).toBeTruthy()
  })

  it("keeps the conflict warning off a reoferta class", () => {
    renderPainel("aula-reoferta-biologia")
    expect(
      screen.queryByText(
        "A aula mudou de dia ou de faixa de horário, e a sala de referência já tem uso na nova faixa.",
      ),
    ).toBeNull()
  })

  it("keeps the vistoria filter folded until asked, with one group inside", () => {
    renderPainel()
    expect(screen.getByText("Qualquer item de vistoria")).toBeTruthy()
    expect(screen.queryByText("Em funcionamento")).toBeNull()

    fireEvent.click(
      screen.getByRole("button", { name: "Itens de vistoria em funcionamento" }),
    )
    expect(screen.getByText("Em funcionamento")).toBeTruthy()
    expect(screen.getByRole("checkbox", { name: "Projetor" })).toBeTruthy()
  })

  it("shows a picked item as a chip that fits back out", () => {
    renderPainel()
    fireEvent.click(
      screen.getByRole("button", { name: "Itens de vistoria em funcionamento" }),
    )
    fireEvent.click(screen.getByRole("checkbox", { name: "Ar-condicionado" }))

    expect(screen.getByRole("button", { name: "Tirar Ar-condicionado" })).toBeTruthy()
    expect(screen.getByText("Limpar filtros")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Tirar Ar-condicionado" }))
    expect(screen.queryByRole("button", { name: "Tirar Ar-condicionado" })).toBeNull()
    expect(screen.getByText("Qualquer item de vistoria")).toBeTruthy()
  })

  it("offers the filter reset only while a filter is on", () => {
    renderPainel()
    expect(screen.queryByText("Limpar filtros")).toBeNull()

    fireEvent.click(
      screen.getByRole("button", { name: "Itens de vistoria em funcionamento" }),
    )
    fireEvent.click(screen.getByRole("checkbox", { name: "Projetor" }))
    fireEvent.click(document.body)
    expect(screen.getByText("Limpar filtros")).toBeTruthy()

    fireEvent.click(screen.getByText("Limpar filtros"))
    expect(screen.getByText("Qualquer item de vistoria")).toBeTruthy()
  })
})
