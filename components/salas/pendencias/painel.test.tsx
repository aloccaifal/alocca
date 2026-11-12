import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { PainelPendencias } from "./painel"

afterEach(cleanup)

const renderPainel = () => render(<PainelPendencias />)

const linhas = () =>
  [...document.querySelectorAll('[data-slot="table-body"] tr')].filter(
    (tr) => tr.querySelector('[data-slot="table-cell"]'),
  )

const celulas = (linha: Element) =>
  [...linha.querySelectorAll("[data-slot=table-cell]")].map(
    (td) => td.textContent?.trim(),
  )

const hrefDe = (el: HTMLElement) => el.closest("a")?.getAttribute("href")

/** ToggleGroup type="single" é radiogroup: o chip é radio, não button. */
const chip = (nome: string) => screen.getByRole("radio", { name: nome })

/**
 * Radix Select usa pointer capture e scrollIntoView, que o jsdom não tem: sem
 * estes dois stubs o gatilho abre nada e o teste vira falso negativo.
 */
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

const escolher = (gatilho: string, opcao: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: gatilho }))
  fireEvent.click(screen.getByRole("option", { name: opcao }))
}

describe("PainelPendencias", () => {
  it("opens on the first ten of fifteen", () => {
    renderPainel()
    expect(linhas().length).toBe(10)
    expect(screen.getByText("15 pendências")).toBeTruthy()
    expect(screen.getByText("1–10 de 15")).toBeTruthy()
    expect(screen.getByText("Página 1 de 2")).toBeTruthy()
  })

  it("shows every type chip with its count", () => {
    renderPainel()
    for (const nome of [
      "Todas (15)",
      "Turma sem sala (3)",
      "Acima da capacidade (1)",
      "Aula sem sala (7)",
      "Conflito com a nova versão do horário (2)",
      "Eventualidade sem ocorrência (1)",
      "Sem estimativa de alunos (1)",
    ]) {
      expect(chip(nome)).toBeTruthy()
    }
  })

  it("filters by type when a chip is clicked", () => {
    renderPainel()
    fireEvent.click(
      chip("Turma sem sala (3)"),
    )
    expect(linhas().length).toBe(3)
    expect(screen.getByText("3 pendências")).toBeTruthy()
    expect(
      screen.getAllByText("Turma sem sala").length,
    ).toBeGreaterThanOrEqual(3)
  })

  it("counts each chip against the other filters, not the whole semester", () => {
    renderPainel()
    escolher("Filtrar por curso", "Engenharia Civil")
    expect(chip("Todas (1)")).toBeTruthy()
    expect(chip("Acima da capacidade (1)")).toBeTruthy()
    expect(chip("Aula sem sala (0)")).toBeTruthy()
  })

  it("keeps the full count on the Todas chip while a type is picked", () => {
    // É o que o protótipo desenha: o chip "Todas" diz o que você veria ao
    // clicar nele, não o que está na tela agora.
    renderPainel()
    fireEvent.click(chip("Aula sem sala (7)"))
    expect(linhas().length).toBe(7)
    expect(chip("Todas (15)")).toBeTruthy()
  })

  it("sorts by course and puts rows without a course last", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: "Curso" }))
    expect(
      document.querySelector('th[aria-sort="ascending"]')?.textContent,
    ).toContain("Curso")
    expect(celulas(linhas()[0]!)[2]).toBe("Desenvolvimento de Sistemas")

    fireEvent.click(screen.getByRole("button", { name: "Curso" }))
    expect(
      document.querySelector('th[aria-sort="descending"]'),
    ).not.toBeNull()
  })

  it("returns to the prototype order on the third click", () => {
    renderPainel()
    const botao = () => screen.getByRole("button", { name: "Turno" })
    fireEvent.click(botao())
    fireEvent.click(botao())
    fireEvent.click(botao())
    expect(document.querySelector("th[aria-sort]")).toBeNull()
    expect(celulas(linhas()[0]!)).toEqual([
      "Turma sem sala",
      "911CNenhuma sala de referência na manhã",
      "Desenvolvimento de Sistemas",
      "Manhã",
      "Resolver",
    ])
  })

  it("walks to the second page and back", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }))
    expect(linhas().length).toBe(5)
    expect(screen.getByText("11–15 de 15")).toBeTruthy()
    expect(screen.getByText("Página 2 de 2")).toBeTruthy()
    expect(
      (screen.getByRole("button", { name: "Próxima página" }) as HTMLButtonElement).disabled,
    ).toBe(true)

    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }))
    expect(screen.getByText("1–10 de 15")).toBeTruthy()
    expect(
      (screen.getByRole("button", { name: "Página anterior" }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it("links the turma and Resolver to the screen that treats them", () => {
    renderPainel()
    const resolvers = screen
      .getAllByRole("link", { name: "Resolver" })
      .map(hrefDe)
    expect(resolvers.length).toBe(10)
    resolvers.forEach((href) => expect(href).toBe("/alocacao/turmas"))

    const turma = screen.getAllByRole("link", { name: "911C" })[0]!
    expect(hrefDe(turma)).toBe("/alocacao/turmas")
  })

  it("filters by course and shift through the selects", () => {
    renderPainel()
    escolher("Filtrar por curso", "Química")
    expect(linhas().length).toBe(1)
    expect(screen.getByText("1 pendência")).toBeTruthy()

    escolher("Filtrar por turno", "Noite")
    expect(screen.getByText("Nenhuma pendência com estes filtros.")).toBeTruthy()
    expect(screen.queryByText(/de 15/)).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }))
    expect(linhas().length).toBe(10)
  })
})
