import type { disponibilidade } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/salas/agenda",
}))

import type { AcoesDaAgenda } from "./acoes"
import type { FiltrosDaAgenda } from "./agenda-filters"
import { SchedulePanel } from "./agenda-panel"

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  cleanup()
  replace.mockClear()
})

const f = (id: number, ordem: number, inicio: string, fim: string, turnoId = 1, turno = "Manhã") => ({ id, ordem, turnoId, turno, inicio, fim })
const manha = { id: 1, nome: "Manhã", faixas: [f(11, 1, "07:00", "07:50"), f(12, 2, "07:50", "08:40")] }
const tarde = { id: 2, nome: "Tarde", faixas: [f(21, 1, "13:00", "13:50", 2, "Tarde")] }
const turmaA = { id: 7, nome: "912C" }
const sala = (id: number, codigo: string, capacidade: number | null = 40): disponibilidade.SalaDaAgenda => ({ id, codigo, bloco: { id: 1, sigla: "BPRI" }, tipo: "convencional", capacidade, defeitos: [] })

const agenda = (extra: Partial<disponibilidade.AgendaDoDia> = {}): disponibilidade.AgendaDoDia => ({
  data: "2026-04-15",
  diaDaSemana: 3,
  semestre: { id: 1, codigo: "2026.1" },
  diaSemAula: null,
  soConsulta: false,
  turnos: [manha],
  salas: [
    {
      sala: sala(1, "BPRI-1-01"),
      celulas: [
        { faixaId: 11, usos: [{ tipo: "aula", aulaId: 5, turma: turmaA, disciplina: "Física", origem: "turma" as never }], livrePor: [] },
        { faixaId: 12, usos: [], livrePor: [] },
      ],
    },
    { sala: sala(2, "BPRI-1-02", null), celulas: [{ faixaId: 11, usos: [], livrePor: [] }, { faixaId: 12, usos: [], livrePor: [] }] },
  ],
  ...extra,
})

const eventos = (extra: Partial<disponibilidade.EventualidadesDoPeriodo> = {}): disponibilidade.EventualidadesDoPeriodo => ({ diasSemAula: [], indisponibilidades: [], eventualidades: [], reservas: [], ...extra })

const evento = (id: number, extra: Partial<disponibilidade.EventualidadeDaLista> = {}): disponibilidade.EventualidadeDaLista => ({
  id,
  tipo: "aula_nao_ocorre",
  situacao: "ativa",
  motivo: "Capacitação",
  data: "2026-04-15",
  turma: turmaA,
  turno: { id: 1, nome: "Manhã" },
  disciplina: "Física",
  faixas: [f(11, 1, "07:00", "07:50")],
  salaLiberada: { id: 1, codigo: "BPRI-1-01" },
  salaDestino: null,
  dataDestino: null,
  faixasDestino: [],
  semOcorrencia: false,
  registrada: { em: "2026-04-01T10:00:00Z", por: "Maria" },
  desfeita: null,
  podeDesfazer: true,
  ...extra,
})

function acoes(): AcoesDaAgenda {
  return {
    registrar: vi.fn(async () => ({ ok: true as const, dados: evento(1) })),
    previaDoDesfazer: vi.fn(async () => ({ ok: true as const, dados: { eventualidade: evento(1), voltam: [], conflitos: [], precisaConfirmar: false, aviso: null } })),
    desfazer: vi.fn(async () => ({ ok: true as const, dados: evento(1) })),
    salasLivres: vi.fn(async () => ({ ok: true as const, dados: { datas: [], diasSemAula: [], faixas: [], salas: [{ sala: sala(2, "BPRI-1-02"), cabe: null, motivos: ["livre" as const] }] } })),
  }
}

const base = {
  filtros: { modo: "dia", data: "2026-04-15", turnoId: 1 } as FiltrosDaAgenda & { data: string },
  dia: agenda() as disponibilidade.AgendaDoDia | null,
  semana: null as disponibilidade.AgendaDoDia[] | null,
  eventos: eventos() as disponibilidade.EventualidadesDoPeriodo | null,
  erro: undefined as string | undefined,
  turnos: [manha, tarde],
  blocos: [{ id: 1, sigla: "BPRI", nome: "Bloco Principal" }],
  turmas: [{ id: 7, nome: "912C", turnoId: 1 }],
  salas: [{ id: 1, codigo: "BPRI-1-01" }, { id: 2, codigo: "BPRI-1-02" }] as { id: number; codigo: string }[] | null,
  hoje: "2026-04-10",
}

function desenhar(extra: Partial<typeof base & { a: AcoesDaAgenda }> = {}) {
  const { a = acoes(), ...resto } = extra
  render(<SchedulePanel {...base} {...resto} acoes={a} />)
  return a
}

