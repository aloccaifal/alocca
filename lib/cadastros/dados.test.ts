import { NaoEncontrado, SemPermissao } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const servicos = vi.hoisted(() => ({
  listarCursos: vi.fn(),
  listarTurmas: vi.fn(),
  listarDisciplinasForaDaSala: vi.fn(),
  listarItensVistoria: vi.fn(),
  listarSemestres: vi.fn(),
  listarFaixasPadrao: vi.fn(),
}))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
const contexto = vi.hoisted(() => ({ contextoDoUsuario: vi.fn(async () => ({ eu: 1 })), semestreDaTelaId: vi.fn(async () => 1) }))
vi.mock("@/lib/server/contexto", () => contexto)

import { lerCadastrosGerais } from "./dados"

const turma = (id: number, cursoId: number) => ({ id, curso: { id: cursoId, sigla: "X", nome: "X" } })

beforeEach(() => {
  vi.clearAllMocks()
  contexto.semestreDaTelaId.mockResolvedValue(1)
  servicos.listarCursos.mockResolvedValue({ itens: [{ id: 3, sigla: "DS" }] })
  servicos.listarTurmas.mockResolvedValue({ itens: [turma(1, 3), turma(2, 3), turma(3, 9)] })
  servicos.listarDisciplinasForaDaSala.mockResolvedValue({ itens: [{ id: 4, nome: "Educação Física" }] })
  servicos.listarItensVistoria.mockResolvedValue({ itens: [{ id: 5, nome: "Projetor", noFormulario: true, ordem: 1 }] })
  servicos.listarSemestres.mockResolvedValue({
    itens: [
      { id: 2, codigo: "2026.2", situacao: "em_preparacao" },
      { id: 1, codigo: "2026.1", situacao: "de_trabalho" },
      { id: 0, codigo: "2025.2", situacao: "encerrado" },
    ],
  })
  servicos.listarFaixasPadrao.mockResolvedValue({ itens: [{ id: 1, nome: "Manhã", faixas: [{ id: 7, ordem: 1, inicio: "07:00", fim: "07:50" }] }] })
})

describe("lerCadastrosGerais", () => {
  it("lê os cursos com as turmas do semestre de cada um, as disciplinas fora, o catálogo e as faixas", async () => {
    const r = await lerCadastrosGerais()
    expect(r.cursos).toEqual({ itens: [{ id: 3, sigla: "DS" }], turmasPorCurso: { 3: 2, 9: 1 } })
    expect(r.disciplinasFora).toEqual([{ id: 4, nome: "Educação Física" }])
    expect(r.itensVistoria).toEqual([{ id: 5, nome: "Projetor", noFormulario: true, ordem: 1 }])
    expect(servicos.listarTurmas).toHaveBeenCalledWith({ eu: 1 }, { semestreId: 1 })
  })

  it("as faixas são as padrão da instituição", async () => {
    const { faixas } = await lerCadastrosGerais()
    expect(faixas).toEqual([{ id: 1, nome: "Manhã", faixas: [{ id: 7, ordem: 1, inicio: "07:00", fim: "07:50" }] }])
  })

  it("sem permissão numa área, só aquela parte fica de fora", async () => {
    servicos.listarItensVistoria.mockRejectedValue(new SemPermissao("vistoria", "consultar"))
    servicos.listarTurmas.mockRejectedValue(new SemPermissao("alocacao", "consultar"))
    const r = await lerCadastrosGerais()
    expect(r.itensVistoria).toBeNull()
    expect(r.cursos?.turmasPorCurso).toEqual({})
    expect(r.disciplinasFora).toHaveLength(1)
  })

  it("sem semestre de trabalho (ambiente novo), as faixas padrão abrem para cadastrar", async () => {
    contexto.semestreDaTelaId.mockRejectedValue(new NaoEncontrado("Nenhum semestre de trabalho."))
    const r = await lerCadastrosGerais()
    expect(r.faixas?.[0].nome).toBe("Manhã")
    expect(r.cursos).toEqual({ itens: [{ id: 3, sigla: "DS" }], turmasPorCurso: {} })
    expect(servicos.listarTurmas).not.toHaveBeenCalled()
  })
})
