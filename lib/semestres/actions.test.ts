import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({
  incluirSemestre: vi.fn(),
  alterarSemestre: vi.fn(),
  excluirSemestre: vi.fn(),
  formarAnoLetivo: vi.fn(),
  desfazerAnoLetivo: vi.fn(),
  tornarSemestreDeTrabalho: vi.fn(),
  marcarDiaSemAula: vi.fn(),
  desmarcarDiaSemAula: vi.fn(),
  previaDaHeranca: vi.fn(),
  herdarDoSemestreAnterior: vi.fn(),
}))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})) }))
vi.mock("next/cache", () => ({ refresh }))

import * as acoes from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
  for (const f of Object.values(servicos)) f.mockResolvedValue({ ok: 1 })
})

describe("ações dos semestres", () => {
  it.each([
    ["incluirSemestreAction", "incluirSemestre", { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18", parId: 1 }, { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18", parId: 1 }],
    ["alterarSemestreAction", "alterarSemestre", { id: 2, inicio: "2026-08-03", fim: "2026-12-18" }, { id: 2, inicio: "2026-08-03", fim: "2026-12-18" }],
    ["excluirSemestreAction", "excluirSemestre", 2, { id: 2 }],
    ["formarAnoLetivoAction", "formarAnoLetivo", { semestreId: 2, outroSemestreId: 1 }, { semestreId: 2, outroSemestreId: 1 }],
    ["desfazerAnoLetivoAction", "desfazerAnoLetivo", 2, { id: 2 }],
    ["tornarSemestreDeTrabalhoAction", "tornarSemestreDeTrabalho", 2, { id: 2 }],
    ["marcarDiaSemAulaAction", "marcarDiaSemAula", { data: "2026-09-07", motivo: "Independência" }, { data: "2026-09-07", motivo: "Independência" }],
    ["desmarcarDiaSemAulaAction", "desmarcarDiaSemAula", 9, { id: 9 }],
    ["herdarAction", "herdarDoSemestreAnterior", { semestreId: 2, escolhidos: ["uso_fixo:1"], avisosVistos: {} }, { semestreId: 2, escolhidos: ["uso_fixo:1"], avisosVistos: {} }],
  ] as const)("%s leva o pedido a %s e atualiza a tela", async (acao, servico, pedido, esperado) => {
    const r = await (acoes[acao] as (p: unknown) => Promise<unknown>)(pedido)
    expect(r).toEqual({ ok: true, dados: { ok: 1 } })
    expect(servicos[servico]).toHaveBeenCalledWith({}, esperado)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("a prévia da herança é consulta: não atualiza a tela", async () => {
    expect(await acoes.previaDaHerancaAction(2)).toEqual({ ok: true, dados: { ok: 1 } })
    expect(servicos.previaDaHeranca).toHaveBeenCalledWith({}, { semestreId: 2 })
    expect(refresh).not.toHaveBeenCalled()
  })
})
