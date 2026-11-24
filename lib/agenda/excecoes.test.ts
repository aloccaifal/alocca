import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const servicos = vi.hoisted(() => ({ eventualidadesDoPeriodo: vi.fn(), listarSemestres: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({ eu: 1 })) }))

import { lerExcecoes } from "./excecoes"

const ev = (id: number, tipo: string, situacao: "ativa" | "desfeita", data = "2026-04-15") => ({ id, tipo, situacao, data })

beforeEach(() => {
  vi.clearAllMocks()
  servicos.listarSemestres.mockResolvedValue({ itens: [{ id: 4, codigo: "2026.1", inicio: "2026-02-09", fim: "2026-07-10" }] })
  servicos.eventualidadesDoPeriodo.mockResolvedValue({
    diasSemAula: [],
    indisponibilidades: [],
    reservas: [],
    eventualidades: [ev(1, "turma_fora", "ativa"), ev(2, "aula_nao_ocorre", "desfeita"), ev(3, "troca_na_data", "ativa"), ev(4, "aula_nao_ocorre", "ativa")],
  })
})

describe("lerExcecoes", () => {
  it("lê o semestre de trabalho inteiro e deixa só as exceções da situação pedida, contando cada situação", async () => {
    const r = await lerExcecoes({ situacao: "ativas", busca: "931C" })
    expect(servicos.eventualidadesDoPeriodo).toHaveBeenCalledWith({ eu: 1 }, { de: "2026-02-09", ate: "2026-07-10", busca: "931C" })
    expect(r.excecoes.map((e) => e.id)).toEqual([1, 4])
    expect(r.contagem).toEqual({ ativas: 2, desfeitas: 1, todas: 3 })
    expect(r.semestre).toEqual({ codigo: "2026.1", inicio: "2026-02-09", fim: "2026-07-10" })
  })

  it("o período e o tipo da tela entram no pedido, presos ao semestre", async () => {
    await lerExcecoes({ situacao: "todas", tipo: "turma_fora", de: "2026-01-01", ate: "2026-03-31" })
    expect(servicos.eventualidadesDoPeriodo).toHaveBeenCalledWith({ eu: 1 }, { de: "2026-02-09", ate: "2026-03-31", tipo: "turma_fora" })
  })

  it("período que cai fora do semestre não consulta e volta vazio", async () => {
    const r = await lerExcecoes({ situacao: "todas", de: "2026-08-01" })
    expect(servicos.eventualidadesDoPeriodo).not.toHaveBeenCalled()
    expect(r.excecoes).toEqual([])
  })
})
