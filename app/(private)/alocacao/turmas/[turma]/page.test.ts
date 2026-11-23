import type { alocacao } from "@aloca/contracts"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { lerTurmaDetalhada, lerFaixasDoTurno, notFound, redirect } = vi.hoisted(() => ({
  lerTurmaDetalhada: vi.fn(),
  lerFaixasDoTurno: vi.fn(async () => []),
  // Como no Next: as duas lançam e interrompem a renderização.
  notFound: vi.fn(() => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404")
  }),
  redirect: vi.fn((para: string) => {
    throw new Error(`NEXT_REDIRECT;${para}`)
  }),
}))
vi.mock("@/lib/turmas/dados", () => ({ lerTurmaDetalhada, lerFaixasDoTurno }))
vi.mock("next/navigation", () => ({ notFound, redirect, unstable_rethrow: vi.fn() }))

import DetalheTurmaPage, * as pagina from "./page"

const params = (turma: string) => Promise.resolve({ turma })

/** Só o que a rota e o título leem; o resto da turma não importa aqui. */
const turma = (nome: string) => ({ id: 12, nome, turno: { id: 1, nome: "Manhã" } }) as alocacao.TurmaDetalhada

beforeEach(() => vi.clearAllMocks())

describe("rota de detalhe da turma", () => {
  it("id inexistente dá 404", async () => {
    lerTurmaDetalhada.mockResolvedValue(null)
    await expect(DetalheTurmaPage({ params: params("999-nao-existe") })).rejects.toThrow()
    expect(lerTurmaDetalhada).toHaveBeenCalledWith(999)
    expect(notFound).toHaveBeenCalled()
  })

  it("URL sem id nem chega ao banco e dá 404", async () => {
    await expect(DetalheTurmaPage({ params: params("912c-manha") })).rejects.toThrow()
    expect(lerTurmaDetalhada).not.toHaveBeenCalled()
    expect(notFound).toHaveBeenCalled()
  })

  it("slug velho redireciona para a URL certa", async () => {
    lerTurmaDetalhada.mockResolvedValue(turma("211C Manhã"))
    await expect(DetalheTurmaPage({ params: params("12-velho") })).rejects.toThrow()
    expect(redirect).toHaveBeenCalledWith("/alocacao/turmas/12-211c-manha")
  })

  it("a URL certa abre a turma sem redirecionar", async () => {
    lerTurmaDetalhada.mockResolvedValue(turma("211C Manhã"))
    await expect(DetalheTurmaPage({ params: params("12-211c-manha") })).resolves.toBeTruthy()
    expect(redirect).not.toHaveBeenCalled()
    expect(notFound).not.toHaveBeenCalled()
    expect(lerFaixasDoTurno).toHaveBeenCalledWith(1)
  })

  it("sai o generateStaticParams do fixture", () => {
    expect((pagina as Record<string, unknown>).generateStaticParams).toBeUndefined()
  })

  it("dá à página o código da turma, não o slug", async () => {
    lerTurmaDetalhada.mockResolvedValue(turma("211C Manhã"))
    const metadata = await pagina.generateMetadata({ params: params("12-211c-manha") })
    expect(metadata.title).toBe("211C · Turmas")
  })

  it("não inventa título para turma que não existe", async () => {
    lerTurmaDetalhada.mockResolvedValue(null)
    const metadata = await pagina.generateMetadata({ params: params("999-x") })
    expect(metadata.title).toBe("Turma")
  })
})
