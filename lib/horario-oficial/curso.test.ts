import { describe, expect, it } from "vitest"

import { sugerirSigla } from "./curso"

describe("sugerirSigla", () => {
  it("deriva do nome próprio do curso, sem acento, em maiúsculas e em no máximo 8", () => {
    // criarCurso aceita 2 a 8 caracteres [A-Z0-9]: o teto é do cadastro, não nosso.
    expect(sugerirSigla("ELETROTÉNICA")).toBe("ELETROTE")
  })

  it("salta as palavras que não identificam o curso", () => {
    expect(sugerirSigla("CURSO SUPERIOR DE TECNOLOGIA EM REDES DE COMPUTADORES")).toBe("REDES")
    expect(sugerirSigla("LICENCIATURA EM QUÍMICA")).toBe("QUIMICA")
  })

  it("devolve sempre algo que o cadastro aceita, até para nome vazio ou curto", () => {
    for (const nome of ["CIÊNCIAS BIOLÓGICAS", "BACHARELADO ENGENHARIA ELÉTRICA", "A", "", "   "]) {
      expect(sugerirSigla(nome)).toMatch(/^[A-Z0-9]{2,8}$/)
    }
  })

  it("quando sobra só palavra genérica, usa o próprio nome em vez de inventar", () => {
    expect(sugerirSigla("CURSO DE")).toBe("CURSO")
  })

  it("nunca devolve acento nem caractere que o cadastro recusaria", () => {
    expect(sugerirSigla("MANUTENÇÃO ELETROMECÂNICA")).toBe("MANUTENC")
  })
})
