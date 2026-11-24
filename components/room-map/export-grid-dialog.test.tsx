import type { disponibilidade } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ExportarGradeSemanal } from "./export-grid-dialog"

beforeEach(() => {
  vi.spyOn(window, "print").mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const manha = { id: 1, nome: "Manhã", usoFixo: null, destinacao: null, faixas: [{ id: 11, ordem: 1, turnoId: 1, turno: "Manhã", inicio: "07:00", fim: "07:50" }] }
const grade = (id: number, codigo: string): disponibilidade.GradeDaSala =>
  ({
    sala: { id, codigo, bloco: { id: 1, sigla: "BPRI" }, tipo: "convencional", capacidade: 40, defeitos: [], andar: 1, situacao: "ativa", indisponibilidades: [] },
    semestre: { id: 1, codigo: "2026.1" },
    naData: "2026-04-15",
    dias: [1],
    turnos: [manha],
    celulas: [{ dia: 1, faixaId: 11, usos: [{ tipo: "aula", aulaId: 5, turma: { id: 7, nome: "912C" }, disciplina: "Física", origem: "turma" }], livrePor: [] }],
    indicadores: { faixasComUso: 0, faixasDaSemana: 0, taxaDeUso: 0, aproveitamento: null },
  }) as unknown as disponibilidade.GradeDaSala

const bloco = { id: 1, sigla: "BPRI", nome: "Bloco Principal" }
const salas = [
  { id: 11, codigo: "BPRI-1-01", bloco },
  { id: 12, codigo: "BPRI-1-02", bloco },
  { id: 21, codigo: "BINF-1-01", bloco: { id: 2, sigla: "BINF", nome: "Bloco de Informática" } },
]
const codigoDe = (id: number) => salas.find((s) => s.id === id)!.codigo

function desenhar(acao?: (ids: number[]) => Promise<{ ok: true; dados: disponibilidade.GradeDaSala[] } | { ok: false; motivo: string }>) {
  const gradesDasPlacas = vi.fn(acao ?? (async (ids: number[]) => ({ ok: true as const, dados: ids.map((id) => grade(id, codigoDe(id))) })))
  render(<ExportarGradeSemanal salaId={11} salas={salas} semestre="2026.1" versao={3} data="15/11/2026" gradesDasPlacas={gradesDasPlacas} />)
  fireEvent.click(screen.getByRole("button", { name: "Exportar grade semanal" }))
  return gradesDasPlacas
}

const imprimidas = () => [...document.querySelectorAll("[data-print-placa] h3")].map((h) => h.textContent)

describe("ExportarGradeSemanal", () => {
  it("oferece só a sala ou todas as do bloco, e o nome do arquivo acompanha", () => {
    desenhar()
    expect(screen.getByRole("radio", { name: "Só a BPRI-1-01" })).toBeTruthy()
    expect(screen.getByText("grade_BPRI-1-01_2026.1.pdf")).toBeTruthy()
    fireEvent.click(screen.getByRole("radio", { name: "Todas as salas do Bloco Principal (2 salas)" }))
    expect(screen.getByText("grade_BPRI_2026.1.pdf")).toBeTruthy()
  })

  it("exporta a sala: pede a grade dela e imprime uma página", async () => {
    const acao = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    await waitFor(() => expect(window.print).toHaveBeenCalled())
    expect(acao).toHaveBeenCalledWith([11])
    expect(imprimidas()).toEqual(["BPRI-1-01"])
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("exporta o bloco: uma página por sala ativa do bloco, e nada de outro bloco", async () => {
    const acao = desenhar()
    fireEvent.click(screen.getByRole("radio", { name: /Todas as salas do Bloco Principal/ }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    await waitFor(() => expect(window.print).toHaveBeenCalled())
    expect(acao).toHaveBeenCalledWith([11, 12])
    expect(imprimidas()).toEqual(["BPRI-1-01", "BPRI-1-02"])
  })

  it("a recusa do serviço fica no diálogo e não imprime", async () => {
    desenhar(async () => ({ ok: false as const, motivo: "Sem permissão para consultar o mapa." }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    expect(await screen.findByText("Sem permissão para consultar o mapa.")).toBeTruthy()
    expect(window.print).not.toHaveBeenCalled()
  })
})
