import type { alocacao } from "@aloca/contracts"
import type { ReactElement } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const sugestoes = { quantidadeConsiderada: 35, picoDefinidoPor: null, aulasNaSala: 19, sugestoes: [], foraDasSugestoes: [], avisos: [] }

const { lerTurmaDetalhada, lerSugestoes, lerCadastroDeSalas, lerItensDeVistoria, notFound, redirect } = vi.hoisted(() => ({
  lerTurmaDetalhada: vi.fn(),
  lerSugestoes: vi.fn(),
  lerCadastroDeSalas: vi.fn(async () => ({
    salas: [],
    blocos: [
      { id: 2, sigla: "BINF", nome: "Bloco de Informática", salas: 3 },
      { id: 9, sigla: "BVAZ", nome: "Bloco vazio", salas: 0 },
    ],
  })),
  lerItensDeVistoria: vi.fn(async () => ["Projetor"]),
  // Como no Next: as duas lançam e interrompem a renderização.
  notFound: vi.fn(() => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404")
  }),
  redirect: vi.fn((para: string) => {
    throw new Error(`NEXT_REDIRECT;${para}`)
  }),
}))
vi.mock("@/lib/turmas/dados", () => ({ lerTurmaDetalhada, lerSugestoes }))
vi.mock("@/lib/salas/dados", () => ({ lerCadastroDeSalas, lerItensDeVistoria }))
// As ações gravam pelo banco: a página só as repassa.
vi.mock("@/lib/turmas/actions", () => ({
  previaAction: vi.fn(),
  alocarSalaAction: vi.fn(),
  trocarSalaAction: vi.fn(),
}))
vi.mock("next/navigation", () => ({ notFound, redirect, unstable_rethrow: vi.fn() }))

import AlocarTurmaPage, * as pagina from "./page"

const params = (turma: string) => Promise.resolve({ turma })
const busca = (sp: Record<string, string | string[]> = {}) => Promise.resolve(sp)

/** Só o que a rota e o título leem; o resto da turma não importa aqui. */
const turma = (nome: string, salaReferencia: alocacao.SalaResumida | null = null) =>
  ({ id: 12, nome, salaReferencia }) as alocacao.TurmaDetalhada

type PropsDoPainel = {
  turma: alocacao.TurmaDetalhada
  sugestoes: alocacao.Sugestoes
  filtros: { blocoId?: number; capacidadeMinima?: number; itens: string[] }
  opcoes: { blocos: { id: number }[]; itens: string[] }
  acoes: Record<string, unknown>
}

beforeEach(() => {
  vi.clearAllMocks()
  lerSugestoes.mockResolvedValue(sugestoes)
})

describe("rota de alocação da turma", () => {
  it("URL sem id nem chega ao banco e dá 404", async () => {
    await expect(AlocarTurmaPage({ params: params("912c-manha"), searchParams: busca() })).rejects.toThrow()
    expect(lerTurmaDetalhada).not.toHaveBeenCalled()
    expect(notFound).toHaveBeenCalled()
  })

  it("id inexistente dá 404", async () => {
    lerTurmaDetalhada.mockResolvedValue(null)
    await expect(AlocarTurmaPage({ params: params("999-x"), searchParams: busca() })).rejects.toThrow()
    expect(lerTurmaDetalhada).toHaveBeenCalledWith(999)
    expect(notFound).toHaveBeenCalled()
    expect(lerSugestoes).not.toHaveBeenCalled()
  })

  it("slug velho redireciona para a URL de alocar certa, com os filtros", async () => {
    lerTurmaDetalhada.mockResolvedValue(turma("211C Manhã"))
    await expect(AlocarTurmaPage({ params: params("12-velho"), searchParams: busca({ bloco: "2" }) })).rejects.toThrow()
    expect(redirect).toHaveBeenCalledWith("/alocacao/turmas/12-211c-manha/alocar?bloco=2")
    expect(lerSugestoes).not.toHaveBeenCalled()
  })

  it("lê as sugestões com os filtros da URL e dá ao painel a turma, os blocos com sala, os itens e as três ações", async () => {
    lerTurmaDetalhada.mockResolvedValue(turma("211C Manhã"))
    const elemento = (await AlocarTurmaPage({
      params: params("12-211c-manha"),
      searchParams: busca({ bloco: "2", capacidade: "40", item: "Projetor" }),
    })) as ReactElement<{ children: ReactElement<PropsDoPainel> }>
    expect(redirect).not.toHaveBeenCalled()
    expect(lerSugestoes).toHaveBeenCalledWith(12, undefined, { blocoId: 2, capacidadeMinima: 40, itens: ["Projetor"] })
    const props = elemento.props.children.props
    expect(props.turma.id).toBe(12)
    expect(props.sugestoes).toBe(sugestoes)
    expect(props.filtros).toEqual({ blocoId: 2, capacidadeMinima: 40, itens: ["Projetor"] })
    expect(props.opcoes.blocos.map((b) => b.id)).toEqual([2])
    expect(props.opcoes.itens).toEqual(["Projetor"])
    expect(Object.keys(props.acoes).sort()).toEqual(["alocar", "previa", "trocar"])
    for (const acao of Object.values(props.acoes)) expect(typeof acao).toBe("function")
  })

  it("falha ao ler as sugestões vira aviso, sem quebrar a página", async () => {
    lerTurmaDetalhada.mockResolvedValue(turma("211C Manhã"))
    lerSugestoes.mockRejectedValue(new Error("banco fora"))
    const elemento = (await AlocarTurmaPage({ params: params("12-211c-manha"), searchParams: busca() })) as ReactElement<{
      titulo: string
    }>
    expect(elemento.props.titulo).toBe("Não deu para ler as salas para a turma.")
  })

  it("sai o generateStaticParams do fixture", () => {
    expect((pagina as Record<string, unknown>).generateStaticParams).toBeUndefined()
  })

  it("o título diz alocação ou troca pelo que a turma tem", async () => {
    lerTurmaDetalhada.mockResolvedValue(turma("211C Manhã"))
    expect((await pagina.generateMetadata({ params: params("12-211c-manha") })).title).toBe("Alocação da 211C")
    lerTurmaDetalhada.mockResolvedValue(turma("211C Manhã", { id: 1, codigo: "BPRI-1-24", capacidade: 40 }))
    expect((await pagina.generateMetadata({ params: params("12-211c-manha") })).title).toBe("Troca de sala da 211C")
    lerTurmaDetalhada.mockResolvedValue(null)
    expect((await pagina.generateMetadata({ params: params("999-x") })).title).toBe("Alocação")
  })
})
