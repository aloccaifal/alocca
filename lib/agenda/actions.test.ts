import { RegraRecusada } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ alterarMotivoDaEventualidade: vi.fn(), registrarEventualidade: vi.fn(), previaDoDesfazer: vi.fn(), desfazerEventualidade: vi.fn(), salasLivres: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 4) }))
vi.mock("next/cache", () => ({ refresh }))

import { alterarMotivoDaEventualidadeAction, desfazerEventualidadeAction, previaDoDesfazerAction, registrarEventualidadeAction, salasLivresAction } from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
  for (const f of Object.values(servicos)) f.mockResolvedValue({ ok: 1 })
})

describe("eventualidades", () => {
  it("alterar o motivo leva o id e o motivo ao serviço e atualiza a tela", async () => {
    expect(await alterarMotivoDaEventualidadeAction({ id: 9, motivo: "Visita técnica" })).toEqual({ ok: true, dados: { ok: 1 } })
    expect(servicos.alterarMotivoDaEventualidade).toHaveBeenCalledWith({}, { id: 9, motivo: "Visita técnica" })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("registrar leva o pedido ao serviço e atualiza a tela", async () => {
    const pedido = { tipo: "aula_nao_ocorre" as const, aulaId: 5, data: "2026-04-15", faixaIds: [2], motivo: "Capacitação" }
    expect(await registrarEventualidadeAction(pedido)).toEqual({ ok: true, dados: { ok: 1 } })
    expect(servicos.registrarEventualidade).toHaveBeenCalledWith({}, pedido)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("a recusa do serviço volta como motivo, sem atualizar a tela", async () => {
    servicos.registrarEventualidade.mockRejectedValue(new RegraRecusada("A ocorrência já tem eventualidade.", { regra: "RN54" }))
    const r = await registrarEventualidadeAction({ tipo: "turma_fora", turmaId: 1, data: "2026-04-15", motivo: "x" })
    expect(r).toEqual({ ok: false, motivo: "A ocorrência já tem eventualidade.", regra: "RN54" })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("a prévia do desfazer e as salas livres consultam sem atualizar a tela", async () => {
    await previaDoDesfazerAction(8)
    await salasLivresAction({ data: "2026-04-15", faixaIds: [2] })
    expect(servicos.previaDoDesfazer).toHaveBeenCalledWith({}, { id: 8 })
    expect(servicos.salasLivres).toHaveBeenCalledWith({}, { data: "2026-04-15", faixaIds: [2] })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("desfazer leva os conflitos vistos e atualiza a tela", async () => {
    const pedido = { id: 8, conflitosVistos: [{ tipo: "reserva" as const, referenciaId: 3, salaId: 1, faixaId: 2 }] }
    await desfazerEventualidadeAction(pedido)
    expect(servicos.desfazerEventualidade).toHaveBeenCalledWith({}, pedido)
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})
