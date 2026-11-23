import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import { turmas as fixture } from "../classes/classes-data"
import { salasAtuais } from "../registry/registry-store"

import { PlacasTela } from "./signs-screen"

beforeEach(() => {
  vi.spyOn(window, "print").mockImplementation(() => {})
})

const props = {
  salas: salasAtuais(),
  turmas: fixture,
  encaixes: {},
  semestre: "2026.1",
  versao: 3,
  data: "15/11/2026",
}

const areaDeImpressao = () => document.querySelector("[data-print-placa]")

describe("PlacasTela", () => {
  it("lists the rooms of the first block and previews the first one", () => {
    render(<PlacasTela {...props} />)
    expect(screen.getByRole("heading", { name: "Placas das salas" })).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Prévia da placa" })).toBeTruthy()
    expect(screen.getAllByText("BPRI-1-03").length).toBeGreaterThan(1)
    expect(screen.getAllByText(/aulas: manhã/).length).toBeGreaterThan(0)
  })

  it("leaves a deactivated room out of the list", () => {
    render(<PlacasTela {...props} />)
    fireEvent.change(screen.getByLabelText("Bloco"), { target: { value: "BPRI" } })
    expect(screen.queryByText("BPRI-T-01")).toBeNull()
  })

  it("shows the institution, the semester and the version on the plate", () => {
    render(<PlacasTela {...props} />)
    expect(screen.getByText("IFAL · Campus Maceió")).toBeTruthy()
    expect(screen.getByText("Semestre")).toBeTruthy()
    expect(screen.getByText("2026.1")).toBeTruthy()
    expect(screen.getByText("Gerada em 15/11/2026 · mapa de salas, versão 3")).toBeTruthy()
    expect(screen.getByText("placa_BPRI-1-03_2026.1.pdf")).toBeTruthy()
  })

  it("without a published version, the plate says so instead of inventing a number", () => {
    render(<PlacasTela {...props} versao={null} />)
    expect(screen.getByText("Gerada em 15/11/2026 · mapa de salas, sem versão divulgada")).toBeTruthy()
  })

  it("switches the block and the room that is previewed", () => {
    render(<PlacasTela {...props} />)
    fireEvent.change(screen.getByLabelText("Bloco"), { target: { value: "BINF" } })
    fireEvent.click(screen.getByRole("button", { name: /BINF-1-02/ }))
    expect(screen.getByText("placa_BINF-1-02_2026.1.pdf")).toBeTruthy()
    expect(screen.getByText(/Laboratório/)).toBeTruthy()
  })

  it("prints the room being previewed when one plate is exported", () => {
    render(<PlacasTela {...props} />)
    fireEvent.click(screen.getByRole("button", { name: "Exportar esta placa" }))
    expect(window.print).toHaveBeenCalled()
    const area = areaDeImpressao()!
    expect(area.querySelectorAll("article").length).toBe(1)
    expect(area.textContent).toContain("BPRI-1-03")
  })

  it("opens the export dialog naming the file the operator gets", () => {
    render(<PlacasTela {...props} />)
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    expect(screen.getByRole("heading", { name: "Exportar todas as placas" })).toBeTruthy()
    expect(screen.getByText("placas_2026.1_BPRI.pdf")).toBeTruthy()
    expect(screen.getByText(/Todas as salas ativas do campus \(\d+ salas\)/)).toBeTruthy()
    expect(screen.getByText("Incluir salas sem aulas no semestre")).toBeTruthy()
  })

  it("prints one page per room in the chosen scope", () => {
    render(<PlacasTela {...props} />)
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    const area = areaDeImpressao()!
    expect(area.querySelectorAll("article").length).toBeGreaterThan(1)
  })

  it("links back to the map", () => {
    render(<PlacasTela {...props} />)
    expect(screen.getByRole("link", { name: /Voltar ao mapa/ }).getAttribute("href")).toBe(
      "/salas/mapa",
    )
  })
})

