import { describe, expect, it } from "vitest"

import { sugerirCursoExistente, sugerirSigla } from "./curso"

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

describe("sugerirCursoExistente", () => {
  const CADASTRO = [
    { nome: "Desenvolvimento de Sistemas" },
    { nome: "Edificações" },
    { nome: "Eletrotécnica" },
    { nome: "Engenharia Civil" },
    { nome: "Gestão de Turismo" },
    { nome: "Letras" },
    { nome: "Química" },
  ]
  const nomeDe = (s: string) => sugerirCursoExistente(s, CADASTRO)?.nome ?? null

  it("reconhece o curso escrito no PDF sem uma letra", () => {
    expect(nomeDe("ELETROTÉNICA")).toBe("Eletrotécnica")
  })

  it("reconhece quando o cadastro abrevia o nome do PDF", () => {
    expect(nomeDe("LETRAS/ PORTUGUÊS")).toBe("Letras")
  })

  it("não casa por uma palavra compartilhada: sistemas de informação não é desenvolvimento", () => {
    expect(nomeDe("SISTEMAS DE INFORMAÇÃO")).toBeNull()
  })

  it("não casa cursos parecidos que são outros cursos", () => {
    expect(nomeDe("ELETRÔNICA")).toBeNull()
    expect(nomeDe("MECÂNICA")).toBeNull()
    expect(nomeDe("CIÊNCIAS BIOLÓGICAS")).toBeNull()
    expect(nomeDe("FÍSICA")).toBeNull()
  })
})
