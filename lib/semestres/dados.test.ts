import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const servicos = vi.hoisted(() => ({ listarSemestres: vi.fn(), listarDiasSemAula: vi.fn(), previaDaHeranca: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({ eu: 1 })) }))

import { lerPreparacao, lerSemestres } from "./dados"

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

describe("lerPreparacao", () => {
  it("acha o semestre em preparação pelo código e lê a prévia da herança dele", async () => {
    servicos.previaDaHeranca.mockResolvedValue({ origem: { id: 1, codigo: "2026.1" }, destino: { id: 2, codigo: "2026.2" }, registros: [] })
    const r = await lerPreparacao("2026.2")
    expect(servicos.previaDaHeranca).toHaveBeenCalledWith({ eu: 1 }, { semestreId: 2 })
    expect(r?.destino.codigo).toBe("2026.2")
    expect(r?.previa.origem.codigo).toBe("2026.1")
  })

  it("semestre que não existe ou que não está em preparação não se prepara", async () => {
    expect(await lerPreparacao("2030.1")).toBeNull()
    expect(await lerPreparacao("2026.1")).toBeNull()
    expect(servicos.previaDaHeranca).not.toHaveBeenCalled()
  })
})
