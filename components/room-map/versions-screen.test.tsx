import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { marcarVersaoDivulgada, resetarVersoesMapa } from "../allocation/versions-store"

import { VersoesTela } from "./versions-screen"

afterEach(cleanup)
beforeEach(resetarVersoesMapa)

describe("VersoesTela", () => {
  it("lists the versions with the date and who published each one", () => {
    render(<VersoesTela />)
    expect(screen.getByText("Versão 3")).toBeTruthy()
    expect(screen.getByText("02/03/2026")).toBeTruthy()
    expect(screen.getByText("Paulo Henrique Lima")).toBeTruthy()
    expect(screen.getByText("vigente")).toBeTruthy()
  })

  it("opens the newest version and names what it is compared with", () => {
    render(<VersoesTela />)
    expect(
      screen.getByRole("heading", { name: "Mudanças da versão 3" }),
    ).toBeTruthy()
    expect(screen.getByText("Comparada com a versão 2")).toBeTruthy()
    expect(screen.getByText("Sala e turno")).toBeTruthy()
    expect(screen.getByText("BPRI-1-07 · manhã")).toBeTruthy()
  })

  it("shows what each change took away and what it put in", () => {
    render(<VersoesTela />)
    expect(screen.getAllByText("411C").map((e) => e.tagName).sort()).toEqual(["B", "DEL"])
    expect(
      screen.getAllByText("sem turma").some((e) => e.tagName === "DEL"),
    ).toBe(true)
  })

  it("selects another version from the list", () => {
    render(<VersoesTela />)
    fireEvent.click(screen.getByRole("button", { name: "Versão 2" }))
    expect(
      screen.getByRole("heading", { name: "Mudanças da versão 2" }),
    ).toBeTruthy()
    expect(screen.getByText("BQUI-1-13 · tarde")).toBeTruthy()
  })

  it("says the first version is the starting point, with nothing to compare", () => {
    render(<VersoesTela />)
    fireEvent.click(screen.getByRole("button", { name: "Versão 1" }))
    expect(screen.getByText("Primeira versão do semestre")).toBeTruthy()
    expect(screen.getByText("Sem comparação")).toBeTruthy()
    expect(
      screen.getByText("A versão 1 é o ponto de partida do semestre."),
    ).toBeTruthy()
  })

  it("marks the newest published as the one in force", () => {
    marcarVersaoDivulgada("enviada à D.E por e-mail")
    render(<VersoesTela />)
    expect(
      screen.getByRole("heading", { name: "Mudanças da versão 4" }),
    ).toBeTruthy()
    expect(screen.getByText("enviada à D.E por e-mail")).toBeTruthy()
    expect(screen.getAllByText("vigente")).toHaveLength(1)
  })
})
