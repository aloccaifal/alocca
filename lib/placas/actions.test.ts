import { NaoEncontrado } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ gradeDaSala: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 4) }))
vi.mock("next/cache", () => ({ refresh }))

import { gradesDasPlacasAction } from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
  servicos.gradeDaSala.mockImplementation(async (_ctx, { salaId }) => ({ sala: { id: salaId } }))
})

describe("gradesDasPlacasAction", () => {
  it("pede a grade de cada sala no semestre de trabalho, na ordem, sem repetir, e não atualiza a tela", async () => {
    const r = await gradesDasPlacasAction([3, 1, 3, 2])
    expect(r).toEqual({ ok: true, dados: [{ sala: { id: 3 } }, { sala: { id: 1 } }, { sala: { id: 2 } }] })
    expect(servicos.gradeDaSala).toHaveBeenCalledWith({}, { salaId: 3, semestreId: 4 })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("pedido com mais de 300 salas é recusado, em vez de imprimir só as primeiras", async () => {
    const r = await gradesDasPlacasAction(Array.from({ length: 320 }, (_, i) => i + 1))
    expect(r).toMatchObject({ ok: false, motivo: expect.stringContaining("300") })
    expect(servicos.gradeDaSala).not.toHaveBeenCalled()
  })

  it("300 salas ainda passa, e o repetido não conta", async () => {
    const r = await gradesDasPlacasAction([...Array.from({ length: 300 }, (_, i) => i + 1), 1, 2])
    expect(r.ok).toBe(true)
    expect(servicos.gradeDaSala).toHaveBeenCalledTimes(300)
  })

  it("uma sala que não existe recusa o pedido todo, com o motivo", async () => {
    servicos.gradeDaSala.mockRejectedValueOnce(new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo."))
    expect(await gradesDasPlacasAction([1, 2])).toEqual({ ok: false, motivo: "Sala não encontrada. Atualize a tela e tente de novo." })
  })
})
