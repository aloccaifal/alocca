import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { resetarTurmas, turmaPorId } from "../classes/store"
import { turmas } from "../classes/classes-data"
import { AllocationPanel } from "./panel"

const push = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
}))

afterEach(() => {
  cleanup()
  resetarTurmas()
  push.mockClear()
})

const porId = (id: string) => {
  const turma = turmas.find((t) => t.id === id)
  if (!turma) throw new Error(`turma ${id} não existe no fixture`)
  return turma
}

const renderPainel = (id = "912c-manha") =>
  render(<AllocationPanel turma={porId(id)} />)

/** O cartão de uma candidata é o <li> cujo título é o código da sala. */
const cartaoDaSala = (codigo: string) => {
  const cartoes = [...document.querySelectorAll("ul li")]
  return (
    cartoes.find((li) => li.querySelector("b")?.textContent === codigo) ?? null
  )
}

const escolher = (gatilho: string, opcao: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: gatilho }))
  fireEvent.click(screen.getByRole("option", { name: opcao }))
}

/*
 * Radix ativa a aba no mouseDown; um click sozinho não troca. O mouseDown aqui é
 * o que o mouse faz de verdade.
 */
const abrirAba = (nome: RegExp) => {
  const aba = screen.getByRole("tab", { name: nome })
  fireEvent.mouseDown(aba, { button: 0 })
  fireEvent.click(aba)
}

const escolherSala = (codigo: string) => {
  const cartao = cartaoDaSala(codigo)
  if (!cartao) throw new Error(`${codigo} não está na lista`)
  fireEvent.click(cartao.querySelector("button") as HTMLElement)
}

const primeiroEscolher = () =>
  fireEvent.click(screen.getAllByRole("button", { name: "Escolher" })[0])

