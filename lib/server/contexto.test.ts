import { NaoEncontrado } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const servicos = vi.hoisted(() => ({ listarSemestres: vi.fn(), criarContexto: vi.fn() }))
const cookie = vi.hoisted(() => ({ valor: undefined as string | undefined }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@aloca/database", async (original) => ({ ...(await original<typeof import("@aloca/database")>()), banco: vi.fn() }))
vi.mock("@/lib/session", () => ({ usuarioAtual: vi.fn() }))
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (nome: string) => (nome === "aloca-semestre" && cookie.valor !== undefined ? { name: nome, value: cookie.valor } : undefined) }),
}))

import { semestreDaTela, semestreDaTelaId, semestreDeTrabalho } from "./contexto"

const semestre = (id: number, codigo: string, situacao: string, inicio: string, fim: string) => ({ id, codigo, situacao, inicio, fim, anoLetivo: null })

beforeEach(() => {
  vi.clearAllMocks()
  cookie.valor = undefined
  servicos.listarSemestres.mockResolvedValue({
    itens: [
      semestre(1, "2026.1", "encerrado", "2026-02-09", "2026-07-10"),
      { ...semestre(2, "2026.2", "de_trabalho", "2026-08-03", "2026-12-18"), anoLetivo: { id: 1, nome: "2026.1/2026.2", outroSemestreId: 1 } },
      semestre(3, "2027.1", "em_preparacao", "2027-02-08", "2027-07-09"),
    ],
  })
})

describe("semestreDeTrabalho", () => {
  it("é o semestre que o banco marca como de trabalho, e não um código fixo", async () => {
    expect(await semestreDeTrabalho({} as never)).toEqual({
      id: 2,
      codigo: "2026.2",
      inicio: "2026-08-03",
      fim: "2026-12-18",
      anoLetivo: "2026.1/2026.2",
      situacao: "de_trabalho",
    })
  })

  it("sem semestre de trabalho, diz onde marcar um", async () => {
    servicos.listarSemestres.mockResolvedValue({ itens: [semestre(3, "2027.1", "em_preparacao", "2027-02-08", "2027-07-09")] })
    const erro = await semestreDeTrabalho({} as never).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(NaoEncontrado)
    expect((erro as Error).message).toBe("Nenhum semestre de trabalho. Em Semestres, torne um semestre o de trabalho.")
  })
})

describe("semestreDaTela", () => {
  it("sem escolha no cabeçalho, é o semestre de trabalho", async () => {
    expect((await semestreDaTela({} as never)).codigo).toBe("2026.2")
    expect(await semestreDaTelaId({} as never)).toBe(2)
  })

  it("com um semestre escolhido no cabeçalho, as telas usam ele", async () => {
    cookie.valor = "3"
    expect(await semestreDaTela({} as never)).toMatchObject({ id: 3, codigo: "2027.1", situacao: "em_preparacao" })
    cookie.valor = "1"
    expect(await semestreDaTelaId({} as never)).toBe(1)
  })

  it("a escolha de um semestre que não existe mais volta ao de trabalho", async () => {
    cookie.valor = "99"
    expect((await semestreDaTela({} as never)).codigo).toBe("2026.2")
    cookie.valor = "abc"
    expect((await semestreDaTela({} as never)).codigo).toBe("2026.2")
  })

  it("sem semestre de trabalho, o escolhido ainda vale", async () => {
    servicos.listarSemestres.mockResolvedValue({ itens: [semestre(3, "2027.1", "em_preparacao", "2027-02-08", "2027-07-09")] })
    cookie.valor = "3"
    expect((await semestreDaTela({} as never)).codigo).toBe("2027.1")
  })
})
