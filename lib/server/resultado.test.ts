import { Conflito, EntradaInvalida, NaoEncontrado, RegraRecusada } from "@aloca/services"
import { afterEach, describe, expect, it, vi } from "vitest"

import { redirect } from "next/navigation"

const contexto = vi.hoisted(() => ({ contextoDoUsuario: vi.fn() }))
vi.mock("./contexto", () => contexto)
vi.mock("next/cache", () => ({ refresh: vi.fn() }))

import { executarAcao, paraResultado } from "./resultado"

describe("paraResultado", () => {
  afterEach(() => vi.restoreAllMocks())

  it("erro de regra vira motivo com a mensagem do serviço", () => {
    expect(paraResultado(new RegraRecusada("A sala está desativada."))).toEqual({ ok: false, motivo: "A sala está desativada." })
  })

  it("leva a regra do serviço, para a tela pedir confirmação quando é a de capacidade", () => {
    expect(paraResultado(new RegraRecusada("São 45 alunos para 40 cadeiras.", { regra: "RN25" }))).toEqual({
      ok: false,
      motivo: "São 45 alunos para 40 cadeiras.",
      regra: "RN25",
    })
  })

  it("conflito também", () => {
    expect(paraResultado(new Conflito("A sala já está ocupada nessa faixa.")).motivo).toBe("A sala já está ocupada nessa faixa.")
  })

  it("não encontrado também", () => {
    expect(paraResultado(new NaoEncontrado("Sala não encontrada.")).motivo).toBe("Sala não encontrada.")
  })

  it("entrada inválida traz a primeira mensagem de cada campo", () => {
    const r = paraResultado(
      new EntradaInvalida({ numero: ["O número da sala são só algarismos.", "Outra"], nome: ["Informe o nome."] }, "Confira os campos."),
    )
    expect(r).toEqual({
      ok: false,
      motivo: "Confira os campos.",
      campos: { numero: "O número da sala são só algarismos.", nome: "Informe o nome." },
    })
  })

  it("erro desconhecido não vaza detalhe e vai para o log", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const erro = new Error("column x does not exist")
    expect(paraResultado(erro)).toEqual({ ok: false, motivo: "Falha ao gravar no banco.", interna: true })
    expect(log).toHaveBeenCalledWith(erro)
  })
})

describe("executarAcao: o contexto do usuário", () => {
  afterEach(() => vi.restoreAllMocks())

  it("falha ao carregar o contexto (banco fora) vira resultado, não exceção", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    contexto.contextoDoUsuario.mockRejectedValueOnce(new Error("conexão recusada"))
    expect(await executarAcao(async () => 1)).toEqual({ ok: false, motivo: "Falha ao gravar no banco.", interna: true })
  })

  it("sem sessão, o redirecionamento ao login passa adiante", async () => {
    contexto.contextoDoUsuario.mockImplementationOnce(async () => redirect("/login"))
    await expect(executarAcao(async () => 1)).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") })
  })
})
