import type { alocacao } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import type { AcoesDeEncaixe } from "./acoes"
import { FitsPanel } from "./fits-panel"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/alocacao/encaixes",
}))

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  cleanup()
  replace.mockClear()
})

const aula = (id: number, extra: Partial<alocacao.AulaSemSala> = {}): alocacao.AulaSemSala => ({
  aula: { id, disciplina: "Física", quando: "quinta-feira, 1ª e 2ª aulas da tarde", turnoId: 2 },
  turma: { id: 12, nome: "911C Manhã" },
  curso: { sigla: "DS", nome: "Desenvolvimento de Sistemas" },
  quantidade: 35,
  motivo: "contraturno",
  encaixadaNa: null,
  ...extra,
})

const candidata = (id: number, codigo: string, extra: Partial<alocacao.SalaCandidata> = {}): alocacao.SalaCandidata => ({
  sala: { id, codigo, bloco: { id: 1, sigla: "BPRI" }, tipo: "convencional", capacidade: 40 },
  livres: 2,
  total: 2,
  doBloco: true,
  cabe: true,
  sobra: false,
  destinada: false,
  anterior: false,
  defeitos: [],
  impedimentos: [],
  motivo: ["Livre nas 2 faixas"],
  ...extra,
})

const opcoes = {
  blocos: [
    { id: 1, sigla: "BPRI", nome: "Bloco Principal" },
    { id: 2, sigla: "BINF", nome: "Bloco de Informática" },
  ],
  itens: ["Projetor"],
  turnos: [
    { id: 1, nome: "Manhã" },
    { id: 2, nome: "Tarde" },
  ],
}

const ok = <T,>(dados: T) => ({ ok: true as const, dados })
const gravada = ok({ aula: {} as alocacao.AulaDaTurma, motivoSemSala: null })

const acoesFalsas = (): AcoesDeEncaixe => ({
  encaixar: vi.fn(async () => gravada),
  soltar: vi.fn(async () => gravada),
})

function desenhar({
  aulas = [aula(31), aula(32, { turma: { id: 13, nome: "211C Manhã" }, motivo: "sala_ocupada", aula: { id: 32, disciplina: "Cálculo", quando: "terça-feira, 3ª aula da manhã", turnoId: 1 } })],
  atualId = 31 as number | null,
  salas = { quantidade: 35, salas: [candidata(7, "BPRI-1-24"), candidata(8, "BINF-1-02", { sala: { id: 8, codigo: "BINF-1-02", bloco: { id: 2, sigla: "BINF" }, tipo: "convencional", capacidade: 20 }, cabe: false })], avisos: [] } as alocacao.SalasParaEncaixe | null,
  erroDasSalas = undefined as string | undefined,
  filtros = { itens: [] } as { blocoId?: number; capacidadeMinima?: number; itens: string[] },
  acoes = acoesFalsas(),
} = {}) {
  render(<FitsPanel aulas={aulas} atualId={atualId} salas={salas} erroDasSalas={erroDasSalas} filtros={filtros} opcoes={opcoes} acoes={acoes} />)
  return acoes
}

