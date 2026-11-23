import { RegraRecusada } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ encaixarAula: vi.fn(), soltarAula: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 1) }))
vi.mock("next/cache", () => ({ refresh }))

import { encaixarAulaAction, soltarAulaAction } from "./actions"

const gravada = { aula: {}, motivoSemSala: null }

beforeEach(() => {
  vi.clearAllMocks()
  servicos.encaixarAula.mockResolvedValue(gravada)
  servicos.soltarAula.mockResolvedValue(gravada)
})

describe("encaixarAulaAction", () => {
  it("encaixa sem confirmar a capacidade quando a tela não pede, e atualiza a tela", async () => {
    expect(await encaixarAulaAction({ aulaId: 5, salaId: 9 })).toEqual({ ok: true, dados: gravada })
    expect(servicos.encaixarAula).toHaveBeenCalledWith({}, { aulaId: 5, salaId: 9, confirmarCapacidade: false })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("leva a confirmação de capacidade ao serviço", async () => {
    await encaixarAulaAction({ aulaId: 5, salaId: 9, confirmarCapacidade: true })
    expect(servicos.encaixarAula).toHaveBeenCalledWith({}, { aulaId: 5, salaId: 9, confirmarCapacidade: true })
  })

  it("acima da capacidade devolve a RN25 sem atualizar a tela, para ela perguntar", async () => {
    servicos.encaixarAula.mockRejectedValue(new RegraRecusada("São 35 alunos para 20 cadeiras.", { regra: "RN25" }))
    expect(await encaixarAulaAction({ aulaId: 5, salaId: 9 })).toEqual({ ok: false, motivo: "São 35 alunos para 20 cadeiras.", regra: "RN25" })
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe("soltarAulaAction", () => {
  it("solta pela aula e atualiza a tela", async () => {
    expect(await soltarAulaAction(5)).toEqual({ ok: true, dados: gravada })
    expect(servicos.soltarAula).toHaveBeenCalledWith({}, { aulaId: 5 })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("aula que não está encaixada devolve o motivo do serviço", async () => {
    servicos.soltarAula.mockRejectedValue(new RegraRecusada("A aula não está encaixada."))
    expect(await soltarAulaAction(5)).toEqual({ ok: false, motivo: "A aula não está encaixada." })
  })
})
