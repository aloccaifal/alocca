import type { disponibilidade } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/salas/uso",
}))

import { UsagePanel } from "./usage-panel"

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  cleanup()
  replace.mockClear()
})

const sala = (id: number, codigo: string, capacidade: number | null, taxaDeUso: number, faixasComUso: number, aproveitamento: number | null): disponibilidade.UsoDaSalaNoSemestre => ({
  sala: { id, codigo, bloco: { id: 1, sigla: "BPRI" }, tipo: "convencional", capacidade, defeitos: [] },
  indicadores: { faixasComUso, faixasDaSemana: 90, taxaDeUso, aproveitamento },
})

const uso = (parcial: Partial<disponibilidade.UsoDasSalas> = {}): disponibilidade.UsoDasSalas => ({
  semestre: { id: 1, codigo: "2026.1" },
  naData: "2026-03-02",
  dias: [1, 2, 3, 4, 5],
  faixasDaSemana: 90,
  salas: [sala(1, "BPRI-1-01", 40, 0.62, 56, 0.87), sala(2, "BPRI-1-02", null, 0.2, 18, null), sala(3, "BPRI-1-03", 30, 0.9, 81, 0.5)],
  taxaDeUsoMedia: 0.27,
  aproveitamento: 0.87,
  turmasAcimaDaCapacidade: 2,
  turmasComSobra: [{ turma: { id: 9, nome: "912C Manhã" }, quantidade: 30, sala: { codigo: "BPRI-1-24", capacidade: 80 } }],
  limiteSobraCadeiras: 0.5,
  ...parcial,
})

const opcoes = { blocos: [{ id: 1, sigla: "BPRI", nome: "Bloco Principal" }, { id: 2, sigla: "BINF", nome: "Bloco de Informática" }] }

const desenhar = ({ u = uso(), filtros = { tipo: "convencional" as const } as { tipo: "convencional" | "laboratorio"; blocoId?: number } } = {}) =>
  render(<UsagePanel uso={u} filtros={filtros} opcoes={opcoes} />)

const codigosDaTabela = () => [...document.querySelectorAll("tbody tr td:first-child b")].map((b) => b.textContent)
const cartaoDe = (rotulo: string) => screen.getByText(rotulo).closest("div")?.textContent ?? ""

