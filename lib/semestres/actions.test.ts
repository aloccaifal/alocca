import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({
  incluirSemestre: vi.fn(),
  alterarSemestre: vi.fn(),
  excluirSemestre: vi.fn(),
  formarAnoLetivo: vi.fn(),
  desfazerAnoLetivo: vi.fn(),
  tornarSemestreDeTrabalho: vi.fn(),
  reabrirSemestre: vi.fn(),
  marcarDiaSemAula: vi.fn(),
  desmarcarDiaSemAula: vi.fn(),
  previaDaHeranca: vi.fn(),
  herdarDoSemestreAnterior: vi.fn(),
  listarSemestres: vi.fn(),
}))
const jar = vi.hoisted(() => ({ set: vi.fn(), delete: vi.fn() }))
vi.mock("next/headers", () => ({ cookies: async () => jar }))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), COOKIE_DO_SEMESTRE: "aloca-semestre" }))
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
    ["reabrirSemestreAction", "reabrirSemestre", 1, { id: 1 }],
    ["marcarDiaSemAulaAction", "marcarDiaSemAula", { data: "2026-09-07", motivo: "Independência" }, { data: "2026-09-07", motivo: "Independência" }],
    ["desmarcarDiaSemAulaAction", "desmarcarDiaSemAula", 9, { id: 9 }],
    ["herdarAction", "herdarDoSemestreAnterior", { semestreId: 2, escolhidos: ["uso_fixo:1"], avisosVistos: {} }, { semestreId: 2, escolhidos: ["uso_fixo:1"], avisosVistos: {} }],
  ] as const)("%s leva o pedido a %s e atualiza a tela", async (acao, servico, pedido, esperado) => {
    const r = await (acoes[acao] as (p: unknown) => Promise<unknown>)(pedido)
    expect(r).toEqual({ ok: true, dados: { ok: 1 } })
    expect(servicos[servico]).toHaveBeenCalledWith({}, esperado)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("escolher o semestre no cabeçalho guarda a escolha num cookie e atualiza a tela", async () => {
    servicos.listarSemestres.mockResolvedValue({ itens: [{ id: 1, codigo: "2026.1" }, { id: 2, codigo: "2026.2" }] })
    expect(await acoes.escolherSemestreAction(2)).toEqual({ ok: true, dados: { id: 2, codigo: "2026.2" } })
    expect(jar.set).toHaveBeenCalledWith("aloca-semestre", "2", expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/" }))
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("semestre que não existe não é escolhido", async () => {
    servicos.listarSemestres.mockResolvedValue({ itens: [{ id: 1, codigo: "2026.1" }] })
    expect(await acoes.escolherSemestreAction(9)).toMatchObject({ ok: false, motivo: "Semestre não encontrado. Atualize a tela e tente de novo." })
    expect(jar.set).not.toHaveBeenCalled()
  })

  it("a prévia da herança é consulta: não atualiza a tela", async () => {
    expect(await acoes.previaDaHerancaAction(2)).toEqual({ ok: true, dados: { ok: 1 } })
    expect(servicos.previaDaHeranca).toHaveBeenCalledWith({}, { semestreId: 2 })
    expect(refresh).not.toHaveBeenCalled()
  })
})
