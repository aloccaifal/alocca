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
        { faixaId: 11, usos: [{ tipo: "aula", aulaId: 5, turma: turmaA, disciplina: "Física", origem: "horario_oficial" as const }], livrePor: [] },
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
  salas: [{ id: 1, codigo: "BPRI-1-01" }, { id: 2, codigo: "BPRI-1-02" }] as { id: number; codigo: string; bloco?: { id: number; sigla: string; nome: string } }[] | null,
  hoje: "2026-04-10",
  exportarGrade: undefined as React.ComponentProps<typeof SchedulePanel>["exportarGrade"],
  aviso: undefined as string | undefined,
}

function desenhar(extra: Partial<typeof base & { a: AcoesDaAgenda }> = {}) {
  const { a = acoes(), ...resto } = extra
  render(<SchedulePanel {...base} {...resto} acoes={a} />)
  return a
}

describe("SchedulePanel: fora do semestre de trabalho", () => {
  it("mostra o aviso da página quando hoje cai fora do semestre", () => {
    desenhar({ aviso: "O semestre de trabalho 2026.1 terminou em 10/07/2026: a tela mostra o último dia dele." })
    expect(screen.getByText(/terminou em 10\/07\/2026/)).toBeTruthy()
  })
})

describe("SchedulePanel: dia", () => {
  it("mostra cada sala por faixa, como o serviço devolveu", () => {
    desenhar()
    expect(screen.getByText("BPRI-1-01")).toBeTruthy()
    expect(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "BPRI-1-01, 2ª aula: Livre" })).toBeTruthy()
    expect(screen.getByText("? cad.")).toBeTruthy()
  })

  it("RF014: a sala com item com defeito na última vistoria mostra o defeito na grade; a sem defeito, não", () => {
    const comDefeito = { ...sala(1, "BPRI-1-01"), defeitos: ["Ar-condicionado", "Projetor"] }
    const dia = agenda()
    desenhar({ dia: { ...dia, salas: [{ ...dia.salas[0], sala: comDefeito }, dia.salas[1]] } })
    const linhaComDefeito = screen.getByText("BPRI-1-01").closest("tr") as HTMLElement
    expect(within(linhaComDefeito).getByText("Ar-condicionado, Projetor com defeito")).toBeTruthy()
    const linhaSemDefeito = screen.getByText("BPRI-1-02").closest("tr") as HTMLElement
    expect(within(linhaSemDefeito).queryByText(/com defeito/)).toBeNull()
  })

  it("dia sem aula avisa e as faixas livres aparecem como dia sem aula", () => {
    desenhar({ dia: agenda({ diaSemAula: "Feriado" }) })
    expect(screen.getByText(/é dia sem aula/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "BPRI-1-01, 2ª aula: Dia sem aula, Feriado" })).toBeTruthy()
  })

  it("dia sem aula não diz que as salas ficam livres: a grade mostra o que está ocupado", () => {
    desenhar({ dia: agenda({ diaSemAula: "Feriado" }) })
    expect(screen.queryByText(/ficam livres/)).toBeNull()
    expect(screen.getByText(/Não há aula regular/)).toBeTruthy()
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

  it("com a exportação disponível, a semana oferece exportar a grade da sala", () => {
    const dias = ["2026-04-13", "2026-04-14", "2026-04-15", "2026-04-16", "2026-04-17"].map((d) =>
      agenda({ data: d, salas: [{ sala: sala(1, "BPRI-1-01"), celulas: [{ faixaId: 11, usos: [], livrePor: [] }] }] }),
    )
    const bloco = { id: 1, sigla: "BPRI", nome: "Bloco Principal" }
    desenhar({
      filtros: { modo: "semana", data: "2026-04-15", salaId: 1 },
      semana: dias,
      dia: null,
      salas: [{ id: 1, codigo: "BPRI-1-01", bloco }, { id: 2, codigo: "BPRI-1-02", bloco }],
      exportarGrade: { semestre: "2026.1" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Exportar grade semanal" }))
    expect(screen.getByRole("radio", { name: "Só a BPRI-1-01" })).toBeTruthy()
  })

  it("RF014: a semana da sala mostra o item com defeito na última vistoria", () => {
    const comDefeito = { ...sala(7, "BPRI-1-07", 30), defeitos: ["Ar-condicionado"] }
    const dias = ["2026-04-13", "2026-04-14", "2026-04-15", "2026-04-16", "2026-04-17"].map((d) =>
      agenda({ data: d, salas: [{ sala: comDefeito, celulas: [{ faixaId: 11, usos: [], livrePor: [] }] }] }),
    )
    desenhar({ filtros: { modo: "semana", data: "2026-04-15", salaId: 7 }, semana: dias, dia: null })
    expect(screen.getByText("Ar-condicionado com defeito")).toBeTruthy()
  })

  it("RF068: a BPRI-1-03 com a 921C à tarde mostra 'Turma em laboratório', separada de Educação Física, e a aula na cor do turno", () => {
    const turma921 = { id: 9, nome: "921C" }
    const tarde2 = { id: 2, nome: "Tarde", faixas: [f(21, 1, "13:00", "13:50", 2, "Tarde"), f(22, 2, "13:50", "14:40", 2, "Tarde")] }
    const naSemana: Record<string, disponibilidade.CelulaDaAgenda[]> = {
      "2026-04-13": [
        { faixaId: 21, usos: [{ tipo: "aula", aulaId: 1, turma: turma921, disciplina: "Português", origem: "sala_referencia" }], livrePor: [] },
        { faixaId: 22, usos: [], livrePor: [{ tipo: "aula_vaga", turma: turma921 }] },
      ],
      "2026-04-14": [
        { faixaId: 21, usos: [], livrePor: [{ tipo: "turma_fora_da_sala", turma: turma921, disciplina: "Banco de Dados", motivo: "laboratorio", sala: "BINF-1-04" }] },
        { faixaId: 22, usos: [], livrePor: [{ tipo: "turma_fora_da_sala", turma: turma921, disciplina: "Banco de Dados", motivo: "laboratorio", sala: "BINF-1-04" }] },
      ],
    }
    const dias = ["2026-04-13", "2026-04-14", "2026-04-15", "2026-04-16", "2026-04-17"].map((d) =>
      agenda({
        data: d,
        turnos: [tarde2],
        salas: [
          {
            sala: sala(3, "BPRI-1-03"),
            celulas: naSemana[d] ?? [
              { faixaId: 21, usos: [], livrePor: [{ tipo: "turma_fora_da_sala", turma: turma921, disciplina: "Educação Física", motivo: "disciplina_fora_da_sala", sala: null }] },
              { faixaId: 22, usos: [], livrePor: [] },
            ],
          },
        ],
      }),
    )
    desenhar({ filtros: { modo: "semana", data: "2026-04-15", salaId: 3 }, semana: dias, dia: null, salas: [{ id: 3, codigo: "BPRI-1-03" }] })
    const laboratorio = screen.getAllByRole("button", { name: "BPRI-1-03, 1ª aula: Turma em laboratório, 921C · Banco de Dados" })
    expect(laboratorio).toHaveLength(1)
    expect(screen.getByRole("button", { name: "BPRI-1-03, 2ª aula: Turma em laboratório, 921C · Banco de Dados" })).toBeTruthy()
    // Educação Física é fora da sala, mas não é laboratório: outro texto e outra cor.
    const educacaoFisica = screen.getAllByRole("button", { name: "BPRI-1-03, 1ª aula: Educação Física, 921C · fora da sala" })
    expect(educacaoFisica).toHaveLength(3)
    expect(educacaoFisica[0].className).not.toBe(laboratorio[0].className)
    expect(screen.getByRole("button", { name: "BPRI-1-03, 2ª aula: Aula vaga, 921C" })).toBeTruthy()
    // A aula da tarde tem a cor da tarde.
    expect(screen.getByRole("button", { name: "BPRI-1-03, 1ª aula: 921C, Português" }).className).toContain("bg-grade-tarde")
    // A legenda nomeia cada tipo de uso.
    const legenda = screen.getByText("Aula (cor do turno)").parentElement!
    for (const rotulo of ["Turma em laboratório", "Educação Física ou Arte", "Aula vaga", "Uso fixo", "Reserva"]) expect(within(legenda).getByText(rotulo)).toBeTruthy()
  })

  it("na visão do dia, não há grade semanal para exportar", () => {
    desenhar({ exportarGrade: { semestre: "2026.1" } })
    expect(screen.queryByRole("button", { name: "Exportar grade semanal" })).toBeNull()
  })
})

describe("SchedulePanel: semana que não é igual em todos os dias", () => {
  const celulas = (...ids: number[]) => ids.map((faixaId) => ({ faixaId, usos: [], livrePor: [] }))
  const dia = (data: string, turnos: disponibilidade.AgendaDoDia["turnos"], faixas: number[], extra: Partial<disponibilidade.AgendaDoDia> = {}) =>
    agenda({ data, turnos, salas: [{ sala: sala(1, "BPRI-1-01"), celulas: celulas(...faixas) }], ...extra })
  const manhaNova = { id: 3, nome: "Manhã", faixas: [f(31, 1, "07:00", "07:50", 3), f(32, 2, "07:50", "08:40", 3)] }
  const filtros = { modo: "semana", data: "2026-04-15", salaId: 1 } as FiltrosDaAgenda & { data: string }

  it("a semana que cruza o semestre usa as faixas de cada dia, e não as da segunda", () => {
    const semana = [
      dia("2026-04-13", [manha], [11, 12]),
      ...["2026-04-14", "2026-04-15", "2026-04-16", "2026-04-17"].map((d) => dia(d, [manhaNova], [31, 32])),
    ]
    desenhar({ filtros, semana, dia: null })
    expect(screen.getAllByRole("button", { name: /BPRI-1-01, 1ª aula: Livre/ })).toHaveLength(5)
    expect(screen.getAllByRole("button", { name: /BPRI-1-01, 2ª aula: Livre/ })).toHaveLength(5)
  })

  it("segunda fora do semestre (sem turnos) não apaga a grade da semana", () => {
    const semana = [dia("2026-04-13", [], []), ...["2026-04-14", "2026-04-15", "2026-04-16", "2026-04-17"].map((d) => dia(d, [manha], [11, 12]))]
    desenhar({ filtros, semana, dia: null })
    expect(screen.getAllByRole("button", { name: /BPRI-1-01, 1ª aula: Livre/ })).toHaveLength(4)
  })

  it("semana com só alguns dias passados não avisa que é só consulta", () => {
    const semana = ["2026-04-13", "2026-04-14", "2026-04-15", "2026-04-16", "2026-04-17"].map((d, i) => dia(d, [manha], [11, 12], { soConsulta: i < 2 }))
    desenhar({ filtros, semana, dia: null, hoje: "2026-04-15" })
    expect(screen.queryByText("Data passada: só consulta.")).toBeNull()
  })

  it("semana toda passada avisa que é só consulta", () => {
    const semana = ["2026-04-13", "2026-04-14", "2026-04-15", "2026-04-16", "2026-04-17"].map((d) => dia(d, [manha], [11, 12], { soConsulta: true }))
    desenhar({ filtros, semana, dia: null, hoje: "2026-05-15" })
    expect(screen.getByText("Data passada: só consulta.")).toBeTruthy()
  })

  it("o título da semana nomeia a sala da grade, não a primeira da lista", () => {
    const semana = ["2026-04-13", "2026-04-14", "2026-04-15", "2026-04-16", "2026-04-17"].map((d) =>
      agenda({ data: d, salas: [{ sala: sala(9, "BINF-2-09"), celulas: celulas(11, 12) }] }),
    )
    desenhar({ filtros: { ...filtros, salaId: 9 }, semana, dia: null })
    expect(screen.getByText(/Semana de .* · BINF-2-09/)).toBeTruthy()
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

  it("se um uso novo apareceu e o desfazer foi recusado, confere de novo e só confirma com os usos novos à vista", async () => {
    const a = acoes()
    const conflito = { faixa: f(11, 1, "07:00", "07:50"), tipo: "reserva" as const, referenciaId: 3, descricao: "Reserva: Evento (Ana)", sala: { id: 1, codigo: "BPRI-1-01" } }
    const previa = (conflitos: (typeof conflito)[]) => ({ ok: true as const, dados: { eventualidade: evento(1), voltam: [], conflitos, precisaConfirmar: conflitos.length > 0, aviso: conflitos.length ? "A sala já tem uso." : null } })
    a.previaDoDesfazer = vi.fn().mockResolvedValueOnce(previa([])).mockResolvedValueOnce(previa([conflito]))
    a.desfazer = vi.fn().mockResolvedValueOnce({ ok: false as const, motivo: "Há uso novo na sala.", regra: "RN40" }).mockResolvedValue({ ok: true as const, dados: evento(1) })
    desenhar({ a, eventos: eventos({ eventualidades: [evento(1)] }) })
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }))
    fireEvent.click(await screen.findByRole("button", { name: "Desfazer eventualidade" }))
    await waitFor(() => expect(a.previaDoDesfazer).toHaveBeenCalledTimes(2))
    expect(await screen.findByText(/Reserva: Evento \(Ana\)/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Desfazer eventualidade" }))
    await waitFor(() => expect(a.desfazer).toHaveBeenLastCalledWith({ id: 1, conflitosVistos: [{ tipo: "reserva", referenciaId: 3, salaId: 1, faixaId: 11 }] }))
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

  it("RF120: troca de sala em faixas seguidas da mesma aula, só nesta data, com as salas livres em todas elas", async () => {
    // A Física da 912C ocupa a 1ª, a 2ª e a 3ª aulas da BPRI-1-01.
    const manhaDe3 = { ...manha, faixas: [...manha.faixas, f(13, 3, "08:40", "09:30")] }
    const fisica = { tipo: "aula" as const, aulaId: 5, turma: turmaA, disciplina: "Física", origem: "horario_oficial" as const }
    const dia = agenda({
      turnos: [manhaDe3],
      salas: [
        { sala: sala(1, "BPRI-1-01"), celulas: [11, 12, 13].map((faixaId) => ({ faixaId, usos: [fisica], livrePor: [] })) },
        { sala: sala(2, "BPRI-1-02"), celulas: [11, 12, 13].map((faixaId) => ({ faixaId, usos: [], livrePor: [] })) },
      ],
    })
    const a = desenhar({ dia, turnos: [manhaDe3, tarde] })
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    fireEvent.click(screen.getByRole("radio", { name: "A aula vai para outra sala só nesta data" }))
    await waitFor(() => expect(a.salasLivres).toHaveBeenCalledWith({ data: "2026-04-15", faixaIds: [11] }))

    // Só a faixa seguida entra: a 3ª espera a 2ª.
    const faixa = (nome: string) => screen.getByRole("checkbox", { name: nome })
    expect(faixa("1ª aula (07:00)").getAttribute("aria-checked")).toBe("true")
    expect(faixa("3ª aula (08:40)").hasAttribute("disabled")).toBe(true)
    fireEvent.click(faixa("2ª aula (07:50)"))
    expect(faixa("3ª aula (08:40)").hasAttribute("disabled")).toBe(false)
    // Desmarcar o meio deixaria a troca partida: só as pontas saem.
    expect(faixa("1ª aula (07:00)").hasAttribute("disabled")).toBe(false)
    fireEvent.click(faixa("3ª aula (08:40)"))
    expect(faixa("2ª aula (07:50)").hasAttribute("disabled")).toBe(true)
    fireEvent.click(faixa("3ª aula (08:40)"))

    // As salas livres são as livres nas duas faixas, e o registro leva as duas.
    await waitFor(() => expect(a.salasLivres).toHaveBeenLastCalledWith({ data: "2026-04-15", faixaIds: [11, 12] }))
    expect(screen.getByText(/vale só nas 1ª e 2ª aulas de 15\/04\/2026/)).toBeTruthy()
    fireEvent.click(screen.getByRole("combobox", { name: "Sala que recebe a aula" }))
    fireEvent.click(await screen.findByRole("option", { name: "BPRI-1-02" }))
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Ar-condicionado em manutenção" } })
    fireEvent.click(screen.getByRole("button", { name: "Registrar eventualidade" }))
    await waitFor(() =>
      expect(a.registrar).toHaveBeenCalledWith({ tipo: "troca_na_data", aulaId: 5, data: "2026-04-15", faixaIds: [11, 12], salaId: 2, motivo: "Ar-condicionado em manutenção" }),
    )
  })

  it("RF048, RF120: a sala com uso numa das faixas volta recusada pelo serviço (RN31), no diálogo, dizendo qual é o uso", async () => {
    const fisica = { tipo: "aula" as const, aulaId: 5, turma: turmaA, disciplina: "Física", origem: "horario_oficial" as const }
    const dia = agenda({
      salas: [
        { sala: sala(1, "BPRI-1-01"), celulas: [11, 12].map((faixaId) => ({ faixaId, usos: [fisica], livrePor: [] })) },
        { sala: sala(2, "BPRI-1-02"), celulas: [11, 12].map((faixaId) => ({ faixaId, usos: [], livrePor: [] })) },
      ],
    })
    const a = acoes()
    const motivo = "A BPRI-1-02 já tem uso em 15/04/2026 nessa faixa de horário (RN31): Reserva: Evento (Coordenação de Turismo), em 15/04/2026, 1ª aula da manhã. Escolha outra sala."
    a.registrar = vi.fn(async () => ({ ok: false as const, motivo, regra: "RN31" }))
    desenhar({ dia, a })
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 2ª aula: 912C, Física" }))
    fireEvent.click(screen.getByRole("radio", { name: "A aula vai para outra sala só nesta data" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "1ª aula (07:00)" }))
    await waitFor(() => expect(a.salasLivres).toHaveBeenLastCalledWith({ data: "2026-04-15", faixaIds: [11, 12] }))
    fireEvent.click(screen.getByRole("combobox", { name: "Sala que recebe a aula" }))
    fireEvent.click(await screen.findByRole("option", { name: "BPRI-1-02" }))
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "x" } })
    fireEvent.click(screen.getByRole("button", { name: "Registrar eventualidade" }))
    expect(await screen.findByText(motivo)).toBeTruthy()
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

  it("a turma fora diz no rodapé que vale o turno inteiro, e a aula que não ocorre, só a faixa", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    expect(screen.getByText(/vale só na 1ª aula de/)).toBeTruthy()
    fireEvent.click(screen.getByRole("radio", { name: "A turma estará fora da sala o turno todo" }))
    expect(screen.queryByText(/vale só na 1ª aula de/)).toBeNull()
    expect(screen.getByText(/vale o turno da Manhã inteiro/)).toBeTruthy()
  })

  it("se a busca de salas livres falha, mostra o erro e deixa tentar de novo", async () => {
    const a = acoes()
    a.salasLivres = vi.fn().mockRejectedValueOnce(new Error("rede")).mockResolvedValue({ ok: true as const, dados: { datas: [], diasSemAula: [], faixas: [], salas: [{ sala: sala(2, "BPRI-1-02"), cabe: null, motivos: ["livre" as const] }] } })
    vi.spyOn(console, "error").mockImplementation(() => {})
    desenhar({ a })
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    fireEvent.click(screen.getByRole("radio", { name: "A aula vai para outra sala só nesta data" }))
    expect(await screen.findByText(/Não deu para buscar as salas livres/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }))
    await waitFor(() => expect(a.salasLivres).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByText(/Não deu para buscar as salas livres/)).toBeNull())
    fireEvent.click(screen.getByRole("combobox", { name: "Sala que recebe a aula" }))
    expect(await screen.findByRole("option", { name: "BPRI-1-02" })).toBeTruthy()
  })

  it("voltar a um destino já consultado não oferece a lista antiga enquanto a nova consulta não volta", async () => {
    const a = acoes()
    const lista = { ok: true as const, dados: { datas: [], diasSemAula: [], faixas: [], salas: [{ sala: sala(2, "BPRI-1-02"), cabe: null, motivos: ["livre" as const] }] } }
    a.salasLivres = vi.fn().mockResolvedValueOnce(lista).mockImplementation(() => new Promise(() => {}))
    desenhar({ a })
    fireEvent.click(screen.getByRole("button", { name: "BPRI-1-01, 1ª aula: 912C, Física" }))
    fireEvent.click(screen.getByRole("radio", { name: "A aula muda de data ou faixa de horário" }))
    await waitFor(() => expect(a.salasLivres).toHaveBeenCalledTimes(1))
    fireEvent.change(screen.getByLabelText("Nova data"), { target: { value: "2026-04-22" } })
    await waitFor(() => expect(a.salasLivres).toHaveBeenCalledTimes(2))
    fireEvent.change(screen.getByLabelText("Nova data"), { target: { value: "2026-04-15" } })
    await waitFor(() => expect(a.salasLivres).toHaveBeenCalledTimes(3))
    fireEvent.click(screen.getByRole("combobox", { name: "Sala no destino" }))
    expect(screen.queryByRole("option", { name: "BPRI-1-02" })).toBeNull()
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
