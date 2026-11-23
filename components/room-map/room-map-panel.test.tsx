import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { resetarVersoesMapa } from "../allocation/versions-store"

import { RoomMapPanel } from "./room-map-panel"

afterEach(cleanup)
beforeEach(resetarVersoesMapa)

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

  it("links the door plates screen", () => {
    render(<RoomMapPanel />)
    expect(screen.getByRole("link", { name: /Placas das salas/ }).getAttribute("href")).toBe(
      "/salas/mapa/placas",
    )
  })

  it("opens the export dialog naming the file the operator gets", () => {
    render(<RoomMapPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }))
    expect(screen.getByRole("heading", { name: "Exportar o mapa de salas" })).toBeTruthy()
    expect(screen.getByText(/Versão 3 · semestre 2026\.1/)).toBeTruthy()
    expect(screen.getByText("mapa_salas_2026.1.pdf")).toBeTruthy()
    expect(
      screen.getByText(/Mapa completo \(\d+ salas, todos os blocos e turnos\)/),
    ).toBeTruthy()
    expect(screen.getByText(/Só o filtro atual \(nenhum filtro aplicado\)/)).toBeTruthy()
  })

  it("links the versions screen", () => {
    render(<RoomMapPanel />)
    expect(screen.getByRole("link", { name: "Versões" }).getAttribute("href")).toBe(
      "/salas/mapa/versoes",
    )
  })

  it("marks the next version as published and lists it among the versions", () => {
    render(<RoomMapPanel />)
    expect(screen.getByText(/versão 3 divulgada em 02\/03\/2026/)).toBeTruthy()
    expect(screen.getByText(/4 mudanças ainda não divulgadas/)).toBeTruthy()

    fireEvent.click(
      screen.getByRole("button", { name: "Marcar versão como divulgada" }),
    )
    fireEvent.click(
      screen.getByRole("button", { name: "Marcar versão 4 como divulgada" }),
    )

    expect(screen.getByText("Versão 4 registrada como divulgada.")).toBeTruthy()
    expect(screen.getByText("Versões do mapa")).toBeTruthy()
    expect(screen.getByText("Versão 4")).toBeTruthy()
    expect(screen.getByText(/mapa divulgado em dia/)).toBeTruthy()
  })

  it("marks the next version as published and lists it among the versions", () => {
    render(<RoomMapPanel />)
    expect(screen.getByText(/versão 3 divulgada em 02\/03\/2026/)).toBeTruthy()
    expect(screen.getByText(/4 mudanças ainda não divulgadas/)).toBeTruthy()

    fireEvent.click(
      screen.getByRole("button", { name: "Marcar versão como divulgada" }),
    )
    fireEvent.click(
      screen.getByRole("button", { name: "Marcar versão 4 como divulgada" }),
    )

    expect(screen.getByText("Versão 4 registrada como divulgada.")).toBeTruthy()
    expect(screen.getByText("Versões do mapa")).toBeTruthy()
    expect(screen.getByText("Versão 4")).toBeTruthy()
    expect(screen.getByText(/mapa divulgado em dia/)).toBeTruthy()
  })
})
