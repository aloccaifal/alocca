import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import { turmas } from "../classes/classes-data"

import { RegistryPanel } from "./registry-panel"
import { blocosAtuais, catalogoAtual, resetarCadastro, salasAtuais } from "./registry-store"

afterEach(() => {
  cleanup()
  resetarCadastro()
})

const renderPainel = (props: Parameters<typeof RegistryPanel>[0] = {}) =>
  render(
    <TooltipProvider>
      <RegistryPanel {...props} />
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
const aviso = () => document.querySelector("[role=status]")?.textContent ?? ""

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

/** Abre a caixa da sala pelo código, passando pela busca (a tabela é paginada). */
const abrirSala = (codigo: string) => {
  fireEvent.change(screen.getByLabelText("Buscar sala pelo código"), { target: { value: codigo } })
  fireEvent.click(screen.getByRole("row", { name: new RegExp(codigo) }))
}

describe("RegistryPanel", () => {
  it("opens on the rooms tab with every registered room", () => {
    renderPainel()
    expect(aba("Salas").getAttribute("aria-selected")).toBe("true")
    expect(codigosNaTabela().length).toBeGreaterThan(0)
    expect(document.body.textContent).toContain(`${salasAtuais().length} salas`)
  })

  it("starts on the tab the address asked for", () => {
    renderPainel({ abaInicial: "cursos" })
    aba("Cursos")
    expect(document.body.textContent).toContain("Desenvolvimento de Sistemas")
  })

  it("refuses a code that is already taken, so no room is written twice", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: /Nova sala/ }))
    fireEvent.change(screen.getByLabelText("Número"), { target: { value: "07" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar sala" }))
    expect(aviso()).toContain("BPRI-T-07")

    fireEvent.click(screen.getByRole("button", { name: /Nova sala/ }))
    fireEvent.change(screen.getByLabelText("Número"), { target: { value: "07" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar sala" }))
    expect(document.body.textContent).toContain("existe a sala BPRI-T-07")
    expect(salasAtuais().filter((s) => s.codigo === "BPRI-T-07").length).toBe(1)
  })

  it("refuses to deactivate the room a class uses as reference and says why", () => {
    const salaComTurma = turmas.find((t) => t.sala)!.sala!
    renderPainel()
    abrirSala(salaComTurma)
    fireEvent.click(screen.getByRole("button", { name: "Desativar" }))

    expect(document.body.textContent).toContain("A ação não foi feita.")
    expect(document.body.textContent).toContain("referência")
    expect(salasAtuais().find((s) => s.codigo === salaComTurma)!.situacao).toBe("Ativa")
  })

  it("puts the room out of the grid for the days of a registered work order", () => {
    renderPainel()
    abrirSala("BPRI-1-11")
    fireEvent.click(screen.getByRole("button", { name: "Registrar indisponibilidade" }))
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Troca do piso" } })
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }))

    const sala = salasAtuais().find((s) => s.codigo === "BPRI-1-11")!
    expect(sala.indisponivel?.motivo).toBe("Troca do piso")
  })

  it("keeps a block that still has rooms and names the rooms", () => {
    renderPainel()
    aba("Blocos")
    abrirAcoes(screen.getAllByRole("button", { name: /^Ações do bloco/ })[0])
    fireEvent.click(screen.getByRole("menuitem", { name: "Excluir bloco" }))

    expect(document.body.textContent).toContain("O bloco não pode ser excluído")
    expect(document.body.textContent).toContain("Desative as salas")
    expect(blocosAtuais().BPRI).toBeTruthy()
  })

  it("shows what a sheet would write before writing any of it", async () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: /Importar blocos e salas/ }))
    fireEvent.click(screen.getByRole("button", { name: "Usar a planilha de exemplo" }))
    fireEvent.click(screen.getByRole("button", { name: "Validar planilha" }))

    // O exemplo traz linhas que o cadastro recusa: tipo inválido, bloco sem nome,
    // e a sala de referência de uma turma que não pode ser desativada.
    expect(document.body.textContent).toContain("Tipo inválido")
    expect(document.body.textContent).toContain("não cadastrado")
    expect(salasAtuais().some((s) => s.codigo === "BCUL-T-01")).toBe(false)

    fireEvent.click(screen.getByRole("button", { name: /Gravar \d+ linhas válidas/ }))

    await waitFor(() => expect(salasAtuais().some((s) => s.codigo === "BCUL-T-01")).toBe(true))
    expect(blocosAtuais().BCUL).toBe("Bloco de Cultura")
  })

  it("counts the active rooms a block holds", () => {
    renderPainel()
    aba("Blocos")
    const linha = screen.getByRole("row", { name: /BPRI/ })
    const ativas = salasAtuais().filter((s) => s.bloco === "BPRI" && s.situacao === "Ativa").length
    expect(linha!.textContent).toContain(String(ativas))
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
