import { describe, expect, it } from "vitest"
import { hrefDaTurma, idDaRota, resolverRota, slugDaTurma } from "./url"

const turma = { id: 12, nome: "211C Manhã" }

describe("url da turma", () => {
  it("gera o slug sem acento nem símbolos", () => {
    expect(slugDaTurma("PROEJA EM ARTESANATO - 1º P Manhã")).toBe("proeja-em-artesanato-1-p-manha")
  })

  it("monta o href com id e slug", () => {
    expect(hrefDaTurma(turma)).toBe("/alocacao/turmas/12-211c-manha")
    expect(hrefDaTurma(turma, "alocar")).toBe("/alocacao/turmas/12-211c-manha/alocar")
  })

  it("extrai o id da rota", () => {
    expect(idDaRota("12-211c-manha")).toBe(12)
    expect(idDaRota("12")).toBe(12)
    expect(idDaRota("abc")).toBeNull()
    expect(idDaRota("0-x")).toBeNull()
    expect(idDaRota("")).toBeNull()
  })

  it("resolve a rota", () => {
    expect(resolverRota("12-nome-velho", turma)).toEqual({ tipo: "redirect", para: "/alocacao/turmas/12-211c-manha" })
    expect(resolverRota("12-211c-manha", turma)).toEqual({ tipo: "ok" })
    expect(resolverRota("12", turma)).toEqual({ tipo: "redirect", para: "/alocacao/turmas/12-211c-manha" })
    expect(resolverRota("12-x", null)).toEqual({ tipo: "404" })
  })
})
