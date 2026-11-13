import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { PainelTurmas } from "./painel"

afterEach(cleanup)

const renderPainel = () => render(<PainelTurmas />)

const linhas = () =>
  [...document.querySelectorAll('[data-slot="table-body"] tr')].filter(
    (tr) => tr.querySelector('[data-slot="table-cell"]'),
  )

const celulas = (linha: Element) =>
  [...linha.querySelectorAll("[data-slot=table-cell]")].map((td) =>
    td.textContent?.trim(),
  )

const cabecalhos = () =>
  [...document.querySelectorAll('[data-slot="table-head"]')].map((th) =>
    th.textContent?.trim(),
  )

const buscar = (texto: string) =>
  fireEvent.change(screen.getByRole("searchbox", { name: /Buscar turma/ }), {
    target: { value: texto },
  })

/**
 * Radix Select usa pointer capture e scrollIntoView, que o jsdom não tem: sem
 * estes stubs o gatilho abre nada e o teste vira falso negativo.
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

describe("PainelTurmas", () => {
  it("opens on the first ten of the 21 classes", () => {
    renderPainel()
    expect(linhas()).toHaveLength(10)
    expect(screen.getByText("21 turmas")).toBeTruthy()
    expect(screen.getByText("1–10 de 21")).toBeTruthy()
    expect(screen.getByText("Página 1 de 3")).toBeTruthy()
  })

  it("shows the prototype order and the first row as drawn", () => {
    renderPainel()
    expect(celulas(linhas()[0])).toEqual([
      "911Cingresso",
      "Desenvolvimento de SistemasTécnico",
      "Manhã",
      "40",
      "sem sala",
      "—",
      "Sem sala",
      "Alocar",
    ])
  })

  it("marks a class without an estimate with a dash, not a zero", () => {
    renderPainel()
    buscar("gestão de turismo")
    expect(celulas(linhas()[0])).toEqual([
      "1º P de Gestão de Turismoingresso",
      "Gestão de Turismo",
      "Noite",
      "—",
      "sem sala",
      "—",
      "Sem sala",
      "Alocar",
    ])
  })

  it("narrows rows with free text", () => {
    renderPainel()
    buscar("química")
    expect(linhas()).toHaveLength(4)
    expect(screen.getByText("4 turmas")).toBeTruthy()
  })

  it("filters by situation", () => {
    renderPainel()
    escolher("Filtrar por situação", "Sem sala")
    expect(linhas()).toHaveLength(3)
    expect(cabecalhos().length).toBeGreaterThan(0)
  })

  it("sorts by students, then reverses, then returns to the prototype order", () => {
    renderPainel()
    const cabecalho = screen.getByRole("button", {
      name: /Quantidade de alunos considerada/,
    })

    fireEvent.click(cabecalho)
    expect(celulas(linhas()[0])[3]).toBe("22")
    expect(cabecalho.getAttribute("aria-hidden")).toBeNull()

    fireEvent.click(cabecalho)
    expect(celulas(linhas()[0])[3]).toBe("45")

    fireEvent.click(cabecalho)
    expect(celulas(linhas()[0])[0]).toBe("911Cingresso")
  })

  it("hides a column when it is unchecked in the chooser", () => {
    renderPainel()
    expect(cabecalhos()).toContain("Cadeiras")

    fireEvent.click(screen.getByRole("button", { name: "Colunas" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Cadeiras" }))
    fireEvent.click(document.body)

    expect(cabecalhos()).not.toContain("Cadeiras")
    expect(cabecalhos()).toContain("Turma")
    // sete colunas visíveis: a linha perdeu uma célula
    expect(celulas(linhas()[0])).toHaveLength(7)
  })

  it("keeps the Turma column out of the chooser", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: "Colunas" }))
    expect(screen.queryByRole("checkbox", { name: "Turma" })).toBeNull()
    expect(screen.getByRole("checkbox", { name: "Curso" })).toBeTruthy()
  })

  it("walks to the second page and back", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }))
    expect(screen.getByText("11–20 de 21")).toBeTruthy()
    expect(screen.getByText("Página 2 de 3")).toBeTruthy()
    expect(linhas()).toHaveLength(10)

    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }))
    expect(screen.getByText("1–10 de 21")).toBeTruthy()
  })

  it("clamps to the last page when a filter shrinks the list", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: "Última página" }))
    expect(screen.getByText("Página 3 de 3")).toBeTruthy()
    buscar("edificações")
    // cinco turmas de Edificações cabem numa página: a 3 deixa de existir
    expect(screen.getByText("Página 1 de 1")).toBeTruthy()
  })

  it("points the code and the row action at that class detail screen", () => {
    renderPainel()
    expect(screen.getByRole("link", { name: "911C" }).getAttribute("href")).toBe(
      "/alocacao/turmas/911c-manha",
    )
    expect(
      screen.getAllByRole("link", { name: "Alocar" })[0].getAttribute("href"),
    ).toBe("/alocacao/turmas/911c-manha")
    expect(
      screen.getAllByRole("link", { name: "Trocar sala" })[0].getAttribute("href"),
    ).toBe("/alocacao/turmas/912c-manha")
  })

  it("offers to clear filters when nothing matches", () => {
    renderPainel()
    buscar("zzzz")
    expect(screen.getByText("Nenhuma turma com estes filtros.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }))
    expect(linhas()).toHaveLength(10)
  })
})
