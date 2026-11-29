import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const baixar = vi.hoisted(() => ({ baixarDocumento: vi.fn(async (): Promise<string | null> => null) }))
vi.mock("../shared/download", () => baixar)

import { ExportarGradeSemanal } from "./export-grid-dialog"

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  baixar.baixarDocumento.mockResolvedValue(null)
})

const bloco = { id: 1, sigla: "BPRI", nome: "Bloco Principal" }
const salas = [
  { id: 11, codigo: "BPRI-1-01", bloco },
  { id: 12, codigo: "BPRI-1-02", bloco },
  { id: 21, codigo: "BINF-1-01", bloco: { id: 2, sigla: "BINF", nome: "Bloco de Informática" } },
]

function desenhar() {
  render(<ExportarGradeSemanal salaId={11} salas={salas} semestre="2026.1" />)
  fireEvent.click(screen.getByRole("button", { name: "Exportar grade semanal" }))
}

describe("ExportarGradeSemanal", () => {
  it("sair da tela com o PDF vindo cancela o download", async () => {
    let deveBaixar: (() => boolean) | undefined
    baixar.baixarDocumento.mockImplementation((...args: unknown[]) => {
      deveBaixar = args[2] as () => boolean
      return new Promise(() => {})
    })
    const { unmount } = render(<ExportarGradeSemanal salaId={11} salas={salas} semestre="2026.1" />)
    fireEvent.click(screen.getByRole("button", { name: "Exportar grade semanal" }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    await waitFor(() => expect(deveBaixar).toBeDefined())
    expect(deveBaixar!()).toBe(true)
    unmount()
    expect(deveBaixar!()).toBe(false)
  })

  it("oferece só a sala ou todas as do bloco, e o nome do arquivo acompanha", () => {
    desenhar()
    expect(screen.getByRole("radio", { name: "Só a BPRI-1-01" })).toBeTruthy()
    expect(screen.getByText("grade_BPRI-1-01_2026.1.pdf")).toBeTruthy()
    fireEvent.click(screen.getByRole("radio", { name: "Todas as salas do Bloco Principal (2 salas)" }))
    expect(screen.getByText("grade_BPRI_2026.1.pdf")).toBeTruthy()
  })

  it("exporta a sala: o PDF vem do servidor, e o diálogo fecha", async () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(baixar.baixarDocumento).toHaveBeenCalledWith("/api/documentos/placas?sala=11", "grade_BPRI-1-01_2026.1.pdf", expect.any(Function))
  })

  it("exporta o bloco inteiro pelo id do bloco", async () => {
    desenhar()
    fireEvent.click(screen.getByRole("radio", { name: /Todas as salas do Bloco Principal/ }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    await waitFor(() => expect(baixar.baixarDocumento).toHaveBeenCalledWith("/api/documentos/placas?bloco=1", "grade_BPRI_2026.1.pdf", expect.any(Function)))
  })

  it("a recusa do servidor fica no diálogo", async () => {
    baixar.baixarDocumento.mockResolvedValue("O gerador de PDF não respondeu.")
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    expect(await screen.findByText("O gerador de PDF não respondeu.")).toBeTruthy()
    expect(screen.getByRole("dialog")).toBeTruthy()
  })
})
