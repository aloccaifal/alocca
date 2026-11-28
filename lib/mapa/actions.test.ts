import { RegraRecusada } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ divulgarMapa: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDaTelaId: vi.fn(async () => 4) }))
vi.mock("next/cache", () => ({ refresh }))

import { divulgarMapaAction } from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
  servicos.divulgarMapa.mockResolvedValue({ id: 9, numero: 4 })
})

describe("divulgarMapaAction", () => {
  it("divulga o semestre de trabalho com a observação, e atualiza a tela", async () => {
    expect(await divulgarMapaAction("Enviada à D.E")).toEqual({ ok: true, dados: { id: 9, numero: 4 } })
    expect(servicos.divulgarMapa).toHaveBeenCalledWith({}, { semestreId: 4, observacao: "Enviada à D.E" })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("mapa igual à última versão volta com o motivo e a regra, sem atualizar a tela", async () => {
    servicos.divulgarMapa.mockRejectedValue(new RegraRecusada("O mapa está igual à versão 3: não há mudança para divulgar.", { regra: "RN42" }))
    expect(await divulgarMapaAction("")).toEqual({ ok: false, motivo: "O mapa está igual à versão 3: não há mudança para divulgar.", regra: "RN42" })
    expect(refresh).not.toHaveBeenCalled()
  })
})
