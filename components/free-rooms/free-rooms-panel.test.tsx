import type { disponibilidade } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/salas/salas-livres",
}))

import { FreeRoomsPanel, type BuscaResolvida } from "./free-rooms-panel"

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  cleanup()
  replace.mockClear()
})

const turnos = [
  { id: 1, nome: "Manhã", faixas: [{ id: 11, ordem: 1, inicio: "07:00", fim: "07:50" }, { id: 12, ordem: 2, inicio: "07:50", fim: "08:40" }, { id: 13, ordem: 3, inicio: "08:40", fim: "09:30" }] },
  { id: 2, nome: "Tarde", faixas: [{ id: 21, ordem: 1, inicio: "13:00", fim: "13:50" }, { id: 22, ordem: 2, inicio: "13:50", fim: "14:40" }] },
]

const sala = (id: number, codigo: string, capacidade: number | null, extra: Partial<disponibilidade.SalaLivre> = {}, defeitos: string[] = [], tipo: "convencional" | "laboratorio" = "convencional"): disponibilidade.SalaLivre => ({
  sala: { id, codigo, bloco: { id: 1, sigla: "BPRI" }, tipo, capacidade, defeitos },
  cabe: true,
  motivos: ["livre"],
  ...extra,
})

const resultado = (parcial: Partial<disponibilidade.SalasLivres> = {}): disponibilidade.SalasLivres => ({
  datas: ["2026-04-15"],
  diasSemAula: [],
  faixas: [],
  salas: [sala(1, "BPRI-1-01", 40), sala(2, "BPRI-1-02", 20, { cabe: false, motivos: ["aula_vaga", "turma_fora_da_sala"] }, ["Projetor"]), sala(3, "BINF-1-03", null, { cabe: null }, [], "laboratorio")],
  ...parcial,
})

const busca: BuscaResolvida = { data: "2026-04-15", diaSemana: 3, de: "2026-04-15", ate: "2026-07-10", turnoId: 1, faixas: [1, 2], cadeiras: 30, itens: [] }
const opcoes = { blocos: [{ id: 1, sigla: "BPRI", nome: "Bloco Principal" }, { id: 2, sigla: "BINF", nome: "Bloco de Informática" }], itens: ["Projetor", "Ar-condicionado"] }

function desenhar({ r = resultado() as disponibilidade.SalasLivres | null, b = busca, erro = undefined as string | undefined } = {}) {
  render(<FreeRoomsPanel turnos={turnos} busca={b} resultado={r} erro={erro} opcoes={opcoes} />)
}

