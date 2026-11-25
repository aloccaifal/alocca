import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ vistoriasDaSala: vi.fn(), historicoDoRegistro: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})) }))
vi.mock("next/cache", () => ({ refresh }))

import { historicoDaSalaAction, vistoriasDaSalaAction } from "./actions"

beforeEach(() => vi.clearAllMocks())

describe("vistoriasDaSalaAction", () => {
  it("pede as vistorias concluídas da sala, numa página só, e não atualiza a tela", async () => {
    servicos.vistoriasDaSala.mockResolvedValue({ itens: [], total: 0, pagina: 1, porPagina: 100 })
    expect(await vistoriasDaSalaAction(11)).toEqual({ ok: true, dados: { itens: [], total: 0, pagina: 1, porPagina: 100 } })
    expect(servicos.vistoriasDaSala).toHaveBeenCalledWith({}, { salaId: 11, pagina: 1, porPagina: 100 })
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe("historicoDaSalaAction", () => {
  it("pede ao serviço o histórico da sala pelo id, e não atualiza a tela", async () => {
    servicos.historicoDoRegistro.mockResolvedValue({ itens: [], total: 0, pagina: 1, porPagina: 20 })
    await historicoDaSalaAction(11)
    expect(servicos.historicoDoRegistro).toHaveBeenCalledWith({}, { entidade: "sala", registroId: "11", pagina: 1, porPagina: 20 })
    expect(refresh).not.toHaveBeenCalled()
  })
})
