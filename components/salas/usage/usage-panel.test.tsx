import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { turmas } from "../classes/classes-data"
import { registrarUsoFixo, resetarUsos } from "../uses/uses-store"
import { UsagePanel } from "./usage-panel"

afterEach(() => {
  cleanup()
  resetarUsos()
})

const codigosDaTabela = () =>
  [...document.querySelectorAll("tbody tr td:first-child b")].map((b) => b.textContent)

const cartaoDe = (rotulo: string) =>
  screen.getByText(rotulo).closest("div")?.textContent ?? ""

describe("UsagePanel", () => {
  it("shows the four numbers of the semester", () => {
    render(<UsagePanel />)
    expect(cartaoDe("taxa de uso média")).toContain("27%")
    expect(cartaoDe("aproveitamento da capacidade")).toContain("87%")
    expect(cartaoDe("turmas acima da capacidade")).toContain("1")
    expect(cartaoDe("turmas com sobra de cadeiras")).toContain("1")
  })

  it("recounts while the screen is open, when another screen writes", () => {
    render(<UsagePanel />)
    const antes = cartaoDe("taxa de uso média")
    act(() =>
      registrarUsoFixo(
        { sala: "BPRI-1-11", turno: "Manhã", atividade: "Monitoria de cálculo" },
        turmas,
      ),
    )
    expect(cartaoDe("taxa de uso média")).not.toBe(antes)
  })

  it("separates the labs from the conventional rooms", () => {
    render(<UsagePanel />)
    fireEvent.click(screen.getByRole("button", { name: "Laboratórios" }))
    expect(
      (screen.getByRole("button", { name: "Laboratórios" }) as HTMLButtonElement).getAttribute(
        "aria-pressed",
      ),
    ).toBe("true")
    const codigos = codigosDaTabela()
    expect(codigos.length).toBe(3)
    expect(codigos.every((c) => c?.endsWith("-02") || c?.endsWith("-03") || c?.endsWith("-04"))).toBe(
      true,
    )
  })

  it("sorts the rooms by the column that was clicked", () => {
    render(<UsagePanel />)
    const gatilho = screen.getByRole("button", { name: "Cadeiras" })
    fireEvent.click(gatilho)
    expect(gatilho.closest("th")?.getAttribute("aria-sort")).toBe("descending")
    expect(codigosDaTabela()[0]).toBe("BPRI-T-05")
    fireEvent.click(screen.getByRole("button", { name: "Cadeiras" }))
    expect(gatilho.closest("th")?.getAttribute("aria-sort")).toBe("ascending")
  })

  it("lists the class that leaves half the room empty with a way to fix it", () => {
    render(<UsagePanel />)
    expect(screen.getByText("Turmas com sobra de cadeiras")).toBeTruthy()
    const link = screen.getByRole("link", { name: "Ver salas menores" })
    expect(link.getAttribute("href")).toBe("/alocacao/turmas/8p-letras-noite/alocar")
  })

  it("keeps the export action focusable and marked aria-disabled", () => {
    render(<UsagePanel />)
    const botao = screen.getByRole("button", { name: "Exportar planilha" }) as HTMLButtonElement
    expect(botao.disabled).toBe(false)
    expect(botao.getAttribute("aria-disabled")).toBe("true")
  })
})
