import { act, cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DetalheTurma } from "./detalhe"
import { definirSala, resetarTurmas } from "./loja"
import { turmas } from "./turmas-data"

afterEach(cleanup)

const porId = (id: string) => {
  const turma = turmas.find((t) => t.id === id)
  if (!turma) throw new Error(`turma ${id} não existe no fixture`)
  return turma
}

const renderDetalhe = (id = "912c-manha") =>
  render(<DetalheTurma turma={porId(id)} />)

const celulasGrade = () =>
  [...document.querySelectorAll("[data-aula]")].map((el) =>
    el.textContent?.trim(),
  )

/** Botão desativado que ainda recebe foco: é assim que o motivo fica acessível. */
const acaoDesativada = (nome: string) => {
  const botao = screen.getByRole("button", { name: nome })
  expect(botao.getAttribute("aria-disabled")).toBe("true")
  expect(botao.hasAttribute("disabled")).toBe(false)
  return botao
}

describe("DetalheTurma", () => {
  it("titles the class the way the prototype writes it", () => {
    renderDetalhe()
    expect(
      screen.getByRole("heading", { level: 1, name: /912C · Desenvolvimento de Sistemas/ }),
    ).toBeTruthy()
    expect(screen.getByText(/Manhã · Técnico · ano letivo 2026.1\/2026.2/)).toBeTruthy()
  })

  it("shows the reference room, its chairs and the situation", () => {
    renderDetalhe()
    // A sala aparece no card de dados, na grade e nas disciplinas.
    expect(screen.getAllByText("BPRI-1-24").length).toBeGreaterThan(1)
    expect(screen.getByText("40 cadeiras")).toBeTruthy()
    expect(screen.getByText("Alocada")).toBeTruthy()
  })

  it("shows the class without a room as sem sala, not blank", () => {
    renderDetalhe("911c-manha")
    expect(screen.getByText("Sem sala")).toBeTruthy()
    expect(screen.getAllByText("sem sala").length).toBeGreaterThan(0)
  })

  it("draws the 30 slots of the week with one free slot", () => {
    renderDetalhe()
    const celulas = celulasGrade()
    expect(celulas).toHaveLength(30)
    expect(celulas.filter((c) => c?.includes("Aula vaga"))).toHaveLength(1)
  })

  it("puts the first class of the week in the reference room", () => {
    renderDetalhe()
    expect(celulasGrade()[0]).toBe("BiologiaBPRI-1-24")
  })

  it("reports how many classes the week has", () => {
    renderDetalhe()
    const campo = screen.getByText("Aulas na semana").parentElement
    expect(campo?.textContent).toBe("Aulas na semana29")
  })

  it("lists the class pendências as aulas sem sala", () => {
    renderDetalhe()
    expect(screen.getByText("Física")).toBeTruthy()
    expect(screen.getByText("quarta-feira, 2ª aula da manhã")).toBeTruthy()
  })

  it("says so when the class has no class without a room", () => {
    renderDetalhe("721c-tarde")
    expect(screen.getByText("Nenhuma aula sem sala nesta turma.")).toBeTruthy()
  })

  it("offers Ajustar sala only where the class uses the reference room", () => {
    renderDetalhe()
    // Oito disciplinas, seis delas na sala da turma.
    expect(screen.getAllByRole("button", { name: "Ajustar sala" })).toHaveLength(6)

    const card = screen
      .getByRole("heading", { name: "Disciplinas e salas" })
      .closest("[data-slot=card]") as HTMLElement
    const linha = within(card)
      .getByText("Programação Web")
      .closest("tr") as HTMLElement
    expect(within(linha).queryByRole("button", { name: "Ajustar sala" })).toBeNull()
    expect(within(linha).getByText("Horário oficial")).toBeTruthy()
  })

  it("links Voltar back to the list", () => {
    renderDetalhe()
    expect(screen.getByRole("link", { name: /Voltar/ }).getAttribute("href")).toBe(
      "/alocacao/turmas",
    )
  })

  /*
    O tooltip em si não se abre no jsdom: o Radix abre no timer do
    delayDuration e o ambiente não dispara o ciclo inteiro — no navegador ele
    abre no foco, que é o que importa. O que dá para provar aqui é que o botão
    continua no fluxo de tabulação, porque é isso que torna o motivo legível.
  */
  it("sends the room action to the allocation screen", () => {
    renderDetalhe()
    // Trocar sala deixou de ser botão mudo: tem destino, e o destino é a tela
    // que escolhe a sala.
    const trocar = screen.getByRole("link", { name: "Trocar sala" })
    expect(trocar.getAttribute("href")).toBe("/alocacao/turmas/912c-manha/alocar")
  })

  it("calls the action alocar when the class has no room", () => {
    renderDetalhe("911c-manha")
    const alocar = screen.getByRole("link", { name: "Alocar sala" })
    expect(alocar.getAttribute("href")).toBe("/alocacao/turmas/911c-manha/alocar")
  })

  it("tells what the last action did", () => {
    renderDetalhe()
    // A troca acontece fora do componente — é a loja que avisa, e a tela relê.
    act(() => definirSala("912c-manha", "BINF-T-02", "20/04/2026"))
    expect(
      screen.getByRole("status").textContent,
    ).toContain("912C na BINF-T-02 a partir de 20/04/2026")
    // E a sala nova é a que aparece no card de dados.
    expect(screen.getAllByText("BINF-T-02").length).toBeGreaterThan(0)
    resetarTurmas()
  })

  it("keeps every action of the cards reachable", () => {
    renderDetalhe()
    acaoDesativada("Histórico")
    acaoDesativada("Alterar dados")
    acaoDesativada("Editar")
    acaoDesativada("Encaixar")
    acaoDesativada("Incluir aula")
  })

  it("says the estimate is missing instead of showing zero", () => {
    renderDetalhe("1p-gestao-turismo-noite")
    expect(screen.getByText("sem estimativa")).toBeTruthy()
    expect(screen.getByText("ainda não definida")).toBeTruthy()
  })

  it("names where the class comes from without inventing a class", () => {
    renderDetalhe("912c-manha")
    expect(screen.getByText(/30 aprovados \+ 5 retidos/)).toBeTruthy()
  })

  it("tells an intake class from one that continues", () => {
    renderDetalhe("911c-manha")
    expect(screen.getByText("turma nova neste semestre")).toBeTruthy()
    cleanup()
    renderDetalhe("913c-manha")
    expect(screen.getByText("continua de semestre anterior")).toBeTruthy()
  })
})
