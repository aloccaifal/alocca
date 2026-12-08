import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ salasLivres: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDaTelaId: vi.fn(async () => 1) }))

import { faixasDoTurno, lerSalasLivres } from "./dados"

const turnos = [
  { id: 1, nome: "Manhã", faixas: [{ id: 11, ordem: 1, inicio: "07:00", fim: "07:50" }, { id: 12, ordem: 2, inicio: "07:50", fim: "08:40" }, { id: 13, ordem: 3, inicio: "08:40", fim: "09:30" }] },
  { id: 2, nome: "Tarde", faixas: [{ id: 21, ordem: 1, inicio: "13:00", fim: "13:50" }] },
]

beforeEach(() => {
  vi.clearAllMocks()
  servicos.salasLivres.mockResolvedValue({ datas: ["2026-04-15"], diasSemAula: [], faixas: [], salas: [] })
})

describe("faixasDoTurno", () => {
  it("sem turno escolhido, usa o primeiro; sem faixas escolhidas, as duas primeiras", () => {
    expect(faixasDoTurno(turnos, {})).toEqual({ turno: turnos[0], ordens: [1, 2], faixaIds: [11, 12] })
  })

  it("usa o turno e as faixas escolhidos, e descarta a faixa que o turno não tem", () => {
    expect(faixasDoTurno(turnos, { turnoId: 1, faixas: [3, 9] })).toEqual({ turno: turnos[0], ordens: [3], faixaIds: [13] })
  })

  it("turno que não existe cai no primeiro", () => {
    expect(faixasDoTurno(turnos, { turnoId: 99, faixas: [1] }).turno.nome).toBe("Manhã")
  })

  it("turno com menos de duas faixas devolve as que tem", () => {
    expect(faixasDoTurno(turnos, { turnoId: 2 })).toEqual({ turno: turnos[1], ordens: [1], faixaIds: [21] })
  })
})

describe("lerSalasLivres", () => {
  it("pergunta ao serviço pela data, pelas faixas, pelas cadeiras, pelo bloco e pelos itens", async () => {
    await lerSalasLivres({ data: "2026-04-15", faixaIds: [11, 12], cadeiras: 30, blocoId: 4, itens: ["Projetor"] })
    expect(servicos.salasLivres).toHaveBeenCalledWith({}, { data: "2026-04-15", faixaIds: [11, 12], cadeiras: 30, blocoId: 4, itens: ["Projetor"] })
  })

  it("RF070: pergunta pelo dia da semana no período, com as cadeiras mínimas e o tipo de sala", async () => {
    await lerSalasLivres({ de: "2026-04-13", ate: "2026-07-10", diaSemana: 1, faixaIds: [11, 12], cadeiras: 30, tipo: "convencional", itens: [] })
    expect(servicos.salasLivres).toHaveBeenCalledWith(
      {},
      { de: "2026-04-13", ate: "2026-07-10", diaSemana: 1, faixaIds: [11, 12], cadeiras: 30, tipo: "convencional", itens: [] },
    )
  })

  it("não manda o que não foi escolhido", async () => {
    await lerSalasLivres({ data: "2026-04-15", faixaIds: [11], itens: [] })
    expect(servicos.salasLivres).toHaveBeenCalledWith({}, { data: "2026-04-15", faixaIds: [11], itens: [] })
  })
})
