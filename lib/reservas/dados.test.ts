import { SemPermissao } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const turmas = vi.hoisted(() => ({ lerTurnosComFaixas: vi.fn() }))
vi.mock("@/lib/turmas/dados", () => turmas)
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 1) }))
vi.mock("@/lib/salas/dados", () => ({ lerCadastroDeSalas: vi.fn() }))

import { lerTurnosParaReservar } from "./dados"

beforeEach(() => vi.clearAllMocks())

describe("lerTurnosParaReservar", () => {
  it("devolve os turnos com as faixas", async () => {
    const lista = [{ id: 1, nome: "Manhã", faixas: [] }]
    turmas.lerTurnosComFaixas.mockResolvedValue(lista)
    expect(await lerTurnosParaReservar()).toEqual(lista)
  })

  it("sem acesso aos cadastros, a lista de reservas continua: só não há turnos para o formulário", async () => {
    turmas.lerTurnosComFaixas.mockRejectedValue(new SemPermissao("cadastros", "consultar"))
    expect(await lerTurnosParaReservar()).toEqual([])
  })

  it("outra falha segue adiante, para a página mostrar", async () => {
    turmas.lerTurnosComFaixas.mockRejectedValue(new Error("banco fora"))
    await expect(lerTurnosParaReservar()).rejects.toThrow("banco fora")
  })
})