describe("FitsPanel: do banco", () => {
  it("lista as aulas sem sala com a turma sem o turno, a disciplina, quando e o motivo do serviço", () => {
    desenhar()
    expect(screen.getByText("2 pendentes")).toBeTruthy()
    const lista = screen.getByText("Aulas sem sala").closest("[data-slot=card]") as HTMLElement
    expect(within(lista).getByText("911C")).toBeTruthy()
    expect(within(lista).getByText("quinta-feira, 1ª e 2ª aulas da tarde")).toBeTruthy()
    expect(within(lista).getAllByText("Contraturno").length).toBeGreaterThan(0)
    expect(within(lista).getAllByText("Sala de referência ocupada").length).toBeGreaterThan(0)
  })

  it("mostra as salas livres da aula escolhida, com a posição que o serviço deu", () => {
    desenhar()
    expect(screen.getByText("2 salas livres nessas faixas de horário")).toBeTruthy()
    expect(screen.getByText("BPRI-1-24")).toBeTruthy()
    expect(screen.getByText("BINF-1-02")).toBeTruthy()
  })

  it("Encaixar manda a aula e a sala, sem confirmar a capacidade", async () => {
    const acoes = desenhar()
    fireEvent.click(screen.getAllByRole("button", { name: "Encaixar" })[0])
    await waitFor(() => expect(acoes.encaixar).toHaveBeenCalledWith({ aulaId: 31, salaId: 7, confirmarCapacidade: false }))
  })

  it("acima da capacidade o serviço recusa com RN25: pergunta e reenvia confirmado", async () => {
    const encaixar = vi
      .fn<AcoesDeEncaixe["encaixar"]>()
      .mockResolvedValueOnce({ ok: false, motivo: "São 35 alunos para 20 cadeiras na BINF-1-02. Confirme para encaixar.", regra: "RN25" })
      .mockResolvedValueOnce(gravada)
    desenhar({ acoes: { ...acoesFalsas(), encaixar } })
    fireEvent.click(screen.getAllByRole("button", { name: "Encaixar" })[1])
    expect(await screen.findByText(/35 alunos para 20 cadeiras/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Confirmar e encaixar" }))
    await waitFor(() => expect(encaixar).toHaveBeenLastCalledWith({ aulaId: 31, salaId: 8, confirmarCapacidade: true }))
  })

  it("RF048: a recusa por uso da sala (RN31) fica na tela, com a turma, a disciplina, o dia e a faixa do uso", async () => {
    const motivo = "A BPRI-1-24 já tem uso em 3 datas dessa aula (RN31): 911C · Física, segunda-feira, 1ª aula da manhã. Escolha outra sala."
    const encaixar = vi.fn<AcoesDeEncaixe["encaixar"]>(async () => ({ ok: false, motivo, regra: "RN31" }))
    desenhar({ acoes: { ...acoesFalsas(), encaixar } })
    fireEvent.click(screen.getAllByRole("button", { name: "Encaixar" })[0])
    expect(await screen.findByText(motivo)).toBeTruthy()
  })

  it("ação que não responde mostra a falha e libera o botão", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const encaixar = vi.fn<AcoesDeEncaixe["encaixar"]>(() => Promise.reject(new Error("sem rede")))
    desenhar({ acoes: { ...acoesFalsas(), encaixar } })
    fireEvent.click(screen.getAllByRole("button", { name: "Encaixar" })[0])
    expect(await screen.findByText("Falha ao gravar no banco.")).toBeTruthy()
    expect(screen.getAllByRole("button", { name: "Encaixar" })[0].hasAttribute("disabled")).toBe(false)
  })

  it("a aula já encaixada mostra a sala e Remover encaixe, que solta pela aula", async () => {
    const encaixada = aula(33, { encaixadaNa: { id: 7, codigo: "BPRI-1-24" } })
    const acoes = desenhar({ aulas: [aula(31), encaixada], atualId: 33, salas: null })
    expect(screen.getByText("encaixada na BPRI-1-24")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Remover encaixe" }))
    await waitFor(() => expect(acoes.soltar).toHaveBeenCalledWith(33))
  })

  it("as já encaixadas só entram na lista quando se pede", () => {
    desenhar({ aulas: [aula(31), aula(33, { encaixadaNa: { id: 7, codigo: "BPRI-1-24" } })] })
    const lista = screen.getByText("Aulas sem sala").closest("[data-slot=card]") as HTMLElement
    expect(within(lista).getAllByRole("listitem")).toHaveLength(1)
    fireEvent.click(screen.getByRole("checkbox", { name: /Mostrar já encaixadas/ }))
    expect(within(lista).getAllByRole("listitem")).toHaveLength(2)
  })

  it("escolher outra aula vai para a URL, com a aula e os filtros", () => {
    desenhar({ filtros: { blocoId: 2, itens: [] } })
    fireEvent.click(screen.getByRole("button", { name: /211C/ }))
    expect(replace).toHaveBeenCalledWith("/alocacao/encaixes?bloco=2&aula=32", { scroll: false })
  })

  it("o filtro de bloco das salas vai para a URL pelo id, mantendo a aula", () => {
    desenhar()
    fireEvent.click(screen.getByRole("combobox", { name: "Bloco" }))
    fireEvent.click(screen.getByRole("option", { name: "Bloco de Informática" }))
    expect(replace).toHaveBeenCalledWith("/alocacao/encaixes?bloco=2&aula=31", { scroll: false })
  })

  it("só salas que comportam a aula filtra pelo que o serviço disse", () => {
    desenhar()
    fireEvent.click(screen.getByRole("checkbox", { name: /Só salas que comportam a aula/ }))
    expect(screen.queryByText("BINF-1-02")).toBeNull()
    expect(screen.getByText("BPRI-1-24")).toBeTruthy()
  })

  it("sem a quantidade de alunos, a sala não aparece como acima da capacidade, e o filtro não esconde nenhuma", () => {
    desenhar({ aulas: [aula(31, { quantidade: null })] })
    expect(screen.queryByText("Acima da capacidade")).toBeNull()
    expect(screen.getAllByText("Quantidade de alunos desconhecida")).toHaveLength(2)
    fireEvent.click(screen.getByRole("checkbox", { name: /Só salas que comportam a aula/ }))
    expect(screen.getByText("BINF-1-02")).toBeTruthy()
  })

  it("filtra a lista por motivo e por busca", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Filtrar por motivo: Sala de referência ocupada" }))
    const lista = screen.getByText("Aulas sem sala").closest("[data-slot=card]") as HTMLElement
    expect(within(lista).getAllByRole("listitem")).toHaveLength(1)
    fireEvent.click(screen.getByRole("button", { name: "Filtrar por motivo: todas as aulas" }))
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar turma ou disciplina" }), { target: { value: "cálculo" } })
    expect(within(lista).getAllByRole("listitem")).toHaveLength(1)
  })

  it("sem sala livre nas faixas, diz isso", () => {
    desenhar({ salas: { quantidade: 35, salas: [], avisos: [] } })
    expect(screen.getByText("Nenhuma sala livre")).toBeTruthy()
  })

  it("RF007: curso sem bloco de referência, as salas para o encaixe vêm com o aviso", () => {
    const aviso = "O curso Desenvolvimento de Sistemas não tem bloco de referência: a ordem das salas não considera o bloco. Informe o bloco de referência em Cadastros, na aba Cursos."
    desenhar({ salas: { quantidade: 35, salas: [candidata(7, "BPRI-1-24")], avisos: [aviso] } })
    expect(screen.getByText(aviso)).toBeTruthy()
  })

  it("com erro ao ler as salas, mostra o motivo em vez de lista vazia", () => {
    desenhar({ salas: null, erroDasSalas: "A aula não está mais na turma. Atualize a tela." })
    expect(screen.getByText("A aula não está mais na turma. Atualize a tela.")).toBeTruthy()
    expect(screen.queryByText("Nenhuma sala livre")).toBeNull()
  })

  it("sem nenhuma aula sem sala, diz que todas têm sala", () => {
    desenhar({ aulas: [], atualId: null, salas: null })
    expect(screen.getByText("Todas as aulas já têm sala.")).toBeTruthy()
    expect(screen.getByText("Nenhuma aula selecionada")).toBeTruthy()
  })
})
