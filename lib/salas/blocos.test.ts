import { SemPermissao } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ listarBlocos: vi.fn(), listarSalas: vi.fn(), listarItensVistoria: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 1) }))

import { lerBlocosComSala } from "./dados"

beforeEach(() => {
  vi.clearAllMocks()
  servicos.listarBlocos.mockResolvedValue({ itens: [{ id: 1, sigla: "BPRI", nome: "Bloco Principal", salas: 3 }, { id: 2, sigla: "BVAZ", nome: "Vazio", salas: 0 }] })
  servicos.listarSalas.mockResolvedValue({ itens: [] })
})

describe("lerBlocosComSala", () => {
  it("devolve só os blocos que têm sala", async () => {
    expect(await lerBlocosComSala()).toEqual([{ id: 1, sigla: "BPRI", nome: "Bloco Principal" }])
  })

  it("quem vê o uso mas não os cadastros fica sem a lista de blocos, não sem a página", async () => {
    servicos.listarBlocos.mockRejectedValue(new SemPermissao("cadastros", "consultar"))
    expect(await lerBlocosComSala()).toEqual([])
  })

  it("outro erro não é engolido", async () => {
    servicos.listarBlocos.mockRejectedValue(new Error("banco fora"))
    await expect(lerBlocosComSala()).rejects.toThrow("banco fora")
  })
})
