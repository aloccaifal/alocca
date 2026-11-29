import type { disponibilidade } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/salas/reservas",
}))

import type { AcoesDeReservas } from "./acoes"
import type { FiltrosDeReservas } from "./booking-filters"
import { BookingsPanel } from "./bookings-panel"

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(cleanup)

const faixaDe = (ordem: number) => ({ id: ordem, ordem, turnoId: 1, turno: "Manhã", inicio: "07:00", fim: "07:50" })
const turnos = [
  { id: 1, nome: "Manhã", faixas: [{ id: 1, ordem: 1, inicio: "07:00", fim: "07:50" }, { id: 2, ordem: 2, inicio: "07:50", fim: "08:40" }] },
  { id: 2, nome: "Tarde", faixas: [{ id: 3, ordem: 1, inicio: "13:00", fim: "13:50" }] },
]
const salas = [{ id: 1, codigo: "BPRI-1-01", capacidade: 40 }, { id: 2, codigo: "BPRI-1-02", capacidade: 20 }]

const previa = (datas: disponibilidade.DataDaPrevia[], extra: Partial<disponibilidade.PreviaDaReserva> = {}): disponibilidade.PreviaDaReserva => ({
  sala: {} as disponibilidade.SalaDaAgenda,
  faixas: [],
  datas,
  livres: datas.filter((d) => d.livre).length,
  capacidade: { participantes: 30, capacidade: 40, situacao: "cabe" },
  precisaConfirmar: false,
  avisos: [],
  ...extra,
})
const livre = (data: string): disponibilidade.DataDaPrevia => ({ data, livre: true, conflitos: [], diaSemAula: null, outrasSalas: [] })

function acoes(p: disponibilidade.PreviaDaReserva = previa([livre("2026-04-10")])): AcoesDeReservas {
  return {
    previa: vi.fn(async () => ({ ok: true as const, dados: p })),
    previaDaAlteracao: vi.fn(async () => ({ ok: true as const, dados: p })),
    registrar: vi.fn(async () => ({ ok: true as const, dados: { reservas: [], serie: null, retiradas: [] } })),
    alterar: vi.fn(async () => ({ ok: true as const, dados: { itens: [] } })),
    cancelar: vi.fn(),
    cancelarSerie: vi.fn(),
  }
}

const lista: disponibilidade.ListaDeReservas = { itens: [], total: 0, pagina: 1, porPagina: 10, porSituacao: { ativa: 0, cancelada: 0 } }
const filtros: FiltrosDeReservas = { situacao: "ativa", pagina: 1, porPagina: 10 }

function desenhar(a: AcoesDeReservas, extra: Partial<React.ComponentProps<typeof BookingsPanel>> = {}) {
  render(<BookingsPanel lista={lista} filtros={filtros} turnos={turnos} salas={salas} hoje="2026-04-10" acoes={a} {...extra} />)
}

function preencher(responsavel = "Ana Souza", vinculo = "Docente", participantes = "30") {
  fireEvent.change(screen.getByLabelText("Responsável"), { target: { value: responsavel } })
  fireEvent.change(screen.getByLabelText("Vínculo"), { target: { value: vinculo } })
  // A reserva nova abre sem número de participantes: quem reserva informa.
  fireEvent.change(screen.getByLabelText("Participantes"), { target: { value: participantes } })
}

