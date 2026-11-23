import { Conflito, RegraRecusada } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ registrarUsoFixo: vi.fn(), destinarSala: vi.fn(), removerUsoFixo: vi.fn(), removerDestinacao: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 4) }))
vi.mock("next/cache", () => ({ refresh }))

import { destinarSalaAction, registrarUsoFixoAction, removerDestinacaoAction, removerUsoFixoAction } from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
  for (const f of Object.values(servicos)) f.mockResolvedValue({ id: 1 })
})

describe("usos fixos e destinações", () => {
  it("o uso fixo vai ao serviço com o semestre de trabalho, e a tela atualiza", async () => {
    expect(await registrarUsoFixoAction({ salaId: 3, turnoId: 2, atividade: "Coral" })).toEqual({ ok: true, dados: { id: 1 } })
    expect(servicos.registrarUsoFixo).toHaveBeenCalledWith({}, { semestreId: 4, salaId: 3, turnoId: 2, atividade: "Coral" })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("a sala com uso no turno é recusada com o motivo do serviço, sem atualizar a tela", async () => {
    servicos.registrarUsoFixo.mockRejectedValue(new Conflito("A BPRI-1-21 já tem uso no turno da manhã em 12 faixas do semestre.", { regra: "RN31" }))
    expect(await registrarUsoFixoAction({ salaId: 3, turnoId: 1, atividade: "Coral" })).toEqual({
      ok: false,
      motivo: "A BPRI-1-21 já tem uso no turno da manhã em 12 faixas do semestre.",
      regra: "RN31",
    })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("a destinação leva o curso pelo id", async () => {
    await destinarSalaAction({ salaId: 3, turnoId: 2, cursoId: 6 })
    expect(servicos.destinarSala).toHaveBeenCalledWith({}, { semestreId: 4, salaId: 3, turnoId: 2, cursoId: 6 })
  })

  it("sala de referência de turma não recebe destinação", async () => {
    servicos.destinarSala.mockRejectedValue(new RegraRecusada("A BPRI-1-21 é sala de referência da 911C nesse turno."))
    expect((await destinarSalaAction({ salaId: 3, turnoId: 1, cursoId: 6 })).ok).toBe(false)
  })

  it("remover passa o id do registro", async () => {
    await removerUsoFixoAction(10)
    await removerDestinacaoAction(20)
    expect(servicos.removerUsoFixo).toHaveBeenCalledWith({}, { id: 10 })
    expect(servicos.removerDestinacao).toHaveBeenCalledWith({}, { id: 20 })
    expect(refresh).toHaveBeenCalledTimes(2)
  })
})
