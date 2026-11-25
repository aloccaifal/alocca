import { NaoEncontrado, SemPermissao } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const servicos = vi.hoisted(() => ({
  listarTurmas: vi.fn(),
  listarVersoesDoHorario: vi.fn(),
  andamentoDaVistoria: vi.fn(),
  aulasSemSala: vi.fn(),
}))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
const contexto = vi.hoisted(() => ({ lerSemestreDaTela: vi.fn(), contextoDoUsuario: vi.fn(async () => ({ eu: 1 })) }))
vi.mock("@/lib/server/contexto", () => contexto)
const mapa = vi.hoisted(() => ({ lerMapa: vi.fn() }))
vi.mock("@/lib/mapa/dados", () => mapa)
vi.mock("@/lib/server/resultado", () => ({ paraResultado: (e: Error) => ({ ok: false, motivo: e.message }) }))

import { lerPainelDaInicio } from "./dados"

const turma = (situacao: string, comSala = true) => ({ situacao, salaReferencia: comSala ? { id: 1 } : null })
const aula = (motivo: string, encaixada = false) => ({ motivo, encaixadaNa: encaixada ? { id: 9, codigo: "B-1" } : null })

beforeEach(() => {
  vi.clearAllMocks()
  contexto.lerSemestreDaTela.mockResolvedValue({ id: 7, codigo: "2026.2" })
  servicos.listarTurmas.mockResolvedValue({
    itens: [turma("alocada"), turma("acima_da_capacidade"), turma("sobra_de_cadeiras"), turma("sem_sala", false)],
  })
  servicos.listarVersoesDoHorario.mockResolvedValue([
    { versionNumber: 2, em: "2026-03-03T13:00:00.000Z" },
    { versionNumber: 1, em: "2026-02-01T13:00:00.000Z" },
  ])
  servicos.andamentoDaVistoria.mockResolvedValue({ grupos: { todas: 25, pendente: 3, rascunho: 1, defeito: 0, sem_capacidade: 0 } })
  servicos.aulasSemSala.mockResolvedValue({
    itens: [aula("contraturno", true), aula("sala_ocupada"), aula("turma_sem_sala"), aula("turma_sem_sala", true)],
  })
  mapa.lerMapa.mockResolvedValue({
    ultimaVersao: { numero: 3, divulgadaEm: "2026-03-02T12:00:00.000Z", divulgadaPor: { id: 1, nome: "Marina Costa" } },
    mudancasDesdeADivulgacao: [{ sala: { id: 1, codigo: "B-1" }, turno: { id: 1, nome: "Manhã" }, antes: "411C", depois: null }],
  })
})

describe("lerPainelDaInicio", () => {
  it("conta tudo do semestre da tela, pelo banco", async () => {
    expect(await lerPainelDaInicio()).toEqual({
      aviso: null,
      turmas: { total: 4, comSala: 3, acimaDaCapacidade: 1, sobraDeCadeiras: 1 },
      horario: { ultima: { numero: 2, em: "2026-03-03T13:00:00.000Z" } },
      vistoria: { feitas: 22, total: 25 },
      // A aula da turma sem sala espera a sala de referência: não entra nos encaixes.
      encaixes: { comSala: 1, total: 2 },
      mapa: {
        ultimaVersao: { numero: 3, divulgadaEm: "2026-03-02T12:00:00.000Z", divulgadaPor: "Marina Costa" },
        mudancas: [{ sala: "B-1", turno: "Manhã", antes: "411C", depois: null }],
      },
    })
    expect(servicos.listarTurmas).toHaveBeenCalledWith({ eu: 1 }, { semestreId: 7 })
    expect(servicos.listarVersoesDoHorario).toHaveBeenCalledWith({ eu: 1 }, { semestre: "2026.2" })
  })

  it("sem versão do horário, diz que ainda não há", async () => {
    servicos.listarVersoesDoHorario.mockResolvedValue([])
    expect((await lerPainelDaInicio()).horario).toEqual({ ultima: null })
  })

  it("a parte que a pessoa não consulta fica de fora, e o resto abre", async () => {
    servicos.andamentoDaVistoria.mockRejectedValue(new SemPermissao("vistoria", "consultar"))
    mapa.lerMapa.mockRejectedValue(new Error("banco fora"))
    const painel = await lerPainelDaInicio()
    expect(painel.vistoria).toBeNull()
    expect(painel.mapa).toBeNull()
    expect(painel.turmas?.total).toBe(4)
  })

  it("sem semestre de trabalho, devolve o motivo e não lê o resto", async () => {
    contexto.lerSemestreDaTela.mockRejectedValue(new NaoEncontrado("Nenhum semestre de trabalho."))
    expect(await lerPainelDaInicio()).toEqual({
      aviso: "Nenhum semestre de trabalho.",
      turmas: null,
      horario: null,
      vistoria: null,
      encaixes: null,
      mapa: null,
    })
    expect(servicos.listarTurmas).not.toHaveBeenCalled()
  })
})