describe("PainelAlocacao", () => {
  it("titles the screen by what the class has", () => {
    renderPainel()
    expect(
      screen.getByRole("heading", { level: 1, name: /Troca de sala da 912C/ }),
    ).toBeTruthy()
    // O subtítulo diz curso, turno, quantidade e a sala atual.
    expect(screen.getByText(/Desenvolvimento de Sistemas · Manhã/)).toBeTruthy()
    expect(screen.getByText(/35 alunos considerados/)).toBeTruthy()
    expect(screen.getByText("BPRI-1-24")).toBeTruthy()
  })

  it("shows the three steps", () => {
    renderPainel()
    expect(screen.getByText("Turma")).toBeTruthy()
    expect(screen.getByText("Escolher sala")).toBeTruthy()
    expect(screen.getByText("Data e usos afetados")).toBeTruthy()
  })

  it("says what competes for a room", () => {
    renderPainel()
    expect(
      screen.getByText(/aulas na sala de referência; .* ficam em laboratório/),
    ).toBeTruthy()
  })

  it("offers the rooms that serve the class and counts them", () => {
    renderPainel()
    // Paridade com o protótipo: 21 candidatas, 18 sem impedimento.
    expect(screen.getByRole("tab", { name: /Sugestões 18/ })).toBeTruthy()
    expect(screen.getByRole("tab", { name: /Todas as salas 21/ })).toBeTruthy()
    expect(screen.getByText(/3 salas ficam fora das sugestões/)).toBeTruthy()
  })

  it("numbers the suggestions by rank", () => {
    renderPainel()
    // A primeira sugestão é a sala do bloco de referência do curso.
    expect(cartaoDaSala("BINF-T-02")?.textContent).toContain("1")
  })

  it("writes why a room stayed out, and still lets it be chosen", () => {
    renderPainel()
    abrirAba(/Todas as salas/)
    expect(
      screen.getByText(/salas fora das sugestões aparecem no fim, com o motivo/),
    ).toBeTruthy()
    // O motivo é escrito na própria sala, não escondido.
    const bpriT05 = cartaoDaSala("BPRI-T-05")
    expect(bpriT05?.textContent).toContain("uso fixo no turno")
    expect(bpriT05?.textContent).toContain("Fora das sugestões")
    expect(cartaoDaSala("BELE-1-02")?.textContent).toContain(
      "destinada a Eletrotécnica",
    )
  })

  it("narrows candidates by block", () => {
    renderPainel()
    escolher("Bloco", "Bloco de Informática")
    expect(cartaoDaSala("BINF-T-02")).toBeTruthy()
    expect(cartaoDaSala("BPRI-1-04")).toBeNull()
    // Bloco de Informática tem três salas convencionais; os laboratórios não
    // competem como sala de referência.
    expect(screen.getByRole("tab", { name: /Todas as salas 3/ })).toBeTruthy()
  })

  it("clears the filters", () => {
    renderPainel()
    escolher("Bloco", "Bloco de Informática")
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }))
    expect(screen.getByRole("tab", { name: /Todas as salas 21/ })).toBeTruthy()
  })

  it("asks for the date before changing the room", () => {
    renderPainel()
    primeiroEscolher()
    expect(
      screen.getByRole("heading", { name: "Trocar a sala da 912C" }),
    ).toBeTruthy()
    expect(screen.getByText("Sala atual")).toBeTruthy()
    expect(screen.getByText("Nova sala")).toBeTruthy()
    expect(screen.getByLabelText("A partir de")).toBeTruthy()
    expect(
      screen.getByText(/Até a véspera, a turma continua na BPRI-1-24/),
    ).toBeTruthy()
  })

  it("keeps the class in the old room until the chosen date", () => {
    renderPainel()
    primeiroEscolher()
    fireEvent.click(screen.getByRole("button", { name: "Confirmar troca" }))

    expect(turmaPorId("912c-manha")?.sala).toBe("BINF-T-02")
    expect(turmaPorId("912c-manha")?.salaAnterior).toBe("BPRI-1-24")
    // Volta para a tela de onde a pessoa saiu, que é onde o recado é lido.
    expect(push).toHaveBeenCalledWith("/alocacao/turmas/912c-manha")
  })

  it("marks the room the class came from", () => {
    renderPainel()
    primeiroEscolher()
    fireEvent.click(screen.getByRole("button", { name: "Confirmar troca" }))
    cleanup()
    // De volta à alocação, a sala antiga aparece marcada como a do semestre anterior.
    renderPainel()
    expect(cartaoDaSala("BPRI-1-24")?.textContent).toContain(
      "sala do semestre anterior",
    )
  })

  it("gives a room to a class that has none", () => {
    renderPainel("911c-manha")
    expect(
      screen.getByRole("heading", { level: 1, name: /Alocação da 911C/ }),
    ).toBeTruthy()
    primeiroEscolher()
    expect(
      screen.getByRole("heading", { name: /Alocar a 911C na/ }),
    ).toBeTruthy()
    expect(screen.getByText("Vale para")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Salvar alocação" }))
    expect(turmaPorId("911c-manha")?.sala).toBeTruthy()
    expect(turmaPorId("911c-manha")?.salaAnterior).toBeUndefined()
  })

  it("refuses to save above capacity without saying so", () => {
    // 3º P de Engenharia Civil tem 45 alunos; BPRI-1-07 tem 30 cadeiras.
    renderPainel("3p-eng-civil-noite")
    escolherSala("BPRI-1-07")
    const dialogo = screen.getByRole("dialog")
    const salvar = within(dialogo).getByRole("button", { name: "Confirmar troca" })
    expect(salvar.hasAttribute("disabled")).toBe(true)
    expect(within(dialogo).getByText("Acima da capacidade")).toBeTruthy()
    fireEvent.click(within(dialogo).getByRole("checkbox", { name: /Confirmo a troca/ }))
    expect(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Confirmar troca",
      }).hasAttribute("disabled"),
    ).toBe(false)
  })

  it("says when no room matches the filters", () => {
    renderPainel()
    fireEvent.change(screen.getByLabelText("Cadeiras mínimas"), {
      target: { value: "500" },
    })
    expect(screen.getByText("Nenhuma sala com esses filtros")).toBeTruthy()
    expect(screen.getByText(/Tire algum filtro\./)).toBeTruthy()
  })

  it("shows what the room registry knows about defects", () => {
    renderPainel()
    abrirAba(/Todas as salas/)
    // BPRI-1-07 tem ar-condicionado com defeito no cadastro.
    expect(cartaoDaSala("BPRI-1-07")?.textContent).toContain("Ar-condicionado")
  })
})