describe("formulário de reserva: nova", () => {
  it("abre pelo botão e pergunta a prévia ao serviço com a sala, as faixas e a data", async () => {
    const a = acoes()
    desenhar(a)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    await waitFor(() => expect(a.previa).toHaveBeenCalled())
    // Sem número sugerido de participantes: a prévia confere só a sala e as datas até alguém informar.
    expect(a.previa).toHaveBeenLastCalledWith({ salaId: 1, faixaIds: [1, 2], quando: { repeticao: "uma_data", data: "2026-04-10" } })
  })

  it("abre já preenchida vinda de Salas livres: a sala pelo código, a data, o turno e as faixas", async () => {
    const a = acoes()
    desenhar(a, { prefill: { sala: "BPRI-1-02", data: "2026-04-15", turno: "Tarde", faixas: [1] } })
    await waitFor(() => expect(a.previa).toHaveBeenCalled())
    expect(a.previa).toHaveBeenLastCalledWith({ salaId: 2, faixaIds: [3], quando: { repeticao: "uma_data", data: "2026-04-15" } })
  })

  it("salva com os dados do responsável e a finalidade, e fecha", async () => {
    const a = acoes()
    desenhar(a)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    preencher()
    fireEvent.change(screen.getByLabelText("Contato"), { target: { value: "ramal 123" } })
    const salvar = screen.getByRole("button", { name: "Salvar reserva" }) as HTMLButtonElement
    await waitFor(() => expect(salvar.disabled).toBe(false))
    fireEvent.click(salvar)
    await waitFor(() => expect(a.registrar).toHaveBeenCalled())
    expect(a.registrar).toHaveBeenCalledWith({
      salaId: 1,
      faixaIds: [1, 2],
      quando: { repeticao: "uma_data", data: "2026-04-10" },
      retirar: [],
      outraSala: [],
      responsavelNome: "Ana Souza",
      responsavelVinculo: "Docente",
      responsavelContato: "ramal 123",
      finalidade: "aula_extra",
      participantesPrevistos: 30,
      confirmarCapacidade: false,
    })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("sem responsável, o serviço nem é chamado: a tela avisa", async () => {
    const a = acoes()
    desenhar(a)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    const salvar = screen.getByRole("button", { name: "Salvar reserva" }) as HTMLButtonElement
    await waitFor(() => expect(salvar.disabled).toBe(false))
    fireEvent.click(salvar)
    expect(await screen.findByText("Diga quem pediu a reserva: a pessoa ou o setor.")).toBeTruthy()
    expect(a.registrar).not.toHaveBeenCalled()
  })

  it("data com uso: retirar é o padrão, e dá para usar outra sala só nela", async () => {
    const p = previa([livre("2026-04-10"), { data: "2026-04-17", livre: false, conflitos: [], diaSemAula: null, outrasSalas: [{ id: 2, codigo: "BPRI-1-02", capacidade: 40 }] }])
    const a = acoes(p)
    desenhar(a)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    fireEvent.click(screen.getByRole("radio", { name: "Toda semana" }))
    fireEvent.change(screen.getByLabelText("Repetir no mesmo dia da semana até"), { target: { value: "2026-04-24" } })
    preencher()
    const escolha = await screen.findByRole("combobox", { name: "17/04/2026" })
    fireEvent.click(escolha)
    fireEvent.click(screen.getByRole("option", { name: /BPRI-1-02/ }))
    fireEvent.click(screen.getByRole("button", { name: "Salvar reserva" }))
    await waitFor(() => expect(a.registrar).toHaveBeenCalled())
    expect(a.registrar).toHaveBeenCalledWith(expect.objectContaining({ retirar: [], outraSala: [{ data: "2026-04-17", salaId: 2 }] }))
  })

  it("a outra sala escolhida para uma data, menor que os participantes, também pede a confirmação (RN39)", async () => {
    const p = previa([livre("2026-04-10"), { data: "2026-04-17", livre: false, conflitos: [], diaSemAula: null, outrasSalas: [{ id: 2, codigo: "BPRI-1-02", capacidade: 20 }] }])
    const a = acoes(p)
    desenhar(a)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    fireEvent.click(screen.getByRole("radio", { name: "Toda semana" }))
    fireEvent.change(screen.getByLabelText("Repetir no mesmo dia da semana até"), { target: { value: "2026-04-24" } })
    preencher()
    fireEvent.click(await screen.findByRole("combobox", { name: "17/04/2026" }))
    fireEvent.click(screen.getByRole("option", { name: /BPRI-1-02/ }))
    await screen.findByText(/passam da capacidade da outra sala/)
    const salvar = screen.getByRole("button", { name: "Salvar reserva" }) as HTMLButtonElement
    expect(salvar.disabled).toBe(true)
    fireEvent.click(screen.getByRole("checkbox", { name: /Confirmo/ }))
    fireEvent.click(salvar)
    await waitFor(() => expect(a.registrar).toHaveBeenCalledWith(expect.objectContaining({ confirmarCapacidade: true, outraSala: [{ data: "2026-04-17", salaId: 2 }] })))
  })

  it("acima da capacidade só salva depois de confirmar (RN39)", async () => {
    const a = acoes(previa([livre("2026-04-10")], { precisaConfirmar: true, capacidade: { participantes: 30, capacidade: 20, situacao: "acima" } }))
    desenhar(a)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    preencher()
    const salvar = screen.getByRole("button", { name: "Salvar reserva" }) as HTMLButtonElement
    await screen.findByText(/passam da capacidade/)
    expect(salvar.disabled).toBe(true)
    fireEvent.click(screen.getByRole("checkbox", { name: /Confirmo/ }))
    expect(salvar.disabled).toBe(false)
    fireEvent.click(salvar)
    await waitFor(() => expect(a.registrar).toHaveBeenCalledWith(expect.objectContaining({ confirmarCapacidade: true })))
  })

  it("a recusa da prévia aparece e impede salvar", async () => {
    const a = acoes()
    a.previa = vi.fn(async () => ({ ok: false as const, motivo: "A data não está no semestre." }))
    desenhar(a)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    expect(await screen.findByText("A data não está no semestre.")).toBeTruthy()
    expect((screen.getByRole("button", { name: "Salvar reserva" }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("a recusa ao gravar fica no diálogo", async () => {
    const a = acoes()
    a.registrar = vi.fn(async () => ({ ok: false as const, motivo: "A sala ganhou uso depois da prévia." }))
    desenhar(a)
    fireEvent.click(screen.getByRole("button", { name: "Nova reserva" }))
    preencher()
    const salvar = screen.getByRole("button", { name: "Salvar reserva" }) as HTMLButtonElement
    await waitFor(() => expect(salvar.disabled).toBe(false))
    fireEvent.click(salvar)
    expect(await screen.findByText("A sala ganhou uso depois da prévia.")).toBeTruthy()
    expect(screen.getByRole("dialog")).toBeTruthy()
  })
})

describe("formulário de reserva: alterar", () => {
  const detalhada: disponibilidade.ReservaDetalhada = {
    id: 5,
    data: "2026-04-15",
    sala: { id: 1, codigo: "BPRI-1-01" },
    faixas: [faixaDe(1)],
    responsavel: { nome: "Ana Souza", vinculo: "Docente", contato: null },
    finalidade: "evento",
    participantesPrevistos: 25,
    acimaDaCapacidadeConfirmada: false,
    situacao: "ativa",
    cancelamento: null,
    serie: { id: 9, tipo: "toda_semana", rotulo: "Toda quarta" },
    autorizacaoAnexada: false,
    podeMudar: true,
    capacidade: 40,
    defeitos: [],
    registradaEm: "2026-04-01T10:00:00Z",
    outrasDatasDaSerie: [],
  }

  it("abre com os dados da reserva e altera só esta data", async () => {
    const a = acoes(previa([livre("2026-04-15")]))
    desenhar(a, { editar: detalhada })
    expect((screen.getByLabelText("Responsável") as HTMLInputElement).value).toBe("Ana Souza")
    await waitFor(() => expect(a.previaDaAlteracao).toHaveBeenCalled())
    expect(a.previaDaAlteracao).toHaveBeenLastCalledWith({ escopo: "data", id: 5, salaId: 1, data: "2026-04-15", faixaIds: [1], participantesPrevistos: 25 })
    const salvar = screen.getByRole("button", { name: "Salvar alteração" }) as HTMLButtonElement
    await waitFor(() => expect(salvar.disabled).toBe(false))
    fireEvent.click(salvar)
    await waitFor(() => expect(a.alterar).toHaveBeenCalled())
    expect(a.alterar).toHaveBeenCalledWith(expect.objectContaining({ escopo: "data", id: 5, salaId: 1, data: "2026-04-15", responsavelNome: "Ana Souza", participantesPrevistos: 25 }))
  })

  it("na série, dá para alterar as datas de hoje em diante (sem a data)", async () => {
    const a = acoes(previa([livre("2026-04-15"), livre("2026-04-22")]))
    desenhar(a, { editar: detalhada })
    fireEvent.click(screen.getByRole("radio", { name: /Esta e as seguintes da série/ }))
    await waitFor(() => expect(a.previaDaAlteracao).toHaveBeenLastCalledWith({ escopo: "serie", id: 5, salaId: 1, faixaIds: [1], participantesPrevistos: 25 }))
    fireEvent.click(screen.getByRole("button", { name: "Salvar alteração" }))
    await waitFor(() => expect(a.alterar).toHaveBeenCalledWith(expect.objectContaining({ escopo: "serie", id: 5 })))
    expect(vi.mocked(a.alterar).mock.calls[0][0]).not.toHaveProperty("data")
  })

  it("alterar não oferece repetição de datas", () => {
    desenhar(acoes(), { editar: detalhada })
    expect(screen.queryByRole("radio", { name: "Toda semana" })).toBeNull()
  })
})
