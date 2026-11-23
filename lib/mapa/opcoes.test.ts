import { SemPermissao } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const salas = vi.hoisted(() => ({ lerBlocosComSala: vi.fn() }))
const turmas = vi.hoisted(() => ({ lerCursos: vi.fn(), lerTurnos: vi.fn() }))
vi.mock("@/lib/salas/dados", () => salas)
vi.mock("@/lib/turmas/dados", () => turmas)
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 1) }))

import { lerOpcoesDoMapa } from "./opcoes"

beforeEach(() => {
  vi.clearAllMocks()
  salas.lerBlocosComSala.mockResolvedValue([{ id: 1, sigla: "BPRI", nome: "Bloco Principal" }])
  turmas.lerCursos.mockResolvedValue([{ id: 5, sigla: "EDI", nome: "Edificações" }])
  turmas.lerTurnos.mockResolvedValue([{ id: 1, nome: "Manhã" }])
})

describe("lerOpcoesDoMapa", () => {
  it("devolve os blocos com sala, os cursos e os turnos", async () => {
    expect(await lerOpcoesDoMapa()).toEqual({
      blocos: [{ id: 1, sigla: "BPRI", nome: "Bloco Principal" }],
      cursos: [{ id: 5, sigla: "EDI", nome: "Edificações" }],
      turnos: [{ id: 1, nome: "Manhã" }],
    })
  })

  it("quem vê o mapa mas não os cadastros fica sem as opções, em vez de sem o mapa", async () => {
    turmas.lerCursos.mockRejectedValue(new SemPermissao("cadastros", "consultar"))
    expect(await lerOpcoesDoMapa()).toBeNull()
  })

  it("outro erro não é engolido", async () => {
    turmas.lerTurnos.mockRejectedValue(new Error("banco fora"))
    await expect(lerOpcoesDoMapa()).rejects.toThrow("banco fora")
  })
})
