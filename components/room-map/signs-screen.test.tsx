import type { disponibilidade } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/salas/mapa/placas",
}))

import { PlacasTela } from "./signs-screen"

beforeEach(() => {
  vi.spyOn(window, "print").mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  replace.mockClear()
  vi.restoreAllMocks()
})

const f = (id: number, ordem: number, inicio: string, fim: string) => ({ id, ordem, turnoId: 1, turno: "Manhã", inicio, fim })
const manha = { id: 1, nome: "Manhã", usoFixo: null, destinacao: null, faixas: [f(11, 1, "07:00", "07:50"), f(12, 2, "07:50", "08:40")] }

const grade = (id: number, codigo: string, comAula = true, extra: Partial<disponibilidade.GradeDaSala["sala"]> = {}): disponibilidade.GradeDaSala =>
  ({
    sala: { id, codigo, bloco: { id: 1, sigla: "BPRI" }, tipo: "convencional", capacidade: 40, defeitos: [], andar: 1, situacao: "ativa", indisponibilidades: [], ...extra },
    semestre: { id: 1, codigo: "2026.1" },
    naData: "2026-04-15",
    dias: [1, 2],
    turnos: [manha],
    celulas: comAula ? [{ dia: 1, faixaId: 11, usos: [{ tipo: "aula", aulaId: 5, turma: { id: 7, nome: "912C" }, disciplina: "Física", origem: "turma" }], livrePor: [] }] : [],
    indicadores: { faixasComUso: 0, faixasDaSemana: 0, taxaDeUso: 0, aproveitamento: null },
  }) as unknown as disponibilidade.GradeDaSala

const blocos = [{ id: 1, sigla: "BPRI", nome: "Bloco Principal" }, { id: 2, sigla: "BINF", nome: "Bloco de Informática" }]
const sala = (id: number, codigo: string, blocoId = 1, tipo: "convencional" | "laboratorio" = "convencional", capacidade: number | null = 40) => ({ id, codigo, tipo, capacidade, bloco: blocos.find((b) => b.id === blocoId)! })
const salas = [sala(1, "BPRI-1-01"), sala(2, "BPRI-1-02"), sala(3, "BINF-1-02", 2, "laboratorio", 20)]

type Acao = (ids: number[]) => Promise<{ ok: true; dados: disponibilidade.GradeDaSala[] } | { ok: false; motivo: string }>
const gradesDe = (ids: number[]) => ids.map((id) => grade(id, salas.find((s) => s.id === id)!.codigo, id !== 2))

function desenhar(extra: Partial<React.ComponentProps<typeof PlacasTela>> = {}, acao?: Acao) {
  const gradesDasPlacas = vi.fn(acao ?? (async (ids: number[]) => ({ ok: true as const, dados: gradesDe(ids) })))
  render(<PlacasTela blocos={blocos} salas={salas} blocoId={1} grade={grade(1, "BPRI-1-01")} semestre="2026.1" versao={3} data="15/11/2026" gradesDasPlacas={gradesDasPlacas} {...extra} />)
  return gradesDasPlacas
}

const areaDeImpressao = () => document.querySelector("[data-print-placa]")

