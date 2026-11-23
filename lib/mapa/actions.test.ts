import { RegraRecusada } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ divulgarMapa: vi.fn(), mapaDoSemestre: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 4) }))
vi.mock("next/cache", () => ({ refresh }))

import { divulgarMapaAction, mapaParaExportarAction } from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
  servicos.divulgarMapa.mockResolvedValue({ id: 9, numero: 4 })
  servicos.mapaDoSemestre.mockResolvedValue({ titulo: "SALAS - TURMAS" })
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

describe("mapaParaExportarAction", () => {
  it("lê o mapa com os filtros pelos ids, sem atualizar a tela", async () => {
    const r = await mapaParaExportarAction({ blocoId: 2, turnoId: 1 })
    expect(r.ok).toBe(true)
    expect(servicos.mapaDoSemestre).toHaveBeenCalledWith({}, { semestreId: 4, blocoId: 2, turnoId: 1 })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("sem filtro lê o mapa inteiro", async () => {
    await mapaParaExportarAction()
    expect(servicos.mapaDoSemestre).toHaveBeenCalledWith({}, { semestreId: 4 })
  })
})
