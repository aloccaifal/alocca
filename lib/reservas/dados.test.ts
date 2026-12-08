import { listarReservas, SemPermissao } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const turmas = vi.hoisted(() => ({ lerTurnosComFaixas: vi.fn() }))
vi.mock("@/lib/turmas/dados", () => turmas)
const contexto = vi.hoisted(() => ({ contextoDoUsuario: vi.fn(async (): Promise<object> => ({})), semestreDaTelaId: vi.fn(async () => 1) }))
vi.mock("@/lib/server/contexto", () => contexto)
vi.mock("@/lib/salas/dados", () => ({ lerCadastroDeSalas: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), listarReservas: vi.fn(async () => ({ itens: [] })) }))

import { lerImportacaoDeReservas, lerReservas, lerTurnosParaReservar } from "./dados"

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

describe("lerReservas", () => {
  it("lista só as reservas do semestre da tela", async () => {
    await lerReservas({ pagina: 1, porPagina: 10 })
    expect(listarReservas).toHaveBeenCalledWith({}, { pagina: 1, porPagina: 10, semestreId: 1 })
  })
})

describe("lerImportacaoDeReservas (RF095)", () => {
  it("quem altera as reservas importa as reservas recorrentes do semestre da tela", async () => {
    contexto.contextoDoUsuario.mockResolvedValueOnce({ permissoes: { disponibilidade_e_reservas: "consultar_e_alterar" } })
    expect(await lerImportacaoDeReservas()).toEqual({ semestreId: 1 })
  })

  it("quem só consulta as reservas não importa", async () => {
    contexto.contextoDoUsuario.mockResolvedValueOnce({ permissoes: { disponibilidade_e_reservas: "consultar" } })
    expect(await lerImportacaoDeReservas()).toBeNull()
    expect(contexto.semestreDaTelaId).not.toHaveBeenCalled()
  })
})
