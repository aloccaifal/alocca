import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { act } from "@testing-library/react"

import { definirSala, resetarTurmas } from "../classes/store"
import { BacklogPanel } from "./panel"
import { registrarPendenciasDaImportacao } from "./store"

afterEach(() => {
  cleanup()
  resetarTurmas()
  registrarPendenciasDaImportacao([])
})

const renderPainel = () => render(<BacklogPanel />)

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
  it("opens on the first ten of eleven, computed from the classes", () => {
    renderPainel()
    expect(linhas().length).toBe(10)
    expect(screen.getByText("11 pendências")).toBeTruthy()
    expect(screen.getByText("1–10 de 11")).toBeTruthy()
    expect(screen.getByText("Página 1 de 2")).toBeTruthy()
  })

  it("shows every type chip with its count", () => {
    renderPainel()
    for (const nome of [
      "Todas (11)",
      "Turma sem sala (3)",
      "Acima da capacidade (1)",
      "Aula sem sala (6)",
      "Conflito com a nova versão do horário (0)",
      "Eventualidade sem ocorrência (0)",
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
    fireEvent.click(chip("Aula sem sala (6)"))
    expect(linhas().length).toBe(6)
    expect(chip("Todas (11)")).toBeTruthy()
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
    expect(linhas().length).toBe(1)
    expect(screen.getByText("11–11 de 11")).toBeTruthy()
    expect(screen.getByText("Página 2 de 2")).toBeTruthy()
    expect(
      (screen.getByRole("button", { name: "Próxima página" }) as HTMLButtonElement).disabled,
    ).toBe(true)

    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }))
    expect(screen.getByText("1–10 de 11")).toBeTruthy()
    expect(
      (screen.getByRole("button", { name: "Página anterior" }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it("links the turma and Resolver to that class's own page", () => {
    renderPainel()
    const resolvers = screen
      .getAllByRole("link", { name: "Resolver" })
      .map(hrefDe)
    expect(resolvers.length).toBe(10)
    resolvers.forEach((href) => expect(href).toMatch(/^\/alocacao\/turmas\/[a-z0-9-]+$/))

    const turma = screen.getAllByRole("link", { name: "911C" })[0]!
    expect(hrefDe(turma)).toBe("/alocacao/turmas/911c-manha")
  })

  it("filters by course and shift through the selects", () => {
    renderPainel()
    escolher("Filtrar por curso", "Química")
    expect(linhas().length).toBe(1)
    expect(screen.getByText("1 pendência")).toBeTruthy()

    escolher("Filtrar por turno", "Noite")
    expect(screen.getByText("Nenhuma pendência com estes filtros.")).toBeTruthy()
    expect(screen.queryByText(/de 11/)).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }))
    expect(linhas().length).toBe(10)
  })

  it("alocar a sala tira a turma de Turma sem sala na hora", () => {
    renderPainel()
    expect(chip("Turma sem sala (3)")).toBeTruthy()
    act(() => void definirSala("911c-manha", "BPRI-1-24", "01/03/2026"))
    expect(chip("Turma sem sala (2)")).toBeTruthy()
    expect(chip("Todas (10)")).toBeTruthy()
  })

  it("aula do PDF que não entrou aparece como conflito com o horário", () => {
    renderPainel()
    act(() =>
      registrarPendenciasDaImportacao([
        { turma: "211C Manhã", disciplina: "Desenho", dia: "Segunda", faixas: [1, 2], motivo: "aula_manual", aulaManualId: 3 },
      ]),
    )
    fireEvent.click(chip("Conflito com a nova versão do horário (1)"))
    expect(linhas().length).toBe(1)
    expect(screen.getByText(/Desenho, segunda-feira, 1ª e 2ª aula: não entrou/)).toBeTruthy()
    expect(hrefDe(screen.getByRole("link", { name: "211C" }))).toBe("/alocacao/turmas/211c-manha")
  })
})
