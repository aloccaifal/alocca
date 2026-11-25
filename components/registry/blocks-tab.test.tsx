import type { cadastros } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import type { AcoesDeSalas } from "./acoes-de-salas"
import { BlocksTab } from "./blocks-tab"

afterEach(cleanup)

const bloco: cadastros.BlocoDaLista = { id: 7, sigla: "BXYZ", nome: "Bloco XYZ", salas: 2 }

const acoes = (): AcoesDeSalas =>
  ({
    incluirBloco: vi.fn(async () => ({ ok: true as const, dados: bloco })),
    renomearBloco: vi.fn(async () => ({ ok: true as const, dados: bloco })),
    excluirBloco: vi.fn(async () => ({ ok: false as const, motivo: "Desative as salas do bloco antes." })),
  }) as unknown as AcoesDeSalas

describe("BlocksTab", () => {
  it("lista os blocos recebidos e mostra a recusa de exclusão", async () => {
    const a = acoes()
    render(
      <TooltipProvider>
        <BlocksTab blocos={[bloco]} salas={[]} cursos={[]} acoes={a} />
      </TooltipProvider>,
    )
    expect(screen.getByText("Bloco XYZ")).toBeTruthy()
    const gatilho = screen.getByRole("button", { name: "Ações do bloco BXYZ" })
    fireEvent.pointerDown(gatilho, { button: 0, ctrlKey: false })
    fireEvent.click(gatilho)
    fireEvent.click(screen.getByRole("menuitem", { name: "Excluir bloco" }))
    // Apaga do banco: o primeiro passo só pergunta.
    expect(a.excluirBloco).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar exclusão" }))
    expect(await screen.findByText("Desative as salas do bloco antes.")).toBeTruthy()
    expect(a.excluirBloco).toHaveBeenCalledWith(7)
  })

  it("Novo bloco chama incluirBloco com sigla e nome", async () => {
    const a = acoes()
    render(
      <TooltipProvider>
        <BlocksTab blocos={[bloco]} salas={[]} cursos={[]} acoes={a} />
      </TooltipProvider>,
    )
    fireEvent.click(screen.getByRole("button", { name: /Novo bloco/ }))
    fireEvent.change(screen.getByLabelText("Sigla"), { target: { value: "BCUL" } })
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Bloco de Cultura" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar bloco" }))
    await waitFor(() => expect(a.incluirBloco).toHaveBeenCalledWith({ sigla: "BCUL", nome: "Bloco de Cultura" }))
  })
})
