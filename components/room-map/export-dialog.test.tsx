import type { mapa } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const saida = vi.hoisted(() => ({ baixarCsv: vi.fn(), imprimirDocumento: vi.fn(() => true) }))
vi.mock("./export-logic", async (original) => ({ ...(await original<typeof import("./export-logic")>()), ...saida }))

import type { Resultado } from "@/lib/server/resultado"

import { ExportarMapaDialog } from "./export-dialog"

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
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

const ok = <T,>(dados: T) => ({ ok: true as const, dados })

function desenhar({
  filtros = {},
  obterMapa = vi.fn<() => Promise<Resultado<mapa.MapaDoSemestre>>>(async () => ok(mapaCom(["BPRI-1-01", "BPRI-1-02", "BPRI-1-03"]))),
} = {}) {
  render(<ExportarMapaDialog mapa={mapaCom(["BPRI-1-01"])} filtros={filtros} versao={3} obterMapa={obterMapa} onFechar={() => {}} />)
  return obterMapa
}

describe("ExportarMapaDialog", () => {
  it("sem filtro, exporta o mapa que a tela já tem, sem buscar de novo", async () => {
    const obterMapa = desenhar()
    fireEvent.click(screen.getByRole("radio", { name: "Planilha" }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }))
    await waitFor(() => expect(saida.baixarCsv).toHaveBeenCalled())
    expect(obterMapa).not.toHaveBeenCalled()
    expect(saida.baixarCsv.mock.calls[0][0]).toBe("mapa_salas_2026.1.csv")
    expect(saida.baixarCsv.mock.calls[0][1]).toContain("BPRI-1-01")
  })

  it("com filtro, o mapa completo vem do servidor e o do filtro é o da tela", async () => {
    const obterMapa = desenhar({ filtros: { bloco: "Bloco Principal" } })
    fireEvent.click(screen.getByRole("radio", { name: "Planilha" }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }))
    await waitFor(() => expect(saida.baixarCsv).toHaveBeenCalled())
    expect(obterMapa).toHaveBeenCalledTimes(1)
    expect(saida.baixarCsv.mock.calls[0][1]).toContain("BPRI-1-03")
  })

  it("com filtro, só o filtro atual exporta o que a tela mostra", async () => {
    const obterMapa = desenhar({ filtros: { bloco: "Bloco Principal" } })
    fireEvent.click(screen.getByRole("radio", { name: "Planilha" }))
    fireEvent.click(screen.getByRole("radio", { name: /Só o filtro atual, Bloco Principal/ }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }))
    await waitFor(() => expect(saida.baixarCsv).toHaveBeenCalled())
    expect(obterMapa).not.toHaveBeenCalled()
    expect(saida.baixarCsv.mock.calls[0][0]).toBe("mapa_salas_2026.1_bloco_principal.csv")
    expect(saida.baixarCsv.mock.calls[0][1]).not.toContain("BPRI-1-03")
  })

  it("o PDF abre a janela de impressão com o número da versão", async () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }))
    await waitFor(() => expect(saida.imprimirDocumento).toHaveBeenCalled())
    expect((saida.imprimirDocumento.mock.calls[0] as unknown as string[])[0]).toContain("Versão 3")
  })

  it("janela de impressão bloqueada avisa, sem fechar", async () => {
    saida.imprimirDocumento.mockReturnValueOnce(false)
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }))
    expect(await screen.findByText(/bloqueou a janela de impressão/)).toBeTruthy()
  })

  it("a recusa do servidor ao buscar o mapa completo aparece, e nada é gerado", async () => {
    const obterMapa = vi.fn<() => Promise<Resultado<mapa.MapaDoSemestre>>>(async () => ({ ok: false, motivo: "Você não tem permissão para ver o Mapa de salas." }))
    desenhar({ filtros: { turno: "Manhã" }, obterMapa })
    fireEvent.click(screen.getByRole("radio", { name: "Planilha" }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }))
    expect(await screen.findByText("Você não tem permissão para ver o Mapa de salas.")).toBeTruthy()
    expect(saida.baixarCsv).not.toHaveBeenCalled()
  })
})
