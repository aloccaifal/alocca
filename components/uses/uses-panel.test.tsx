import type { alocacao } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import type { AcoesDeUsos } from "./acoes"
import { FixedUsesPanel, type DadosDosUsos } from "./uses-panel"

afterEach(cleanup)

/* Radix Select: pointer capture e scrollIntoView não existem no jsdom. */
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

const MANHA = { id: 1, nome: "Manhã" }
const TARDE = { id: 2, nome: "Tarde" }

const dados: DadosDosUsos = {
  semestreId: 1,
  usos: [
    { id: 10, sala: { id: 1, codigo: "BPRI-1-21" }, turno: MANHA, atividade: "Sala de projetos e monitoria" },
    { id: 11, sala: { id: 2, codigo: "BINF-1-01" }, turno: TARDE, atividade: "Ensaios do coral do campus" },
  ],
  destinacoes: [{ id: 20, sala: { id: 3, codigo: "BINF-1-02" }, turno: MANHA, curso: { id: 5, sigla: "SI", nome: "Sistemas para Internet" } }],
  salas: [
    { id: 1, codigo: "BPRI-1-21", bloco: { id: 1, sigla: "BPRI", nome: "Bloco Principal" } },
    { id: 2, codigo: "BINF-1-01", bloco: { id: 2, sigla: "BINF", nome: "Bloco de Informática" } },
    { id: 3, codigo: "BINF-1-02", bloco: { id: 2, sigla: "BINF", nome: "Bloco de Informática" } },
  ],
  cursos: [
    { id: 5, sigla: "SI", nome: "Sistemas para Internet" },
    { id: 6, sigla: "EDI", nome: "Edificações" },
  ],
  turnos: [MANHA, TARDE],
}

const ok = <T,>(d: T) => ({ ok: true as const, dados: d })

const acoesFalsas = (): AcoesDeUsos => ({
  registrarUso: vi.fn(async () => ok({} as alocacao.UsoFixo)),
  destinar: vi.fn(async () => ok({} as alocacao.Destinacao)),
  removerUso: vi.fn(async () => ok(undefined)),
  removerDestinacao: vi.fn(async () => ok(undefined)),
  importacao: { previa: vi.fn(), importar: vi.fn() },
})

const desenhar = (parcial: Partial<DadosDosUsos> = {}, acoes = acoesFalsas()) => {
  render(<FixedUsesPanel dados={{ ...dados, ...parcial }} acoes={acoes} />)
  return acoes
}

const celulas = () => [...document.querySelectorAll('[data-slot="table-cell"]')].map((td) => td.textContent?.trim())

/** Abre um Select pelo rótulo e escolhe a opção. */
const escolher = (gatilho: string, opcao: string | RegExp) => {
  fireEvent.click(screen.getByLabelText(gatilho))
  fireEvent.click(screen.getByRole("option", { name: opcao }))
}

