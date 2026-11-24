import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const servicos = vi.hoisted(() => ({ historico: vi.fn(), listarUsuarios: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({ eu: 1 })) }))

import { lerHistorico } from "./dados"

beforeEach(() => {
  vi.clearAllMocks()
  servicos.historico.mockResolvedValue({ itens: [], total: 0, pagina: 2, porPagina: 25 })
  servicos.listarUsuarios.mockResolvedValue({ itens: [{ id: 4, nome: "Bia", login: "bia", email: "b@x", ramal: null, ativo: true, papeis: [] }] })
})

describe("lerHistorico", () => {
  it("pede ao serviço a página com os filtros, 25 por página, e os usuários para o filtro", async () => {
    const r = await lerHistorico({ usuarioId: 4, entidade: "sala", pagina: 2 })
    expect(servicos.historico).toHaveBeenCalledWith({ eu: 1 }, { usuarioId: 4, entidade: "sala", pagina: 2, porPagina: 25 })
    expect(r).toEqual({ lista: { itens: [], total: 0, pagina: 2, porPagina: 25 }, usuarios: [{ id: 4, nome: "Bia" }] })
  })
})
