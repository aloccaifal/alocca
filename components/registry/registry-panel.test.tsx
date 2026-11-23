import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import type { cadastros } from "@aloca/contracts"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import type { AcoesDeSalas } from "./acoes-de-salas"
import { RegistryPanel } from "./registry-panel"
import { catalogoAtual, resetarCadastro, salasAtuais } from "./registry-store"

afterEach(() => {
  cleanup()
  resetarCadastro()
})

const bloco: cadastros.BlocoDaLista = { id: 1, sigla: "BXYZ", nome: "Bloco XYZ", salas: 2 }
const sala = (id: number, codigo: string): cadastros.SalaDaLista => ({
  id,
  codigo,
  bloco: { id: 1, sigla: "BXYZ", nome: "Bloco XYZ" },
  andar: 1,
  tipo: "convencional",
  nomeNoHorario: null,
  situacao: "ativa",
  indisponibilidade: null,
  capacidade: 30,
  defeitos: [],
  ultimaVistoria: null,
})

const acoesFalsas = (): AcoesDeSalas =>
  ({
    incluirSala: vi.fn(),
    alterarSala: vi.fn(),
    desativarSala: vi.fn(),
    reativarSala: vi.fn(),
    incluirBloco: vi.fn(),
    renomearBloco: vi.fn(),
    excluirBloco: vi.fn(async () => ({ ok: false as const, motivo: "Desative as salas do bloco antes." })),
  }) as unknown as AcoesDeSalas

const renderPainel = (props: Partial<Parameters<typeof RegistryPanel>[0]> = {}) =>
  render(
    <TooltipProvider>
      <RegistryPanel
        salas={[sala(1, "BXYZ-1-01"), sala(2, "BXYZ-1-02")]}
        blocos={[bloco]}
        acoes={acoesFalsas()}
        {...props}
      />
    </TooltipProvider>,
  )

/*
 * Radix ativa a aba no mouseDown; um click sozinho não troca.
 */
const aba = (nome: string) => {
  const gatilho = screen.getByRole("tab", { name: nome })
  fireEvent.mouseDown(gatilho, { button: 0 })
  fireEvent.click(gatilho)
  return gatilho
}

/*
 * As ações da linha ficam atrás do "⋯"; o menu abre no pointerDown, como a aba.
 */
const abrirAcoes = (gatilho: HTMLElement) => {
  fireEvent.pointerDown(gatilho, { button: 0, ctrlKey: false })
  fireEvent.click(gatilho)
  return gatilho
}
const codigosNaTabela = () =>
  [...document.querySelectorAll("tbody tr")].map((tr) => tr.querySelector("td")?.textContent ?? "")

describe("RegistryPanel", () => {
  it("opens on the rooms tab with the rooms read from the database", () => {
    renderPainel()
    expect(aba("Salas").getAttribute("aria-selected")).toBe("true")
    expect(codigosNaTabela()).toEqual(["BXYZ-1-01", "BXYZ-1-02"])
    expect(document.body.textContent).toContain("2 salas")
  })

  it("starts on the tab the address asked for", () => {
    renderPainel({ abaInicial: "cursos" })
    aba("Cursos")
    expect(document.body.textContent).toContain("Desenvolvimento de Sistemas")
  })

  it("shows why the rooms did not load instead of an empty table", () => {
    renderPainel({ salas: [], blocos: [], erroDeLeitura: "Você não tem permissão." })
    expect(document.body.textContent).toContain("Você não tem permissão.")
    expect(document.body.textContent).not.toContain("Nenhuma sala cadastrada")
  })

  it("keeps a block that still has rooms and names the reason the service gave", async () => {
    const acoes = acoesFalsas()
    renderPainel({ acoes })
    aba("Blocos")
    abrirAcoes(screen.getAllByRole("button", { name: /^Ações do bloco/ })[0])
    fireEvent.click(screen.getByRole("menuitem", { name: "Excluir bloco" }))
    // Apaga do banco: o primeiro passo só pergunta.
    expect(acoes.excluirBloco).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("Isso apaga o bloco BXYZ")
    fireEvent.click(screen.getByRole("button", { name: "Confirmar exclusão" }))

    await waitFor(() => expect(document.body.textContent).toContain("O bloco não pode ser excluído"))
    expect(document.body.textContent).toContain("Desative as salas")
    expect(acoes.excluirBloco).toHaveBeenCalledWith(1)
  })

  it("does not offer the spreadsheet import for rooms until it writes to the database", () => {
    renderPainel()
    const botao = screen.getByRole("button", { name: /Importar blocos e salas/ }) as HTMLButtonElement
    expect(botao.disabled).toBe(true)
  })

  it("counts the active rooms a block holds", () => {
    renderPainel()
    aba("Blocos")
    const linha = screen.getByRole("row", { name: /BXYZ/ })
    expect(linha.textContent).toContain("2")
    expect(linha.textContent).toContain("60")
  })

  it("renames a catalog item without losing what the rooms already recorded", () => {
    renderPainel()
    aba("Catálogo de vistoria")
    const item = catalogoAtual()[0].nome
    const salaComItem = salasAtuais().find((s) => s.itens[item] !== undefined)!

    const linha = screen.getByRole("row", { name: new RegExp(item) })
    abrirAcoes(
      within(linha).getByRole("button", { name: `Ações do item ${item}` }),
    )
    fireEvent.click(screen.getByRole("menuitem", { name: "Renomear" }))
    fireEvent.change(screen.getByLabelText("Nome do item"), { target: { value: `${item} novo` } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))

    const depois = salasAtuais().find((s) => s.codigo === salaComItem.codigo)!
    expect(depois.itens[`${item} novo`]).toBeDefined()
    expect(depois.itens[item]).toBeUndefined()
  })

  it("keeps the working semester's time slots and shows the one in preparation", () => {
    renderPainel()
    aba("Turnos e faixas de horário")
    expect(screen.getAllByText("2026.1 (semestre de trabalho)").length).toBe(3)
    expect(screen.getAllByText("2026.2 (em preparação)").length).toBe(3)
  })
})
