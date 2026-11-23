import { RegraRecusada } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({
  previaDaReserva: vi.fn(),
  previaDaAlteracao: vi.fn(),
  registrarReserva: vi.fn(),
  alterarReserva: vi.fn(),
  cancelarReserva: vi.fn(),
  cancelarSerie: vi.fn(),
}))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 4) }))
vi.mock("next/cache", () => ({ refresh }))

import {
  alterarReservaAction,
  cancelarReservaAction,
  cancelarSerieAction,
  previaDaAlteracaoAction,
  previaDaReservaAction,
  registrarReservaAction,
} from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
  for (const f of Object.values(servicos)) f.mockResolvedValue({ ok: 1 })
})

const quando = { repeticao: "uma_data" as const, data: "2026-04-15" }

describe("reservas", () => {
  it("as prévias consultam sem atualizar a tela", async () => {
    expect(await previaDaReservaAction({ salaId: 1, faixaIds: [2], quando })).toEqual({ ok: true, dados: { ok: 1 } })
    await previaDaAlteracaoAction({ escopo: "serie", id: 5, salaId: 1, faixaIds: [2] })
    expect(servicos.previaDaReserva).toHaveBeenCalledWith({}, { salaId: 1, faixaIds: [2], quando })
    expect(servicos.previaDaAlteracao).toHaveBeenCalledWith({}, { escopo: "serie", id: 5, salaId: 1, faixaIds: [2] })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("registrar leva o pedido inteiro ao serviço e atualiza a tela", async () => {
    const pedido = { salaId: 1, faixaIds: [2], quando, responsavelNome: "Ana", responsavelVinculo: "Docente", finalidade: "evento" as const, participantesPrevistos: 20 }
    await registrarReservaAction(pedido)
    expect(servicos.registrarReserva).toHaveBeenCalledWith({}, pedido)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("a recusa do serviço volta como motivo, sem atualizar a tela", async () => {
    servicos.registrarReserva.mockRejectedValue(new RegraRecusada("A sala não está livre.", { regra: "RN31" }))
    const r = await registrarReservaAction({ salaId: 1, faixaIds: [2], quando, responsavelNome: "Ana", responsavelVinculo: "Docente", finalidade: "evento", participantesPrevistos: 20 })
    expect(r).toEqual({ ok: false, motivo: "A sala não está livre.", regra: "RN31" })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("alterar, cancelar e cancelar a série passam o que a tela mandou", async () => {
    await alterarReservaAction({ escopo: "data", id: 5, salaId: 1, data: "2026-04-15", faixaIds: [2], responsavelNome: "Ana", responsavelVinculo: "Docente", finalidade: "evento", participantesPrevistos: 20 })
    await cancelarReservaAction({ id: 5, motivo: "Sem sala" })
    await cancelarSerieAction({ serieId: 9, motivo: "Fim do evento" })
    expect(servicos.alterarReserva).toHaveBeenCalledWith({}, expect.objectContaining({ escopo: "data", id: 5 }))
    expect(servicos.cancelarReserva).toHaveBeenCalledWith({}, { id: 5, motivo: "Sem sala" })
    expect(servicos.cancelarSerie).toHaveBeenCalledWith({}, { serieId: 9, motivo: "Fim do evento" })
    expect(refresh).toHaveBeenCalledTimes(3)
  })
})