describe("SchedulePanel: dia", () => {
  it("mostra cada sala por faixa, como o serviço devolveu", () => {
    desenhar()
    expect(screen.getByText("BPRI-1-01")).toBeTruthy()
    expect(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "BPRI-1-01, 2ª aula: Livre" })).toBeTruthy()
    expect(screen.getByText("? cad.")).toBeTruthy()
  })

  it("dia sem aula avisa e as faixas livres aparecem como dia sem aula", () => {
    desenhar({ dia: agenda({ diaSemAula: "Feriado" }) })
    expect(screen.getByText(/é dia sem aula/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "BPRI-1-01, 2ª aula: Dia sem aula, Feriado" })).toBeTruthy()
  })

  it("data passada: só consulta", () => {
    desenhar({ dia: agenda({ soConsulta: true }) })
    expect(screen.getByText("Data passada: só consulta.")).toBeTruthy()
  })

  it("sem sala com esses filtros, diz isso", () => {
    desenhar({ dia: agenda({ salas: [] }) })
    expect(screen.getByText(/Nenhuma sala com esses filtros/)).toBeTruthy()
  })

  it("a recusa de ler a agenda aparece", () => {
    desenhar({ dia: null, erro: "Sem permissão." })
    expect(screen.getByText("Sem permissão.")).toBeTruthy()
  })
})

describe("SchedulePanel: navegação na URL", () => {
  it("o turno, a data e a visão reescrevem a URL", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Tarde" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/agenda?data=2026-04-15&turno=2", { scroll: false })
    fireEvent.click(screen.getByRole("button", { name: "Próximo" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/agenda?data=2026-04-16&turno=1", { scroll: false })
    fireEvent.click(screen.getByRole("button", { name: "Semana da sala" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/agenda?modo=semana&data=2026-04-15&turno=1", { scroll: false })
  })

  it("o botão Hoje volta ao dia de hoje", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Hoje" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/agenda?data=2026-04-10&turno=1", { scroll: false })
  })
})

describe("SchedulePanel: semana da sala", () => {
  it("mostra as faixas de cada turno nos cinco dias", () => {
    const dias = ["2026-04-13", "2026-04-14", "2026-04-15", "2026-04-16", "2026-04-17"].map((d) =>
      agenda({ data: d, turnos: [manha, tarde], salas: [{ sala: sala(1, "BPRI-1-01"), celulas: [{ faixaId: 11, usos: [], livrePor: [] }, { faixaId: 12, usos: [], livrePor: [] }, { faixaId: 21, usos: [], livrePor: [] }] }] }),
    )
    desenhar({ filtros: { modo: "semana", data: "2026-04-15", salaId: 1 }, semana: dias, dia: null })
    expect(screen.getAllByRole("button", { name: /BPRI-1-01, 1ª aula: Livre/ })).toHaveLength(10)
    expect(screen.getByText("tar · 1ª")).toBeTruthy()
  })
})

describe("SchedulePanel: eventualidades da lista", () => {
  it("lista as do período, com o motivo, e desfaz com a prévia", async () => {
    const a = desenhar({ eventos: eventos({ eventualidades: [evento(1)] }) })
    expect(screen.getByText(/Capacitação/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }))
    await waitFor(() => expect(a.previaDoDesfazer).toHaveBeenCalledWith(1))
    fireEvent.click(await screen.findByRole("button", { name: "Desfazer eventualidade" }))
    await waitFor(() => expect(a.desfazer).toHaveBeenCalledWith({ id: 1, conflitosVistos: [] }))
  })

  it("com uso nas faixas que a aula volta a ocupar, mostra o aviso e manda os conflitos vistos (RN40)", async () => {
    const a = acoes()
    a.previaDoDesfazer = vi.fn(async () => ({
      ok: true as const,
      dados: {
        eventualidade: evento(1),
        voltam: [],
        conflitos: [{ faixa: f(11, 1, "07:00", "07:50"), tipo: "reserva" as const, referenciaId: 3, descricao: "Reserva: Evento (Ana)", sala: { id: 1, codigo: "BPRI-1-01" } }],
        precisaConfirmar: true,
        aviso: "A sala já tem uma reserva nessa faixa.",
      },
    }))
    desenhar({ a, eventos: eventos({ eventualidades: [evento(1)] }) })
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }))
    expect(await screen.findByText("A sala já tem uma reserva nessa faixa.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Desfazer eventualidade" }))
    await waitFor(() => expect(a.desfazer).toHaveBeenCalledWith({ id: 1, conflitosVistos: [{ tipo: "reserva", referenciaId: 3, salaId: 1, faixaId: 11 }] }))
  })

  it("a desfeita não oferece desfazer", () => {
    desenhar({ eventos: eventos({ eventualidades: [evento(1, { situacao: "desfeita", podeDesfazer: false })] }) })
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull()
  })

  it("sem eventualidade, diz que a agenda segue o horário", () => {
    desenhar()
    expect(screen.getByText(/Nenhuma eventualidade/)).toBeTruthy()
  })
})