describe("PlacasTela", () => {
  it("lista as salas do bloco e mostra a prévia da escolhida", () => {
    desenhar()
    expect(screen.getByRole("heading", { name: "Placas das salas" })).toBeTruthy()
    expect(screen.getByRole("button", { name: /BPRI-1-02/ })).toBeTruthy()
    expect(screen.queryByRole("button", { name: /BINF-1-02/ })).toBeNull()
    expect(screen.getByText("2 salas")).toBeTruthy()
    expect(screen.getByRole("heading", { name: "BPRI-1-01" })).toBeTruthy()
    expect(screen.getByText("Física")).toBeTruthy()
    expect(screen.getByText("912C")).toBeTruthy()
  })

  it("a placa leva a instituição, o semestre, a descrição da sala e a versão", () => {
    desenhar()
    expect(screen.getByText("IFAL · Campus Maceió")).toBeTruthy()
    expect(screen.getByText("2026.1")).toBeTruthy()
    expect(screen.getByText("Bloco Principal · 1º andar · 40 cadeiras")).toBeTruthy()
    expect(screen.getByText("Gerada em 15/11/2026 · mapa de salas, versão 3")).toBeTruthy()
    expect(screen.getByText("placa_BPRI-1-01_2026.1.pdf")).toBeTruthy()
  })

  it("sem versão divulgada, a placa diz isso em vez de inventar número", () => {
    desenhar({ versao: null })
    expect(screen.getByText("Gerada em 15/11/2026 · mapa de salas, sem versão divulgada")).toBeTruthy()
  })

  it("laboratório aparece como tal na descrição", () => {
    desenhar({ blocoId: 2, grade: grade(3, "BINF-1-02", true, { tipo: "laboratorio", capacidade: 20, bloco: { id: 2, sigla: "BINF" } }) })
    expect(screen.getByText("Bloco de Informática · 1º andar · Laboratório · 20 cadeiras")).toBeTruthy()
  })

  it("trocar o bloco e a sala reescreve a URL", () => {
    desenhar()
    fireEvent.change(screen.getByLabelText("Bloco"), { target: { value: "2" } })
    expect(replace).toHaveBeenLastCalledWith("/salas/mapa/placas?bloco=2", { scroll: false })
    fireEvent.click(screen.getByRole("button", { name: /BPRI-1-02/ }))
    expect(replace).toHaveBeenLastCalledWith("/salas/mapa/placas?bloco=1&sala=2", { scroll: false })
  })

  it("a busca filtra a lista de salas", () => {
    desenhar()
    fireEvent.change(screen.getByPlaceholderText("Buscar sala"), { target: { value: "1-02" } })
    expect(screen.queryByRole("button", { name: /BPRI-1-01/ })).toBeNull()
    expect(screen.getByRole("button", { name: /BPRI-1-02/ })).toBeTruthy()
  })

  it("a grade que o serviço recusou aparece, sem placa", () => {
    desenhar({ grade: null, erro: "Sem permissão." })
    expect(screen.getByText("Sem permissão.")).toBeTruthy()
    expect((screen.getByRole("button", { name: "Exportar esta placa" }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("exportar esta placa imprime só a que está na prévia", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar esta placa" }))
    expect(window.print).toHaveBeenCalledTimes(1)
    expect(areaDeImpressao()?.querySelectorAll("article")).toHaveLength(1)
  })

  it("o diálogo nomeia o arquivo e exporta o bloco, sem as salas sem aula", async () => {
    const acao = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    const dialogo = screen.getByRole("dialog")
    expect(within(dialogo).getByText("placas_2026.1_BPRI.pdf")).toBeTruthy()
    fireEvent.click(within(dialogo).getByRole("button", { name: "Exportar PDF" }))
    await waitFor(() => expect(acao).toHaveBeenCalledWith([1, 2]))
    await waitFor(() => expect(window.print).toHaveBeenCalledTimes(1))
    // A BPRI-1-02 não tem aula: sai só a BPRI-1-01.
    expect(areaDeImpressao()?.querySelectorAll("article")).toHaveLength(1)
  })

  it("incluir as salas sem aula e exportar todas as do campus", async () => {
    const acao = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    const dialogo = screen.getByRole("dialog")
    fireEvent.click(within(dialogo).getByRole("radio", { name: /Todas as salas ativas do campus, 3 salas/ }))
    fireEvent.click(within(dialogo).getByRole("checkbox", { name: "Incluir salas sem aulas no semestre" }))
    expect(within(dialogo).getByText("placas_2026.1.pdf")).toBeTruthy()
    fireEvent.click(within(dialogo).getByRole("button", { name: "Exportar PDF" }))
    await waitFor(() => expect(acao).toHaveBeenCalledWith([1, 2, 3]))
    await waitFor(() => expect(areaDeImpressao()?.querySelectorAll("article")).toHaveLength(3))
  })

  it("a recusa do serviço fica no diálogo e nada é impresso", async () => {
    desenhar({}, async () => ({ ok: false, motivo: "Sala não encontrada." }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    expect(await screen.findByText("Sala não encontrada.")).toBeTruthy()
    expect(window.print).not.toHaveBeenCalled()
  })

  it("cancelar com a exportação no ar: a resposta que volta depois não imprime nada", async () => {
    let responder!: (r: { ok: true; dados: disponibilidade.GradeDaSala[] }) => void
    desenhar({}, () => new Promise((resolve) => (responder = resolve)))
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    responder({ ok: true, dados: [grade(1, "BPRI-1-01"), grade(2, "BPRI-1-02")] })
    await new Promise((r) => setTimeout(r, 20))
    expect(window.print).not.toHaveBeenCalled()
    expect(areaDeImpressao()).toBeNull()
  })

  it("sem nenhuma sala com aula no escopo, avisa em vez de imprimir folha vazia", async () => {
    desenhar({}, async (ids) => ({ ok: true, dados: ids.map((id) => grade(id, "X", false)) }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    expect(await screen.findByText(/Nenhuma sala com aula/)).toBeTruthy()
    expect(window.print).not.toHaveBeenCalled()
  })

  it("leva de volta ao mapa", () => {
    desenhar()
    expect(screen.getByRole("link", { name: /Voltar ao mapa/ }).getAttribute("href")).toBe("/salas/mapa")
  })
})
