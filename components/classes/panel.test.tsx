import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { turmaDaLista, turmasDeExemplo } from "./fixture-turmas"
import { ClassesPanel } from "./panel"

afterEach(cleanup)

const renderPainel = (turmas = turmasDeExemplo(), erroDeLeitura?: string) =>
  render(<ClassesPanel turmas={turmas} erroDeLeitura={erroDeLeitura} />)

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
  it("abre nas dez primeiras das 13 turmas", () => {
    renderPainel()
    expect(linhas()).toHaveLength(10)
    expect(screen.getByText("13 turmas")).toBeTruthy()
    expect(screen.getByText("1–10 de 13")).toBeTruthy()
    expect(screen.getByText("Página 1 de 2")).toBeTruthy()
  })

  it("mostra o que o serviço calculou, na ordem recebida", () => {
    renderPainel()
    expect(celulas(linhas()[0])).toEqual([
      "911Cingresso",
      "Desenvolvimento de Sistemas",
      "Manhã",
      "40",
      "sem sala",
      "—",
      "Sem sala",
      "Alocar",
    ])
    expect(celulas(linhas()[1])).toEqual([
      "211C",
      "Desenvolvimento de Sistemas",
      "Manhã",
      "30",
      "BPRI-1-04",
      "35",
      "Alocada",
      "Trocar sala",
    ])
  })

  it("marca turma sem estimativa com traço, não com zero", () => {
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

  it("estreita as linhas com texto livre", () => {
    renderPainel()
    buscar("química")
    expect(screen.getByText("9 turmas")).toBeTruthy()
  })

  it("filtra por situação Sem sala", () => {
    renderPainel()
    escolher("Filtrar por situação", "Sem sala")
    expect(linhas()).toHaveLength(2)
    expect(cabecalhos().length).toBeGreaterThan(0)
  })

  it("RF059: abre já filtrada pela situação que veio do número da Início", () => {
    render(<ClassesPanel turmas={turmasDeExemplo()} situacaoInicial="acima_da_capacidade" />)
    expect(screen.getByText("1 turma")).toBeTruthy()
    expect(celulas(linhas()[0])).toContain("Acima da capacidade")
    expect(screen.getByRole("combobox", { name: "Filtrar por situação" }).textContent).toBe("Acima da capacidade")
  })

  it("RF059: as com sala de referência são as de qualquer situação, menos sem sala", () => {
    render(<ClassesPanel turmas={turmasDeExemplo()} situacaoInicial="com_sala" />)
    expect(screen.getByText("11 turmas")).toBeTruthy()
    expect(screen.getByRole("combobox", { name: "Filtrar por situação" }).textContent).toBe("Com sala de referência")
    expect(linhas().every((tr) => !celulas(tr).includes("sem sala"))).toBe(true)
    escolher("Filtrar por situação", "Todas as situações")
    expect(screen.getByText("13 turmas")).toBeTruthy()
  })

  it("ordena por alunos, inverte e volta à ordem recebida", () => {
    renderPainel()
    const cabecalho = screen.getByRole("button", {
      name: /Quantidade de alunos considerada/,
    })

    fireEvent.click(cabecalho)
    expect(celulas(linhas()[0])[3]).toBe("20")

    fireEvent.click(cabecalho)
    expect(celulas(linhas()[0])[3]).toBe("45")

    fireEvent.click(cabecalho)
    expect(celulas(linhas()[0])[0]).toBe("911Cingresso")
  })

  it("esconde uma coluna desmarcada no seletor", () => {
    renderPainel()
    expect(cabecalhos()).toContain("Cadeiras")

    fireEvent.click(screen.getByRole("button", { name: "Colunas" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Cadeiras" }))
    fireEvent.click(document.body)

    expect(cabecalhos()).not.toContain("Cadeiras")
    expect(cabecalhos()).toContain("Turma")
    expect(celulas(linhas()[0])).toHaveLength(7)
  })

  it("mantém a coluna Turma fora do seletor", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: "Colunas" }))
    expect(screen.queryByRole("checkbox", { name: "Turma" })).toBeNull()
    expect(screen.getByRole("checkbox", { name: "Curso" })).toBeTruthy()
  })

  it("vai à segunda página e volta", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }))
    expect(screen.getByText("11–13 de 13")).toBeTruthy()
    expect(linhas()).toHaveLength(3)

    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }))
    expect(screen.getByText("1–10 de 13")).toBeTruthy()
  })

  it("volta à última página quando o filtro encolhe a lista", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: "Última página" }))
    expect(screen.getByText("Página 2 de 2")).toBeTruthy()
    buscar("211c")
    expect(screen.getByText("Página 1 de 1")).toBeTruthy()
  })

  it("liga cada turma pela URL do id do banco, e a ação leva à alocação", () => {
    renderPainel([
      turmaDaLista({ id: 12, nome: "211C Manhã", situacao: "alocada" }),
      turmaDaLista({ id: 13, nome: "212C Manhã" }),
    ])
    expect(screen.getByRole("link", { name: /211C/ }).getAttribute("href")).toBe("/alocacao/turmas/12-211c-manha")
    expect(screen.getByRole("link", { name: "Trocar sala" }).getAttribute("href")).toBe(
      "/alocacao/turmas/12-211c-manha/alocar",
    )
    expect(screen.getByRole("link", { name: "Alocar" }).getAttribute("href")).toBe(
      "/alocacao/turmas/13-212c-manha/alocar",
    )
  })

  it("oferece limpar os filtros quando nada combina", () => {
    renderPainel()
    buscar("zzzz")
    expect(screen.getByText("Nenhuma turma com estes filtros.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }))
    expect(linhas()).toHaveLength(10)
  })

  it("sem permissão, mostra a mensagem do serviço no lugar da tabela", () => {
    renderPainel([], "Você não tem permissão para ver as turmas.")
    expect(screen.getByText("Você não tem permissão para ver as turmas.")).toBeTruthy()
    expect(document.querySelector('[data-slot="table"]')).toBeNull()
  })
})