describe("FixedUsesPanel: do banco", () => {
  it("mostra as duas listas com o que cada uma tem", () => {
    desenhar()
    expect(screen.getByText("2 de 2")).toBeTruthy()
    expect(screen.getByText("1 de 1")).toBeTruthy()
    expect(celulas()).toContain("Sala de projetos e monitoria")
    expect(celulas()).toContain("Sistemas para Internet")
  })

  it("a busca filtra as duas listas", () => {
    desenhar()
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar sala, atividade ou curso" }), { target: { value: "coral" } })
    expect(celulas()).toContain("Ensaios do coral do campus")
    expect(celulas()).not.toContain("Sala de projetos e monitoria")
    expect(celulas()).not.toContain("Sistemas para Internet")
  })

  it("filtra por turno e por bloco, e limpa os filtros", () => {
    desenhar()
    escolher("Filtrar por turno", "Tarde")
    expect(celulas()).toContain("Ensaios do coral do campus")
    expect(celulas()).not.toContain("Sala de projetos e monitoria")
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }))
    escolher("Filtrar por bloco", "Bloco Principal")
    expect(celulas()).toContain("Sala de projetos e monitoria")
    expect(celulas()).not.toContain("Ensaios do coral do campus")
  })

  it("Novo uso fixo manda a sala, o turno e a atividade pelos ids do banco", async () => {
    const acoes = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Novo uso fixo" }))
    escolher("Sala", /BINF-1-02/)
    escolher("Turno", "Tarde")
    fireEvent.change(screen.getByLabelText("Atividade"), { target: { value: "Núcleo de estudos" } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(acoes.registrarUso).toHaveBeenCalledWith({ salaId: 3, turnoId: 2, atividade: "Núcleo de estudos" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("a recusa do serviço fica no diálogo, que não fecha", async () => {
    const registrarUso = vi.fn<AcoesDeUsos["registrarUso"]>(async () => ({ ok: false, motivo: "A BPRI-1-21 já tem uso no turno da manhã em 12 faixas do semestre." }))
    desenhar({}, { ...acoesFalsas(), registrarUso })
    fireEvent.click(screen.getByRole("button", { name: "Novo uso fixo" }))
    fireEvent.change(screen.getByLabelText("Atividade"), { target: { value: "Reforço" } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    expect(await screen.findByText(/já tem uso no turno da manhã/)).toBeTruthy()
    expect(screen.getByRole("dialog")).toBeTruthy()
  })

  it("uso fixo sem atividade não vai ao serviço", () => {
    const acoes = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Novo uso fixo" }))
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    expect(screen.getByText("Diga que atividade dá uso à sala no turno.")).toBeTruthy()
    expect(acoes.registrarUso).not.toHaveBeenCalled()
  })

  it("Nova destinação manda o curso pelo id", async () => {
    const acoes = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Nova destinação" }))
    escolher("Curso", "Edificações")
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(acoes.destinar).toHaveBeenCalledWith({ salaId: 1, turnoId: 1, cursoId: 6 }))
  })

  it("remover pede confirmação e só então apaga pelo id", async () => {
    const acoes = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Remover uso fixo da BPRI-1-21 (Manhã)" }))
    expect(acoes.removerUso).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Confirmar remoção do uso fixo da BPRI-1-21 (Manhã)" }))
    await waitFor(() => expect(acoes.removerUso).toHaveBeenCalledWith(10))
  })

  it("remover a destinação chama a ação da destinação", async () => {
    const acoes = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Remover destinação da BINF-1-02 (Manhã)" }))
    fireEvent.click(screen.getByRole("button", { name: /Confirmar remoção da destinação/ }))
    await waitFor(() => expect(acoes.removerDestinacao).toHaveBeenCalledWith(20))
  })

  it("a recusa ao remover aparece na tela", async () => {
    const removerUso = vi.fn<AcoesDeUsos["removerUso"]>(async () => ({ ok: false, motivo: "O uso fixo não existe mais. Atualize a tela." }))
    desenhar({}, { ...acoesFalsas(), removerUso })
    fireEvent.click(screen.getByRole("button", { name: "Remover uso fixo da BPRI-1-21 (Manhã)" }))
    fireEvent.click(screen.getByRole("button", { name: /Confirmar remoção do uso fixo/ }))
    expect(await screen.findByText("O uso fixo não existe mais. Atualize a tela.")).toBeTruthy()
  })

  it("ação que não responde mostra a falha", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const removerUso = vi.fn<AcoesDeUsos["removerUso"]>(() => Promise.reject(new Error("sem rede")))
    desenhar({}, { ...acoesFalsas(), removerUso })
    fireEvent.click(screen.getByRole("button", { name: "Remover uso fixo da BPRI-1-21 (Manhã)" }))
    fireEvent.click(screen.getByRole("button", { name: /Confirmar remoção do uso fixo/ }))
    expect(await screen.findByText("Falha ao gravar no banco.")).toBeTruthy()
  })

  it("sem sala ativa no cadastro, os botões de novo ficam desativados e dizem por quê", () => {
    desenhar({ salas: [] })
    expect((screen.getByRole("button", { name: "Novo uso fixo" }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/Cadastre salas/)).toBeTruthy()
  })

  it("a importação por planilha abre o diálogo com a planilha modelo do semestre da tela", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: /Importar planilha/ }))
    const dialogo = screen.getByRole("dialog")
    expect(dialogo.textContent).toContain("Importar usos fixos e destinações")
    expect(screen.getByRole("link", { name: /Baixar planilha modelo/ }).getAttribute("href")).toBe("/api/planilhas-modelo/usos-fixos?semestre=1")
  })

  it("sem semestre lido, a importação fica desativada", () => {
    desenhar({ semestreId: null })
    expect((screen.getByRole("button", { name: /Importar planilha/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("com erro ao ler, mostra o motivo em vez de listas vazias", () => {
    render(<FixedUsesPanel dados={{ ...dados, usos: [], destinacoes: [] }} acoes={acoesFalsas()} erroDeLeitura="Você não tem permissão para ver Alocação." />)
    expect(screen.getByText("Você não tem permissão para ver Alocação.")).toBeTruthy()
    expect(screen.queryByText("Nenhum uso fixo")).toBeNull()
  })

  it("celulas da tabela tem sala e turno", () => {
    desenhar()
    const linha = screen.getByText("Sala de projetos e monitoria").closest("tr") as HTMLElement
    expect(within(linha).getByText("BPRI-1-21")).toBeTruthy()
    expect(within(linha).getByText("Manhã")).toBeTruthy()
  })
})
