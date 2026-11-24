import { RegraRecusada, SemPermissao } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ importarHorarioOficial: vi.fn(), lerHorarioOficial: vi.fn(), listarVersoesDoHorario: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({
  contextoDoUsuario: vi.fn(async () => ({ usuario: 1 })),
  semestreDeTrabalho: vi.fn(async () => ({ id: 2, codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" })),
}))
vi.mock("next/cache", () => ({ refresh }))

import { importarHorarioAction, lerHorarioDoBancoAction } from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
})

describe("importarHorarioAction", () => {
  it("entrega a importação ao serviço, devolve o resumo e atualiza a tela", async () => {
    servicos.importarHorarioOficial.mockResolvedValue({ versao: 7, novas: 5 })
    const payload = { arquivo: "horario.pdf" } as never
    expect(await importarHorarioAction(payload)).toEqual({ ok: true, dados: { versao: 7, novas: 5 } })
    expect(servicos.importarHorarioOficial).toHaveBeenCalledWith({ usuario: 1 }, payload)
    expect(refresh).toHaveBeenCalled()
  })

  it("recusa do serviço vira o motivo, sem marcar falha interna", async () => {
    servicos.importarHorarioOficial.mockRejectedValue(new RegraRecusada("A data fica depois do fim do semestre 2026.1."))
    const r = await importarHorarioAction({} as never)
    expect(r).toMatchObject({ ok: false, motivo: "A data fica depois do fim do semestre 2026.1." })
    expect(r).not.toHaveProperty("interna")
    expect(refresh).not.toHaveBeenCalled()
  })

  it("sem permissão também é recusa", async () => {
    servicos.importarHorarioOficial.mockRejectedValue(new SemPermissao("horario_oficial", "consultar_e_alterar"))
    expect(await importarHorarioAction({} as never)).toMatchObject({ ok: false })
  })

  it("falha do banco é marcada como interna", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    servicos.importarHorarioOficial.mockRejectedValue(new Error("conexão recusada"))
    expect(await importarHorarioAction({} as never)).toEqual({ ok: false, motivo: "Falha ao gravar no banco.", interna: true })
  })
})

describe("lerHorarioDoBancoAction", () => {
  it("lê o horário e as versões do semestre de trabalho, e não atualiza a tela", async () => {
    servicos.lerHorarioOficial.mockResolvedValue({ versao: 3, lessons: [] })
    servicos.listarVersoesDoHorario.mockResolvedValue([{ versionNumber: 3 }])
    const r = await lerHorarioDoBancoAction()
    expect(r).toEqual({ ok: true, dados: { horario: { versao: 3, lessons: [] }, versoes: [{ versionNumber: 3 }] } })
    expect(servicos.lerHorarioOficial).toHaveBeenCalledWith({ usuario: 1 }, { semestre: "2026.2" })
    expect(refresh).not.toHaveBeenCalled()
  })
})
