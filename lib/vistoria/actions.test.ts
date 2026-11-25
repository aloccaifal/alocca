import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ salvarRascunho: vi.fn(), concluirVistoria: vi.fn(), descartarRascunho: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDaTelaId: vi.fn(async () => 2) }))
vi.mock("next/cache", () => ({ refresh }))

import { concluirVistoriaAction, descartarRascunhoAction, salvarRascunhoAction } from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
  for (const f of Object.values(servicos)) f.mockResolvedValue({ ok: 1 })
})

const contagem = { salaId: 11, cadeirasPresentes: 30, cadeirasComProblema: 2, observacoes: "", itens: [{ itemVistoriaId: 5, totalPresente: 1 }] }

describe("ações da vistoria", () => {
  it("salvar o rascunho vai ao semestre da tela e atualiza a tela", async () => {
    expect(await salvarRascunhoAction(contagem)).toEqual({ ok: true, dados: { ok: 1 } })
    expect(servicos.salvarRascunho).toHaveBeenCalledWith({}, { ...contagem, semestreId: 2 })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("concluir vai ao semestre da tela", async () => {
    await concluirVistoriaAction(contagem)
    expect(servicos.concluirVistoria).toHaveBeenCalledWith({}, { ...contagem, semestreId: 2 })
  })

  it("descartar o rascunho leva a sala e o semestre da tela", async () => {
    await descartarRascunhoAction(11)
    expect(servicos.descartarRascunho).toHaveBeenCalledWith({}, { salaId: 11, semestreId: 2 })
  })
})
