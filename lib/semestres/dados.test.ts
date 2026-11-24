import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const servicos = vi.hoisted(() => ({ listarSemestres: vi.fn(), listarDiasSemAula: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({ eu: 1 })) }))

import { lerSemestres } from "./dados"

const semestre = (id: number, codigo: string, situacao: string) => ({ id, codigo, situacao, inicio: "2026-02-09", fim: "2026-07-10" })

beforeEach(() => {
  vi.clearAllMocks()
  servicos.listarSemestres.mockResolvedValue({ itens: [semestre(1, "2026.1", "de_trabalho"), semestre(2, "2026.2", "em_preparacao")] })
  servicos.listarDiasSemAula.mockResolvedValue({ itens: [{ id: 5, semestreId: 1, data: "2026-04-21", motivo: "Tiradentes" }] })
})

describe("lerSemestres", () => {
  it("sem escolha, mostra os dias sem aula do semestre de trabalho", async () => {
    const r = await lerSemestres(undefined)
    expect(servicos.listarDiasSemAula).toHaveBeenCalledWith({ eu: 1 }, { semestreId: 1 })
    expect(r.diasDe).toBe(1)
    expect(r.dias).toEqual([{ id: 5, semestreId: 1, data: "2026-04-21", motivo: "Tiradentes" }])
    expect(r.semestres.map((s) => s.codigo)).toEqual(["2026.1", "2026.2"])
  })

  it("com outro semestre escolhido, os dias são dele", async () => {
    await lerSemestres(2)
    expect(servicos.listarDiasSemAula).toHaveBeenCalledWith({ eu: 1 }, { semestreId: 2 })
  })

  it("sem semestre nenhum, não pede dias", async () => {
    servicos.listarSemestres.mockResolvedValue({ itens: [] })
    expect(await lerSemestres(undefined)).toEqual({ semestres: [], dias: [], diasDe: null })
    expect(servicos.listarDiasSemAula).not.toHaveBeenCalled()
  })
})
