import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const servicos = vi.hoisted(() => ({ listarCursos: vi.fn(), listarTurmas: vi.fn(), listarTurnos: vi.fn(), listarDisciplinasForaDaSala: vi.fn(), listarVersoesDoHorario: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({
  contextoDoUsuario: vi.fn(async () => ({ eu: 1 })),
  semestreDaTela: vi.fn(async () => ({ id: 2, codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18", situacao: "em_preparacao" })),
}))

import { lerContextoDaConversao, lerVersoesDoHorario } from "./contexto"

beforeEach(() => {
  vi.clearAllMocks()
  servicos.listarCursos.mockResolvedValue({
    itens: [{ id: 3, sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "tecnico_integrado", ativo: true, blocoReferencia: { id: 1, sigla: "BINF", nome: "Bloco" } }],
  })
  servicos.listarTurmas.mockResolvedValue({ itens: [{ id: 7, nome: "911C Manhã", curso: { id: 3, sigla: "DS", nome: "Desenvolvimento de Sistemas" }, turno: { id: 1, nome: "Manhã" } }] })
  servicos.listarTurnos.mockResolvedValue({
    itens: [
      { id: 1, nome: "Manhã", faixas: [{ id: 11, ordem: 1, inicio: "07:00", fim: "07:50" }, { id: 12, ordem: 2, inicio: "07:50", fim: "08:40" }] },
      { id: 2, nome: "Tarde", faixas: [{ id: 21, ordem: 1, inicio: "13:00", fim: "13:50" }] },
    ],
  })
  servicos.listarDisciplinasForaDaSala.mockResolvedValue({ itens: [{ id: 4, nome: "Educação Física" }] })
})

describe("lerContextoDaConversao", () => {
  it("monta o que o leitor do PDF precisa com o banco do semestre da tela", async () => {
    const r = await lerContextoDaConversao()
    expect(r.courses).toEqual([{ sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "Técnico integrado", bloco: "BINF", inativo: false }])
    expect(r.classes).toEqual([{ codigo: "911C", curso: "Desenvolvimento de Sistemas", turno: "Manhã" }])
    expect(r.timeSlots).toEqual({
      Manhã: [{ periodo: 1, horario: "7h00" }, { periodo: 2, horario: "7h50" }],
      Tarde: [{ periodo: 1, horario: "13h00" }],
      Noite: [],
    })
    expect(r.subjectsOutside).toEqual(["Educação Física"])
    expect(servicos.listarTurnos).toHaveBeenCalledWith({ eu: 1 }, { semestreId: 2 })
  })
})

describe("lerVersoesDoHorario", () => {
  it("lista as versões do semestre da tela", async () => {
    servicos.listarVersoesDoHorario.mockResolvedValue([{ versionNumber: 1, arquivo: "h.pdf", formato: "pdf", em: "2026-08-01T10:00:00Z", por: "Bia" }])
    expect(await lerVersoesDoHorario()).toEqual({ semestre: "2026.2", versoes: [{ versionNumber: 1, arquivo: "h.pdf", formato: "pdf", em: "2026-08-01T10:00:00Z", por: "Bia" }] })
    expect(servicos.listarVersoesDoHorario).toHaveBeenCalledWith({ eu: 1 }, { semestre: "2026.2" })
  })
})
