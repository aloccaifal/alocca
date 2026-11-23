import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { Greeting } from "./greeting"
import { Home } from "./home"

afterEach(cleanup)

const renderHome = () => render(<Home saudacao={<Greeting nome="Paulo Henrique Lima" />} />)

const hrefDe = (el: HTMLElement | null) =>
  el?.closest("a")?.getAttribute("href") ?? el?.getAttribute("href") ?? null

describe("Home", () => {
  it("greets by first name only", () => {
    renderHome()
    const h1 = screen.getByRole("heading", { level: 1 })
    expect(h1.textContent).toMatch(/^(Bom dia|Boa tarde|Boa noite), Paulo$/)
  })

  it("links Ver mapa de salas to the real map route", () => {
    renderHome()
    const link = screen.getByRole("link", { name: /Ver mapa de salas/ })
    expect(hrefDe(link)).toBe("/salas/mapa")
  })

  it("omits actions that have no route or backend yet", () => {
    renderHome()
    expect(
      screen.queryByRole("button", { name: /Marcar versão como divulgada/ }),
    ).toBeNull()
    expect(screen.queryByRole("link", { name: /^Versões$/ })).toBeNull()
  })

  it("shows every KPI value with its suffix", () => {
    renderHome()
    expect(screen.getByText("18").textContent).toBe("18")
    expect(screen.getByText("de 21").textContent).toBe("de 21")
    expect(
      screen.getByText("turmas com sala de referência").textContent,
    ).toBe("turmas com sala de referência")
  })

  it("exposes progress as a real progressbar with the computed percentage", () => {
    renderHome()
    expect(
      screen.getByRole("progressbar", { name: "Vistoria das salas" }).getAttribute(
        "aria-valuenow",
      ),
    ).toBe("88")
    expect(
      screen.getByRole("progressbar", { name: "Aulas de encaixe" }).getAttribute(
        "aria-valuenow",
      ),
    ).toBe("0")
  })

  it("marks the old value of a map change as removed", () => {
    renderHome()
    const removidos = [...document.querySelectorAll("del")].map(
      (d) => d.textContent,
    )
    expect(removidos).toContain("411C")
    expect(removidos).toContain("sem turma")
  })

  it("points each Resolver at the class that has the pendência", () => {
    renderHome()
    const resolvers = screen.getAllByText("Resolver").map((el) => hrefDe(el))
    expect(resolvers.length).toBe(5)
    resolvers.forEach((href) => expect(href).toMatch(/^\/alocacao\/turmas\/[a-z0-9-]+$/))
  })

  it("gives every explanation button an accessible name", () => {
    renderHome()
    expect(screen.getAllByRole("button", { name: /^O que é:/ }).length).toBe(4)
  })

  it("counts the pendências left out of the short list", () => {
    renderHome()
    const link = screen.getByRole("link", { name: /Ver as outras 6 pendências/ })
    expect(hrefDe(link)).toBe("/alocacao/pendencias")
  })
})
