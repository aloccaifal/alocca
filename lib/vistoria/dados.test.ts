import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const servicos = vi.hoisted(() => ({ andamentoDaVistoria: vi.fn(), listarSalas: vi.fn(), listarBlocos: vi.fn(), formularioDaVistoria: vi.fn(), listarItensVistoria: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
const ctx = vi.hoisted(() => ({ eu: 1, permissoes: { vistoria: "consultar" } }))
vi.mock("@/lib/server/contexto", () => ({
  contextoDoUsuario: vi.fn(async () => ctx),
  semestreDaTela: vi.fn(async () => ({ id: 2, codigo: "2026.2", situacao: "de_trabalho" })),
}))

import { lerFormularioDaSala, lerVistoriasDoSemestre } from "./dados"

const sala = (id: number, codigo: string, extra = {}) => ({
  id,
  codigo,
  bloco: { id: 1, sigla: "BPRI", nome: "Bloco Principal" },
  andar: 1,
  situacao: "ativa",
  capacidade: 30,
  defeitos: [],
  ultimaVistoria: "2026-03-10",
  ...extra,
})

beforeEach(() => {
  vi.clearAllMocks()
  servicos.listarSalas.mockResolvedValue({ itens: [sala(11, "BPRI-1-01"), sala(12, "BPRI-1-02", { situacao: "desativada" })] })
  servicos.listarBlocos.mockResolvedValue({ itens: [{ id: 1, sigla: "BPRI", nome: "Bloco Principal", salas: 1 }] })
  servicos.andamentoDaVistoria.mockResolvedValue({ porBloco: [], grupos: {}, salas: [{ salaId: 11, codigo: "BPRI-1-01", bloco: "BPRI", situacao: "rascunho", capacidade: 30, defeitos: 0 }] })
  servicos.listarItensVistoria.mockResolvedValue({ itens: [{ id: 5, nome: "Projetor", noFormulario: true, ordem: 1 }] })
})

describe("lerVistoriasDoSemestre", () => {
  it("junta o cadastro das salas ativas à situação da vistoria no semestre da tela", async () => {
    const r = await lerVistoriasDoSemestre()
    expect(servicos.andamentoDaVistoria).toHaveBeenCalledWith(ctx, { semestreId: 2 })
    expect(r.semestre).toBe("2026.2")
    expect(r.salas).toEqual([
      { id: 11, codigo: "BPRI-1-01", bloco: { id: 1, sigla: "BPRI", nome: "Bloco Principal" }, capacidade: 30, defeitos: [], ultimaVistoria: "2026-03-10", situacao: "rascunho" },
    ])
    expect(r.blocos).toEqual([{ id: 1, sigla: "BPRI", nome: "Bloco Principal" }])
    expect(r.itens).toEqual([{ id: 5, nome: "Projetor", noFormulario: true, ordem: 1 }])
    expect(r.ativas.map((s) => s.codigo)).toEqual(["BPRI-1-01"])
  })
})

describe("lerFormularioDaSala", () => {
  it("acha a sala pelo código e lê o formulário dela no semestre da tela", async () => {
    servicos.formularioDaVistoria.mockResolvedValue({ vistoria: null, capacidadeAtual: 30, itens: [] })
    const r = await lerFormularioDaSala("bpri-1-01")
    expect(servicos.formularioDaVistoria).toHaveBeenCalledWith(ctx, { salaId: 11, semestreId: 2 })
    expect(r?.sala.codigo).toBe("BPRI-1-01")
    expect(r?.semestre).toBe("2026.2")
    expect(r?.formulario.capacidadeAtual).toBe(30)
    // Quem só consulta a vistoria abre o formulário para ler.
    expect(r?.podeAlterar).toBe(false)
  })

  it("sala que não existe não abre", async () => {
    expect(await lerFormularioDaSala("XPTO-9-99")).toBeNull()
    expect(servicos.formularioDaVistoria).not.toHaveBeenCalled()
  })
})
