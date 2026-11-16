import { afterEach, beforeEach, beforeAll, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"

import { resetarTurmas } from "../classes/store"
import {
  destinacoesAtuais,
  registrarUsoFixo,
  resetarUsos,
  usosFixosAtuais,
} from "./uses-store"
import { FixedUsesPanel } from "./uses-panel"

afterEach(cleanup)
beforeEach(() => {
  resetarTurmas()
  resetarUsos()
})

/* Radix Select: pointer capture e scrollIntoView não existem no jsdom. */
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

const celulas = () =>
  [...document.querySelectorAll('[data-slot="table-cell"]')].map((td) =>
    td.textContent?.trim(),
  )

/** Abre um Select pelo rótulo e escolhe a opção — a opção é sempre role=option. */
const escolher = (gatilho: string, opcao: string) => {
  fireEvent.click(screen.getByLabelText(gatilho))
  fireEvent.click(screen.getByRole("option", { name: opcao }))
}

describe("FixedUsesPanel", () => {
  it("shows both lists with what each one holds", () => {
    render(<FixedUsesPanel />)
    expect(screen.getByText("Usos fixos não letivos")).toBeTruthy()
    expect(screen.getByText("Destinações")).toBeTruthy()
    expect(screen.getAllByText("7 de 7")).toHaveLength(2)
    expect(celulas()).toContain("Sala de projetos e monitoria")
    expect(celulas()).toContain("Sistemas para Internet")
  })

  it("narrows both lists with the search box", () => {
    render(<FixedUsesPanel />)
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Buscar sala, atividade ou curso" }),
      { target: { value: "coral" } },
    )
    expect(celulas()).toContain("Ensaios do coral do campus")
    expect(celulas()).not.toContain("Pré-vestibular comunitário")
  })

  it("filters by shift", () => {
    render(<FixedUsesPanel />)
    escolher("Filtrar por turno", "Noite")
    expect(celulas()).toContain("Ensaios do coral do campus")
    expect(celulas()).not.toContain("Sala de projetos e monitoria")
  })

  it("removes a fixed use from its row", () => {
    render(<FixedUsesPanel />)
    fireEvent.click(screen.getByLabelText("Remover uso fixo da BPRI-1-21 (Manhã)"))
    expect(usosFixosAtuais().some((u) => u.sala === "BPRI-1-21")).toBe(true) // só a da tarde saiu
    expect(
      usosFixosAtuais().filter((u) => u.sala === "BPRI-1-21" && u.turno === "Manhã"),
    ).toHaveLength(0)
    expect(screen.getByRole("status").textContent).toContain("Uso fixo da BPRI-1-21")
  })

  it("registers a fixed use typed in the dialog", () => {
    render(<FixedUsesPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Novo uso fixo" }))
    const dialogo = document.querySelector('[role="dialog"]') as HTMLElement
    fireEvent.change(within(dialogo).getByLabelText("Atividade"), {
      target: { value: "Monitoria de cálculo" },
    })
    fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }))
    expect(
      usosFixosAtuais().some((u) => u.atividade === "Monitoria de cálculo"),
    ).toBe(true)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it("refuses the room a turma already answers to in that shift", () => {
    render(<FixedUsesPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Novo uso fixo" }))
    const dialogo = document.querySelector('[role="dialog"]') as HTMLElement
    fireEvent.change(within(dialogo).getByLabelText("Atividade"), {
      target: { value: "Curso de extensão" },
    })
    escolher("Sala", "BPRI-1-24 · Bloco Principal")
    fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }))

    expect(dialogo.textContent).toContain(
      "BPRI-1-24 é sala de referência da 912C nesse turno",
    )
    expect(usosFixosAtuais()).toHaveLength(7)
  })

  it("registers a designation for a course", () => {
    render(<FixedUsesPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Nova destinação" }))
    const dialogo = document.querySelector('[role="dialog"]') as HTMLElement
    escolher("Curso", "Edificações")
    fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }))
    expect(destinacoesAtuais().some((d) => d.curso === "Edificações")).toBe(true)
  })

  it("sorts a column up, then down, then back to the file order", () => {
    render(<FixedUsesPanel />)
    const gatilho = screen.getByRole("button", { name: "Atividade" })
    const celula = () => gatilho.closest("th")?.getAttribute("aria-sort")
    fireEvent.click(gatilho)
    expect(celula()).toBe("ascending")
    fireEvent.click(gatilho)
    expect(celula()).toBe("descending")
    fireEvent.click(gatilho)
    expect(celula()).toBeNull()
  })

  it("keeps a use registered in the session visible in the table", () => {
    registrarUsoFixo(
      { sala: "BPRI-2-20", turno: "Manhã", atividade: "Semana da engenharia" },
      [],
    )
    render(<FixedUsesPanel />)
    expect(celulas()).toContain("Semana da engenharia")
  })

  it("imports the example sheet and writes it into the tables", () => {
    render(<FixedUsesPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Importar planilha" }))
    expect(
      screen.getByText("Importar usos fixos e destinações por planilha"),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Usar a planilha de exemplo" }))
    fireEvent.click(screen.getByRole("button", { name: "Validar planilha" }))
    fireEvent.click(screen.getByRole("button", { name: /Gravar \d+ linhas? válidas?/ }))

    expect(
      destinacoesAtuais().find((d) => d.sala === "BINF-1-05" && d.turno === "Noite")?.curso,
    ).toBe("Desenvolvimento de Sistemas")
    expect(
      usosFixosAtuais().find((u) => u.sala === "BPRI-1-21" && u.turno === "Manhã")?.atividade,
    ).toBe("Sala de projetos e monitoria")
  })
})
