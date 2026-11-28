import type { mapa } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const baixar = vi.hoisted(() => ({ baixarDocumento: vi.fn(async (): Promise<string | null> => null) }))
vi.mock("../shared/download", () => baixar)

import { ExportarMapaDialog } from "./export-dialog"

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  baixar.baixarDocumento.mockResolvedValue(null)
})

const turnos = [{ id: 1, nome: "Manhã" }]
const mapaCom = (codigos: string[]): mapa.MapaDoSemestre =>
  ({
    semestre: { id: 1, codigo: "2026.1", situacao: "de_trabalho" },
    titulo: "SALAS - TURMAS - 2026.1/2026.2",
    data: "2026-03-02",
    turnos,
    blocos: [
      {
        bloco: { id: 1, sigla: "BPRI", nome: "Bloco Principal" },
        andares: [{ andar: 1, linhas: codigos.map((c, i) => ({ sala: { id: i + 1, codigo: c, tipo: "convencional", capacidade: 40 }, celulas: [{ turno: turnos[0], tipo: "livre", conteudo: "livre", turmas: [], usoFixo: null, destinacao: null, mudou: false }] })) }],
      },
    ],
    turmasSemSala: [],
    situacao: "igual_a_ultima",
    ultimaVersao: null,
    mudancasDesdeADivulgacao: [],
  }) as unknown as mapa.MapaDoSemestre

function desenhar({ filtros = {}, filtrosDaUrl = {} }: { filtros?: { bloco?: string }; filtrosDaUrl?: { blocoId?: number } } = {}) {
  const onFechar = vi.fn()
  render(<ExportarMapaDialog mapa={mapaCom(["BPRI-1-01"])} filtros={filtros} filtrosDaUrl={filtrosDaUrl} versao={3} onFechar={onFechar} />)
  return onFechar
}

const exportar = () => fireEvent.click(screen.getByRole("button", { name: "Exportar" }))

describe("ExportarMapaDialog", () => {
  it("o PDF vem do servidor, do mapa completo, e o diálogo fecha", async () => {
    const onFechar = desenhar()
    exportar()
    await waitFor(() => expect(onFechar).toHaveBeenCalled())
    expect(baixar.baixarDocumento).toHaveBeenCalledWith("/api/documentos/mapa?formato=pdf", "mapa_salas_2026.1.pdf", expect.any(Function))
  })

  it("a planilha sai em XLSX ou CSV, pelo mesmo caminho", async () => {
    desenhar()
    fireEvent.click(screen.getByRole("radio", { name: "Planilha (XLSX)" }))
    exportar()
    await waitFor(() => expect(baixar.baixarDocumento).toHaveBeenCalledWith("/api/documentos/mapa?formato=xlsx", "mapa_salas_2026.1.xlsx", expect.any(Function)))
  })

  it("com filtro, o mapa completo vai sem filtro e só o filtro atual leva os ids", async () => {
    desenhar({ filtros: { bloco: "Bloco Principal" }, filtrosDaUrl: { blocoId: 1 } })
    exportar()
    await waitFor(() => expect(baixar.baixarDocumento).toHaveBeenLastCalledWith("/api/documentos/mapa?formato=pdf", "mapa_salas_2026.1.pdf", expect.any(Function)))
    cleanup()
    desenhar({ filtros: { bloco: "Bloco Principal" }, filtrosDaUrl: { blocoId: 1 } })
    fireEvent.click(screen.getByRole("radio", { name: /Só o filtro atual/ }))
    exportar()
    await waitFor(() =>
      expect(baixar.baixarDocumento).toHaveBeenLastCalledWith("/api/documentos/mapa?formato=pdf&bloco=1", "mapa_salas_2026.1_bloco_principal.pdf", expect.any(Function)),
    )
  })

  it("a recusa do servidor (gerador de PDF fora do ar) aparece, e o diálogo fica aberto", async () => {
    baixar.baixarDocumento.mockResolvedValue("O gerador de PDF não respondeu.")
    const onFechar = desenhar()
    exportar()
    expect(await screen.findByText("O gerador de PDF não respondeu.")).toBeTruthy()
    expect(onFechar).not.toHaveBeenCalled()
  })
})
