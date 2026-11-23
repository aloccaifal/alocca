import type { alocacao } from "@aloca/contracts"
import { SemPermissao } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ pendenciasDoSemestre: vi.fn(), listarTurmas: vi.fn() }))

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 4) }))

import { lerPendencias, lerPendenciasDaTela, lerTotalDePendencias } from "./dados"

const pendencia: alocacao.Pendencia = {
  tipo: "turma_sem_sala",
  turma: { id: 7, nome: "211C Manhã" },
  curso: { sigla: "EDI", nome: "Edificações" },
  turno: "Manhã",
  eventualidade: null,
  detalhe: "2 aulas esperam a sala de referência",
  aulaId: null,
}

beforeEach(() => {
  servicos.pendenciasDoSemestre.mockReset().mockResolvedValue({ itens: [pendencia] })
  servicos.listarTurmas.mockReset().mockResolvedValue({ itens: [{ id: 7, nome: "211C Manhã", curso: {} }] })
})

describe("lerPendencias", () => {
  it("pede as do semestre de trabalho", async () => {
    expect(await lerPendencias()).toEqual([pendencia])
    expect(servicos.pendenciasDoSemestre).toHaveBeenCalledWith(expect.anything(), { semestreId: 4 })
  })
})

describe("lerPendenciasDaTela", () => {
  it("devolve as pendências no formato da tela e as turmas só com id e nome", async () => {
    const tela = await lerPendenciasDaTela()
    expect(tela.erroDeLeitura).toBeUndefined()
    expect(tela.pendencias).toEqual([expect.objectContaining({ tipo: "turma-sem-sala", turma: "211C", href: "/alocacao/turmas/7-211c-manha" })])
    expect(tela.turmas).toEqual([{ id: 7, nome: "211C Manhã" }])
  })

  it("sem permissão, devolve o motivo do serviço e não lança", async () => {
    servicos.pendenciasDoSemestre.mockRejectedValue(new SemPermissao("alocacao", "consultar"))
    expect(await lerPendenciasDaTela()).toEqual({
      pendencias: [],
      turmas: [],
      erroDeLeitura: expect.stringMatching(/^Você não tem permissão para consultar/),
    })
  })
})

describe("lerTotalDePendencias", () => {
  it("conta as do servidor", async () => {
    expect(await lerTotalDePendencias()).toBe(1)
  })

  it("sem permissão, não há número", async () => {
    servicos.pendenciasDoSemestre.mockRejectedValue(new SemPermissao("alocacao", "consultar"))
    expect(await lerTotalDePendencias()).toBeUndefined()
  })
})
