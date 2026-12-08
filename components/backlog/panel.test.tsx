import type { alocacao } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"


import { BacklogPanel } from "./panel"
import { pendenciasDeExemplo, turmasDeExemplo } from "./pendencias-de-exemplo"
import { pendenciaDaTela } from "./server-adapter"

afterEach(() => {
  cleanup()
})

const renderPainel = (pendencias = pendenciasDeExemplo) =>
  render(<BacklogPanel pendencias={pendencias} turmas={turmasDeExemplo} />)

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
  it("opens on the first ten of the eleven that came from the server", () => {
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

  it("RF059: opens already filtered by the type that came from the Início number", () => {
    render(<BacklogPanel pendencias={pendenciasDeExemplo} turmas={turmasDeExemplo} tipoInicial="turma-sem-sala" />)
    expect(linhas().length).toBe(3)
    expect(screen.getByText("3 pendências")).toBeTruthy()
    expect(chip("Turma sem sala (3)").getAttribute("aria-checked")).toBe("true")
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
      "911C2 aulas esperam a sala de referência",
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
    resolvers.forEach((href) => expect(href).toMatch(/^\/alocacao\/turmas\/\d+-[a-z0-9-]+$/))

    const turma = screen.getAllByRole("link", { name: "911C" })[0]!
    expect(hrefDe(turma)).toBe("/alocacao/turmas/1-911c-manha")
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

  it("a lista nova do servidor (depois de alocar a sala) troca as contagens", () => {
    const { rerender } = renderPainel()
    expect(chip("Turma sem sala (3)")).toBeTruthy()
    rerender(
      <BacklogPanel
        pendencias={pendenciasDeExemplo.filter((p) => p.id !== "turma_sem_sala-1-0")}
        turmas={turmasDeExemplo}
      />,
    )
    expect(chip("Turma sem sala (2)")).toBeTruthy()
    expect(chip("Todas (10)")).toBeTruthy()
  })

  it("mostra o motivo quando o servidor não deu as pendências", () => {
    render(<BacklogPanel pendencias={[]} turmas={[]} erroDeLeitura="Sem permissão para alocação." />)
    expect(screen.getByText("Não deu para ler as pendências.")).toBeTruthy()
    expect(screen.getByText("Sem permissão para alocação.")).toBeTruthy()
    expect(screen.queryByRole("table")).toBeNull()
  })
})

describe("acima da capacidade (RF037, RF051)", () => {
  it("RF051: a turma, a disciplina ajustada e o encaixe confirmados acima da capacidade aparecem nas pendências", () => {
    const base = { turma: { id: 7, nome: "932C" }, curso: { sigla: "DS", nome: "Desenvolvimento de Sistemas" }, eventualidade: null }
    const doServico: alocacao.Pendencia[] = [
      { ...base, tipo: "acima_da_capacidade", turno: "Manhã", aulaId: null, detalhe: "45 alunos para 40 cadeiras na BPRI-1-04" },
      { ...base, tipo: "acima_da_capacidade", turno: "Manhã", aulaId: 31, detalhe: "Matemática: 45 alunos para 40 cadeiras na BPRI-1-07 (ajuste por disciplina)" },
      { ...base, tipo: "acima_da_capacidade", turno: "Tarde", aulaId: 32, detalhe: "Física, qui 1ª aula da tarde: 45 alunos para 40 cadeiras na BPRI-1-11 (encaixe)" },
    ]
    renderPainel(doServico.map(pendenciaDaTela))
    fireEvent.click(chip("Acima da capacidade (3)"))
    // A célula da turma traz o código e, embaixo, o detalhe da pendência.
    expect(linhas().map((l) => celulas(l).find((c) => c?.includes("cadeiras"))?.replace(/^932C/, ""))).toEqual([
      "45 alunos para 40 cadeiras na BPRI-1-04",
      "Matemática: 45 alunos para 40 cadeiras na BPRI-1-07 (ajuste por disciplina)",
      "Física, qui 1ª aula da tarde: 45 alunos para 40 cadeiras na BPRI-1-11 (encaixe)",
    ])
  })
})