describe("OccurrenceDialog", () => {
  it("clicar na aula abre a ocorrência e registra que a aula não vai ocorrer, só nesta faixa", async () => {
    const a = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    expect(within(screen.getByRole("dialog")).getByText("912C")).toBeTruthy()
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Capacitação" } })
    fireEvent.click(screen.getByRole("button", { name: "Registrar eventualidade" }))
    await waitFor(() => expect(a.registrar).toHaveBeenCalledWith({ tipo: "aula_nao_ocorre", aulaId: 5, data: "2026-04-15", faixaIds: [11], motivo: "Capacitação" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("a turma fora vale o turno inteiro", async () => {
    const a = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    fireEvent.click(screen.getByRole("radio", { name: "A turma estará fora da sala o turno todo" }))
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Visita" } })
    fireEvent.click(screen.getByRole("button", { name: "Registrar eventualidade" }))
    await waitFor(() => expect(a.registrar).toHaveBeenCalledWith({ tipo: "turma_fora", turmaId: 7, data: "2026-04-15", turnoId: 1, motivo: "Visita" }))
  })

  it("a troca de sala busca as salas livres no serviço e registra com a escolhida", async () => {
    const a = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    fireEvent.click(screen.getByRole("radio", { name: "A aula vai para outra sala só nesta data" }))
    await waitFor(() => expect(a.salasLivres).toHaveBeenCalledWith({ data: "2026-04-15", faixaIds: [11] }))
    fireEvent.click(screen.getByRole("combobox", { name: "Sala que recebe a aula" }))
    fireEvent.click(await screen.findByRole("option", { name: "BPRI-1-02" }))
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Projetor quebrado" } })
    fireEvent.click(screen.getByRole("button", { name: "Registrar eventualidade" }))
    await waitFor(() => expect(a.registrar).toHaveBeenCalledWith({ tipo: "troca_na_data", aulaId: 5, data: "2026-04-15", faixaIds: [11], salaId: 2, motivo: "Projetor quebrado" }))
  })

  it("o remanejamento escolhe nova data, turno, faixa e sala livre", async () => {
    const a = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    fireEvent.click(screen.getByRole("radio", { name: "A aula muda de data ou faixa de horário" }))
    fireEvent.change(screen.getByLabelText("Nova data"), { target: { value: "2026-04-22" } })
    await waitFor(() => expect(a.salasLivres).toHaveBeenLastCalledWith({ data: "2026-04-22", faixaIds: [11] }))
    fireEvent.click(screen.getByRole("combobox", { name: "Sala no destino" }))
    fireEvent.click(await screen.findByRole("option", { name: "BPRI-1-02" }))
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Feriado" } })
    fireEvent.click(screen.getByRole("button", { name: "Registrar eventualidade" }))
    await waitFor(() =>
      expect(a.registrar).toHaveBeenCalledWith({ tipo: "remanejamento", aulaId: 5, data: "2026-04-15", faixaIds: [11], dataDestino: "2026-04-22", faixaDestinoIds: [11], salaId: 2, motivo: "Feriado" }),
    )
  })

  it("sem motivo, a tela avisa e o serviço nem é chamado", async () => {
    const a = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    fireEvent.click(screen.getByRole("button", { name: "Registrar eventualidade" }))
    expect(await screen.findByText(/Diga o motivo/)).toBeTruthy()
    expect(a.registrar).not.toHaveBeenCalled()
  })

  it("a recusa do serviço fica no diálogo", async () => {
    const a = acoes()
    a.registrar = vi.fn(async () => ({ ok: false as const, motivo: "A ocorrência já tem eventualidade." }))
    desenhar({ a })
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "x" } })
    fireEvent.click(screen.getByRole("button", { name: "Registrar eventualidade" }))
    expect(await screen.findByText("A ocorrência já tem eventualidade.")).toBeTruthy()
    expect(screen.getByRole("dialog")).toBeTruthy()
  })

  it("faixa livre leva à reserva já preenchida; data passada não registra nada", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 2ª aula: Livre" }))
    expect(screen.getByRole("link", { name: "Reservar esta faixa" }).getAttribute("href")).toBe("/salas/reservas?nova=1&sala=BPRI-1-01&data=2026-04-15&turno=Manh%C3%A3&faixas=2")
    cleanup()
    desenhar({ dia: agenda({ soConsulta: true }) })
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    expect(screen.queryByRole("button", { name: "Registrar eventualidade" })).toBeNull()
  })

  it("faixa com reserva oferece alterar a reserva", () => {
    const dia = agenda({
      salas: [{ sala: sala(1, "BPRI-1-01"), celulas: [{ faixaId: 11, usos: [{ tipo: "reserva", reservaId: 3, finalidade: "evento", responsavel: "Ana", participantesPrevistos: 10 }], livrePor: [] }, { faixaId: 12, usos: [], livrePor: [] }] }],
    })
    desenhar({ dia })
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: Evento, Ana" }))
    expect(screen.getByRole("link", { name: "Alterar reserva" }).getAttribute("href")).toBe("/salas/reservas?reserva=3")
  })
})
