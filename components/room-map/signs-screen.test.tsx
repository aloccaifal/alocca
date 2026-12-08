import type { disponibilidade } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/salas/mapa/placas",
}))

const baixar = vi.hoisted(() => ({ baixarDocumento: vi.fn(async (): Promise<string | null> => null) }))
vi.mock("../shared/download", () => baixar)

import { PlacasTela } from "./signs-screen"

afterEach(() => {
  cleanup()
  replace.mockClear()
  vi.clearAllMocks()
  baixar.baixarDocumento.mockResolvedValue(null)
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

function desenhar(extra: Partial<React.ComponentProps<typeof PlacasTela>> = {}) {
  render(<PlacasTela blocos={blocos} salas={salas} blocoId={1} grade={grade(1, "BPRI-1-01")} semestre="2026.1" versao={3} data="15/11/2026" {...extra} />)
}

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

  it("RF068: na prévia, a faixa em que a turma da sala está em laboratório diz 'Turma em laboratório', separada de Educação Física", () => {
    const turma = { id: 21, nome: "921C" }
    const comLiberacoes = {
      ...grade(1, "BPRI-1-03", false),
      celulas: [
        { dia: 1, faixaId: 11, usos: [], livrePor: [{ tipo: "turma_fora_da_sala", turma, disciplina: "Banco de Dados", motivo: "laboratorio", sala: "BPRI-2-10" }] },
        { dia: 1, faixaId: 12, usos: [], livrePor: [{ tipo: "turma_fora_da_sala", turma, disciplina: "Banco de Dados", motivo: "laboratorio", sala: "BPRI-2-10" }] },
        { dia: 2, faixaId: 11, usos: [], livrePor: [{ tipo: "turma_fora_da_sala", turma, disciplina: "Educação Física", motivo: "disciplina_fora_da_sala", sala: null }] },
      ],
    } as unknown as disponibilidade.GradeDaSala
    desenhar({ grade: comLiberacoes })
    const lab = screen.getByText("Turma em laboratório")
    expect(lab.closest("td")!.getAttribute("rowspan")).toBe("2")
    expect(screen.getByText("921C · Banco de Dados")).toBeTruthy()
    expect(screen.getByText("Educação Física")).toBeTruthy()
    expect(screen.getByText("921C · fora da sala")).toBeTruthy()
    expect(lab.closest("div")!.className).toContain("placa-de-ausente")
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

  it("exportar esta placa baixa do servidor só a que está na prévia", async () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar esta placa" }))
    await waitFor(() => expect(baixar.baixarDocumento).toHaveBeenCalledWith("/api/documentos/placas?sala=1", "placa_BPRI-1-01_2026.1.pdf", expect.any(Function)))
  })

  it("o diálogo nomeia o arquivo e exporta o bloco, sem as salas sem aula", async () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    const dialogo = screen.getByRole("dialog")
    expect(within(dialogo).getByText("placas_2026.1_BPRI.pdf")).toBeTruthy()
    fireEvent.click(within(dialogo).getByRole("button", { name: "Exportar PDF" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(baixar.baixarDocumento).toHaveBeenCalledWith("/api/documentos/placas?bloco=1&soComUso=1", "placas_2026.1_BPRI.pdf", expect.any(Function))
  })

  it("incluir as salas sem aula e exportar todas as do campus", async () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    const dialogo = screen.getByRole("dialog")
    fireEvent.click(within(dialogo).getByRole("radio", { name: /Todas as salas ativas do campus, 3 salas/ }))
    fireEvent.click(within(dialogo).getByRole("checkbox", { name: "Incluir salas sem aulas no semestre" }))
    expect(within(dialogo).getByText("placas_2026.1.pdf")).toBeTruthy()
    fireEvent.click(within(dialogo).getByRole("button", { name: "Exportar PDF" }))
    await waitFor(() => expect(baixar.baixarDocumento).toHaveBeenCalledWith("/api/documentos/placas", "placas_2026.1.pdf", expect.any(Function)))
  })

  it("a recusa do servidor fica no diálogo", async () => {
    baixar.baixarDocumento.mockResolvedValue("O gerador de PDF não respondeu.")
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    expect(await screen.findByText("O gerador de PDF não respondeu.")).toBeTruthy()
    expect(screen.getByRole("dialog")).toBeTruthy()
  })

  it("sem nenhuma sala com aula no escopo, diz como incluir as salas sem aula", async () => {
    baixar.baixarDocumento.mockResolvedValue("Nenhuma sala com aula ou uso fixo nesse escopo.")
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar todas as placas" }))
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    expect(await screen.findByText(/Marque “Incluir salas sem aulas”/)).toBeTruthy()
  })

  it("sair da tela com a placa vindo cancela o download dela", async () => {
    let deveBaixar: (() => boolean) | undefined
    baixar.baixarDocumento.mockImplementation((...args: unknown[]) => {
      deveBaixar = args[2] as () => boolean
      return new Promise(() => {})
    })
    const { unmount } = render(<PlacasTela blocos={blocos} salas={salas} blocoId={1} grade={grade(1, "BPRI-1-01")} semestre="2026.1" versao={3} data="15/11/2026" />)
    fireEvent.click(screen.getByRole("button", { name: "Exportar esta placa" }))
    await waitFor(() => expect(deveBaixar).toBeDefined())
    expect(deveBaixar!()).toBe(true)
    unmount()
    expect(deveBaixar!()).toBe(false)
  })

  it("a recusa ao baixar esta placa aparece na tela", async () => {
    baixar.baixarDocumento.mockResolvedValue("O gerador de PDF não respondeu.")
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar esta placa" }))
    expect(await screen.findByText("O gerador de PDF não respondeu.")).toBeTruthy()
  })

  it("leva de volta ao mapa", () => {
    desenhar()
    expect(screen.getByRole("link", { name: /Voltar ao mapa/ }).getAttribute("href")).toBe("/salas/mapa")
  })
})