describe("FreeRoomsPanel: do banco", () => {
  it("mostra a busca como veio da URL", () => {
    desenhar()
    expect((screen.getByLabelText("Data") as HTMLInputElement).value).toBe("2026-04-15")
    expect((screen.getByLabelText("Cadeiras (mínimo)") as HTMLInputElement).value).toBe("30")
    expect(screen.getByRole("button", { name: "Numa data" }).getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("button", { name: /1ª · 07:00/ }).getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("button", { name: /3ª · 08:40/ }).getAttribute("aria-pressed")).toBe("false")
  })

  it("Buscar escreve a busca na URL, pelos ids", () => {
    desenhar({ b: { ...busca, itens: [] } })
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-04-16" } })
    fireEvent.click(screen.getByRole("button", { name: /3ª · 08:40/ }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Projetor" }))
    fireEvent.click(screen.getByRole("button", { name: "Buscar salas" }))
    expect(replace).toHaveBeenCalledWith("/salas/salas-livres?data=2026-04-16&turno=1&faixas=1%2C2%2C3&cadeiras=30&item=Projetor&buscar=1", { scroll: false })
  })

  it("trocar o turno limpa as faixas e marca a primeira do turno novo", () => {
    desenhar()
    fireEvent.click(screen.getByRole("combobox", { name: "Turno" }))
    fireEvent.click(screen.getByRole("option", { name: "Tarde" }))
    expect(screen.getByRole("button", { name: /1ª · 13:00/ }).getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(screen.getByRole("button", { name: "Buscar salas" }))
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("turno=2&faixas=1"), { scroll: false })
  })

  it("lista as salas livres como o serviço as ordenou, com bloco, cadeiras e os motivos", () => {
    desenhar()
    expect(screen.getByText("3 salas livres")).toBeTruthy()
    const linha = screen.getByText("BPRI-1-02").closest("tr") as HTMLElement
    expect(within(linha).getByText("Bloco Principal")).toBeTruthy()
    expect(within(linha).getByText("20")).toBeTruthy()
    expect(within(linha).getByText("aula vaga, turma fora da sala")).toBeTruthy()
    expect(within(linha).getByText("Projetor")).toBeTruthy()
  })

  it("a sala de capacidade desconhecida mostra ? e avisa que a capacidade não foi informada (RN10)", () => {
    desenhar()
    expect(within(screen.getByText("BPRI-1-01").closest("tr") as HTMLElement).queryByText("capacidade não informada")).toBeNull()
    const lab = screen.getByText("BINF-1-03").closest("tr") as HTMLElement
    expect(within(lab).getByText("?")).toBeTruthy()
    expect(within(lab).getByText("capacidade não informada")).toBeTruthy()
    expect(within(lab).getByText("laboratório")).toBeTruthy()
  })

  it("Reservar leva à reserva com a sala, a data, o turno e as faixas", () => {
    desenhar()
    const link = within(screen.getByText("BPRI-1-01").closest("tr") as HTMLElement).getByRole("link", { name: "Reservar" })
    expect(link.getAttribute("href")).toBe("/salas/reservas?nova=1&sala=BPRI-1-01&data=2026-04-15&turno=Manh%C3%A3&faixas=1%2C2")
  })

  it("com uma sala só, fala no singular", () => {
    desenhar({ r: resultado({ salas: [sala(1, "BPRI-1-01", 40)] }) })
    expect(screen.getByText("1 sala livre")).toBeTruthy()
  })

  it("sem sala livre, diz o que tentar", () => {
    desenhar({ r: resultado({ salas: [] }) })
    expect(screen.getByText("Nenhuma sala livre")).toBeTruthy()
  })

  it("dia sem aula avisa o motivo e que as salas ficam livres", () => {
    desenhar({ r: resultado({ diasSemAula: [{ data: "2026-04-15", motivo: "Feriado" }] }) })
    expect(screen.getByText(/Feriado/)).toBeTruthy()
  })

  it("mostra o aviso da página quando hoje cai fora do semestre", () => {
    render(<FreeRoomsPanel turnos={turnos} busca={busca} resultado={null} opcoes={opcoes} aviso="O semestre de trabalho 2026.1 terminou em 10/07/2026: a tela mostra o último dia dele." />)
    expect(screen.getByText(/terminou em 10\/07\/2026/)).toBeTruthy()
  })

  it("fim de semana avisa e não mostra resultado", () => {
    desenhar({ b: { ...busca, data: "2026-04-18" }, r: null })
    expect(screen.getByText("Fim de semana.")).toBeTruthy()
    expect(screen.queryByText(/salas? livres?$/)).toBeNull()
  })

  it("sem faixa escolhida, avisa e não deixa buscar", () => {
    desenhar({ b: { ...busca, faixas: [] }, r: null })
    expect(screen.getByText("Escolha ao menos uma faixa de horário.")).toBeTruthy()
    expect((screen.getByRole("button", { name: "Buscar salas" }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("a recusa do serviço aparece, e a busca continua na tela", () => {
    desenhar({ r: null, erro: "As datas precisam ficar no semestre 2026.1, de 09/02/2026 a 10/07/2026." })
    expect(screen.getByText(/As datas precisam ficar no semestre/)).toBeTruthy()
    expect(screen.getByLabelText("Data")).toBeTruthy()
  })

  it("mais salas que a página: mostra as primeiras e deixa escolher quantas", () => {
    const muitas = Array.from({ length: 12 }, (_, i) => sala(i + 1, `BPRI-1-${String(i + 1).padStart(2, "0")}`, 40))
    desenhar({ r: resultado({ salas: muitas }) })
    expect(screen.getByText("12 salas livres")).toBeTruthy()
    expect(screen.getAllByRole("link", { name: "Reservar" })).toHaveLength(10)
    expect(screen.getByRole("combobox", { name: "Salas por página" })).toBeTruthy()
  })

  it("com mais salas que as 50 da maior página, dá um jeito de ver todas e reservar", () => {
    const muitas = Array.from({ length: 51 }, (_, i) => sala(i + 1, `BPRI-1-${String(i + 1).padStart(2, "0")}`, 40))
    desenhar({ r: resultado({ salas: muitas }) })
    fireEvent.click(screen.getByRole("button", { name: "Mostrar todas as 51 salas" }))
    expect(screen.getAllByRole("link", { name: "Reservar" })).toHaveLength(51)
  })

  it("quando a URL traz outra busca, os controles passam a mostrá-la", () => {
    const { rerender } = render(<FreeRoomsPanel turnos={turnos} busca={busca} resultado={resultado()} opcoes={opcoes} />)
    rerender(<FreeRoomsPanel turnos={turnos} busca={{ ...busca, data: "2026-04-20", cadeiras: 12 }} resultado={resultado()} opcoes={opcoes} />)
    expect((screen.getByLabelText("Data") as HTMLInputElement).value).toBe("2026-04-20")
    expect((screen.getByLabelText("Cadeiras (mínimo)") as HTMLInputElement).value).toBe("12")
  })

  it("com a mesma busca na URL, o que o usuário digitou e não buscou continua", () => {
    const { rerender } = render(<FreeRoomsPanel turnos={turnos} busca={busca} resultado={resultado()} opcoes={opcoes} />)
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-04-16" } })
    rerender(<FreeRoomsPanel turnos={turnos} busca={{ ...busca }} resultado={resultado({ salas: [] })} opcoes={opcoes} />)
    expect((screen.getByLabelText("Data") as HTMLInputElement).value).toBe("2026-04-16")
  })

  it("escolher a opção neutra do turno não muda o turno nem manda NaN", () => {
    desenhar()
    fireEvent.click(screen.getByRole("combobox", { name: "Turno" }))
    fireEvent.click(screen.getByRole("option", { name: "Turno" }))
    fireEvent.click(screen.getByRole("button", { name: "Buscar salas" }))
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("turno=1"), { scroll: false })
    expect(replace.mock.calls[0][0]).not.toContain("NaN")
  })
})

describe("FreeRoomsPanel: num dia da semana (RF070)", () => {
  const segundas = ["2026-04-13", "2026-04-20", "2026-04-27", "2026-05-04"]

  it("RF070: segunda, 1ª e 2ª aulas da manhã e 30 cadeiras vão para a URL como busca na semana, com o tipo de sala", () => {
    desenhar({ r: null })
    fireEvent.click(screen.getByRole("button", { name: "Num dia da semana" }))
    expect(screen.queryByLabelText("Data")).toBeNull()
    fireEvent.click(screen.getByRole("combobox", { name: "Dia da semana" }))
    fireEvent.click(screen.getByRole("option", { name: "Segunda" }))
    fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-04-13" } })
    fireEvent.change(screen.getByLabelText("Até"), { target: { value: "2026-05-04" } })
    fireEvent.click(screen.getByRole("combobox", { name: "Tipo de sala" }))
    fireEvent.click(screen.getByRole("option", { name: "Sala convencional" }))
    fireEvent.click(screen.getByRole("button", { name: "Buscar salas" }))
    expect(replace).toHaveBeenCalledWith(
      "/salas/salas-livres?modo=semana&dia=1&de=2026-04-13&ate=2026-05-04&turno=1&faixas=1%2C2&cadeiras=30&tipo=convencional&buscar=1",
      { scroll: false },
    )
  })

  it("RF070: a lista mostra só as salas que o serviço achou, com o período e sem o motivo de cada data", () => {
    const r = resultado({ datas: segundas, salas: [sala(1, "BPRI-1-01", 30, { motivos: [] }), sala(2, "BPRI-1-04", 40, { motivos: [] }), sala(3, "BPRI-1-03", null, { cabe: null, motivos: [] })] })
    desenhar({ b: { ...busca, modo: "semana", diaSemana: 1, de: "2026-04-13", ate: "2026-05-04" }, r })
    expect(screen.getByRole("button", { name: "Num dia da semana" }).getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByText("3 salas livres")).toBeTruthy()
    expect(screen.getByText("Segundas de 13/04/2026 a 04/05/2026 (4 datas) · 1ª e 2ª aulas da manhã (07:00 às 08:40)")).toBeTruthy()
    expect(screen.queryByText("Por que está livre")).toBeNull()
    expect(within(screen.getByText("BPRI-1-03").closest("tr") as HTMLElement).getByText("capacidade não informada")).toBeTruthy()
    // A reserva parte da primeira data do período.
    const link = within(screen.getByText("BPRI-1-01").closest("tr") as HTMLElement).getByRole("link", { name: "Reservar" })
    expect(link.getAttribute("href")).toBe("/salas/reservas?nova=1&sala=BPRI-1-01&data=2026-04-13&turno=Manh%C3%A3&faixas=1%2C2")
  })

  it("período ao contrário avisa e não deixa buscar", () => {
    desenhar({ b: { ...busca, modo: "semana", diaSemana: 1, de: "2026-05-04", ate: "2026-04-13" }, r: null })
    expect(screen.getByText("O período termina antes de começar.")).toBeTruthy()
    expect((screen.getByRole("button", { name: "Buscar salas" }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("os dias sem aula do período aparecem com o motivo", () => {
    desenhar({ b: { ...busca, modo: "semana", diaSemana: 2 }, r: resultado({ datas: ["2026-04-14", "2026-04-21"], diasSemAula: [{ data: "2026-04-21", motivo: "Tiradentes" }] }) })
    expect(screen.getByText("O período tem dias sem aula.")).toBeTruthy()
    expect(screen.getByText(/21\/04\/2026 \(Tiradentes\)/)).toBeTruthy()
  })
})
