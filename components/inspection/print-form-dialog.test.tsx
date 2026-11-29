import type { cadastros } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { StrictMode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

const baixar = vi.hoisted(() => ({ baixarDocumento: vi.fn(async (): Promise<string | null> => null) }))
vi.mock("../shared/download", () => baixar)

import { PrintFormButton } from "./print-form-dialog"

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  baixar.baixarDocumento.mockResolvedValue(null)
})

const blocos = [{ id: 4, sigla: "BQUI", nome: "Bloco de Química" }]
const salas = [
  { id: 1, codigo: "BQUI-1-08", andar: 1, bloco: blocos[0], situacao: "ativa", capacidade: 40, defeitos: [] },
  { id: 2, codigo: "BQUI-2-04", andar: 2, bloco: blocos[0], situacao: "ativa", capacidade: 36, defeitos: ["Projetor"] },
] as unknown as cadastros.SalaDaLista[]

function abrir() {
  render(<PrintFormButton semestre="2026.1" salas={salas} blocos={blocos} itens={["Projetor", "Quadro"]} />)
  fireEvent.click(screen.getByRole("button", { name: "Formulário para impressão" }))
}

describe("PrintFormButton", () => {
  it("no Strict Mode (montar, desmontar e montar de novo), o PDF ainda baixa", async () => {
    let deveBaixar: (() => boolean) | undefined
    baixar.baixarDocumento.mockImplementation(async (...args: unknown[]) => {
      deveBaixar = args[2] as () => boolean
      return null
    })
    render(
      <StrictMode>
        <PrintFormButton semestre="2026.1" salas={salas} blocos={blocos} itens={["Projetor"]} />
      </StrictMode>,
    )
    fireEvent.click(screen.getByRole("button", { name: "Formulário para impressão" }))
    fireEvent.click(screen.getByRole("button", { name: "Baixar PDF" }))
    await waitFor(() => expect(deveBaixar).toBeDefined())
    expect(deveBaixar!()).toBe(true)
    await waitFor(() => expect(screen.getByRole("button", { name: "Baixar PDF" })).toBeTruthy())
  })

  it("mostra a prévia do bloco e baixa o PDF do servidor", async () => {
    abrir()
    expect(screen.getByText("BQUI-1-08")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Baixar PDF" }))
    await waitFor(() => expect(baixar.baixarDocumento).toHaveBeenCalledWith("/api/documentos/vistoria?bloco=4", "formulario_vistoria_bqui_2026.1.pdf", expect.any(Function)))
  })

  it("a recusa do servidor aparece no diálogo", async () => {
    baixar.baixarDocumento.mockResolvedValue("O gerador de PDF não respondeu.")
    abrir()
    fireEvent.click(screen.getByRole("button", { name: "Baixar PDF" }))
    expect(await screen.findByText("O gerador de PDF não respondeu.")).toBeTruthy()
  })
})