describe("UsagePanel: do banco", () => {
  it("mostra os quatro números do semestre como o serviço os deu", () => {
    desenhar()
    expect(cartaoDe("taxa de uso média")).toContain("27%")
    expect(cartaoDe("aproveitamento da capacidade")).toContain("87%")
    expect(cartaoDe("turmas acima da capacidade")).toContain("2")
    expect(cartaoDe("turmas com sobra de cadeiras")).toContain("1")
  })

  it("sem dado para a média ou o aproveitamento, mostra traço e não zero", () => {
    desenhar({ u: uso({ taxaDeUsoMedia: null, aproveitamento: null, salas: [] }) })
    expect(cartaoDe("taxa de uso média")).toContain("—")
    expect(cartaoDe("aproveitamento da capacidade")).toContain("—")
  })

  it("lista as salas na ordem do serviço, com as faixas com uso e o aproveitamento", () => {
    desenhar()
    expect(codigosDaTabela()).toEqual(["BPRI-1-01", "BPRI-1-02", "BPRI-1-03"])
    const linha = screen.getByText("BPRI-1-01").closest("tr") as HTMLElement
    expect(within(linha).getByText("56 de 90")).toBeTruthy()
    expect(within(linha).getByText("62%")).toBeTruthy()
    expect(within(linha).getByText("87%")).toBeTruthy()
  })

  it("capacidade desconhecida mostra ?, e aproveitamento sem dado mostra traço", () => {
    desenhar()
    const linha = screen.getByText("BPRI-1-02").closest("tr") as HTMLElement
    expect(within(linha).getByText("?")).toBeTruthy()
    expect(within(linha).getByText("—")).toBeTruthy()
  })

  it("ordena pela coluna: o primeiro clique é do maior para o menor, o segundo inverte, o terceiro volta", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Sala" }))
    expect(codigosDaTabela()).toEqual(["BPRI-1-03", "BPRI-1-02", "BPRI-1-01"])
    fireEvent.click(screen.getByRole("button", { name: "Sala" }))
    expect(codigosDaTabela()).toEqual(["BPRI-1-01", "BPRI-1-02", "BPRI-1-03"])
    fireEvent.click(screen.getByRole("button", { name: "Sala" }))
    expect(document.querySelector("th[aria-sort]")).toBeNull()
  })

  it("o tipo de sala vai para a URL", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Laboratórios" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/uso?tipo=laboratorio", { scroll: false })
  })

  it("o bloco vai para a URL pelo id, mantendo o tipo", () => {
    desenhar({ filtros: { tipo: "laboratorio" } })
    fireEvent.click(screen.getByRole("combobox", { name: "Bloco" }))
    fireEvent.click(screen.getByRole("option", { name: "Bloco de Informática" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/uso?tipo=laboratorio&bloco=2", { scroll: false })
  })

  it("o tipo escolhido fica marcado", () => {
    desenhar({ filtros: { tipo: "laboratorio" } })
    expect(screen.getByRole("button", { name: "Laboratórios" }).getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("button", { name: "Salas convencionais" }).getAttribute("aria-pressed")).toBe("false")
  })

  it("lista as turmas com sobra, com a quantidade e a sala, e o link da alocação pelo id", () => {
    desenhar()
    expect(screen.getByText("912C")).toBeTruthy()
    expect(screen.getByText("30 alunos na BPRI-1-24 (80 cadeiras)")).toBeTruthy()
    expect(screen.getByRole("link", { name: "Ver salas menores" }).getAttribute("href")).toBe("/alocacao/turmas/9-912c-manha/alocar")
  })

  it("o limite da sobra vem do serviço", () => {
    desenhar({ u: uso({ limiteSobraCadeiras: 0.4 }) })
    expect(screen.getByText(/abaixo de 40% da capacidade/)).toBeTruthy()
  })

  it("sem turma com sobra, diz que todas usam bem as salas", () => {
    desenhar({ u: uso({ turmasComSobra: [] }) })
    expect(screen.getByText("Todas as turmas usam bem as salas.")).toBeTruthy()
  })

  it("sem sala no recorte, diz isso", () => {
    desenhar({ u: uso({ salas: [] }) })
    expect(screen.getByText("Nenhuma sala")).toBeTruthy()
  })

  it("exporta todas as salas do recorte, na ordem da tela, com o nome do semestre e do filtro", async () => {
    const criado: Blob[] = []
    const createObjectURL = vi.fn((b: Blob) => (criado.push(b), "blob:uso"))
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() })
    const clique = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("uso_salas_2026.1_salas_convencionais_bpri.csv")
    })
    desenhar({ filtros: { tipo: "convencional", blocoId: 1 } })
    fireEvent.click(screen.getByRole("button", { name: "Sala" }))
    fireEvent.click(screen.getByRole("button", { name: /Exportar planilha/ }))
    expect(clique).toHaveBeenCalledOnce()
    const texto = await criado[0].text()
    // A ordem escolhida na tabela (sala, da maior para a menor) vale para a planilha.
    expect(texto.split("\r\n").slice(1, 4).map((l) => l.split(";")[0])).toEqual(["BPRI-1-03", "BPRI-1-02", "BPRI-1-01"])
    expect(texto).toContain("912C;30;BPRI-1-24;80")
    clique.mockRestore()
  })

  it("sem sala nem turma com sobra, não há o que exportar", () => {
    desenhar({ u: uso({ salas: [], turmasComSobra: [] }) })
    expect((screen.getByRole("button", { name: /Exportar planilha/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("com erro ao ler, mostra o motivo em vez de zeros", () => {
    render(<UsagePanel uso={null} filtros={{ tipo: "convencional" }} opcoes={opcoes} erroDeLeitura="Você não tem permissão para ver o uso das salas." />)
    expect(screen.getByText("Você não tem permissão para ver o uso das salas.")).toBeTruthy()
    expect(screen.queryByText("turmas acima da capacidade")).toBeNull()
  })
})
