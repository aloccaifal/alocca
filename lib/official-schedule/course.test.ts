import { describe, expect, it } from "vitest"

import { suggestExistingCourse, suggestAcronym } from "../official-schedule/course"

describe("sugerirSigla", () => {
  it("deriva do nome próprio do curso, sem acento, em maiúsculas e em no máximo 8", () => {
    // criarCurso aceita 2 a 8 caracteres [A-Z0-9]: o teto é do cadastro, não nosso.
    expect(suggestAcronym("ELETROTÉNICA")).toBe("ELETROTE")
  })

  it("salta as palavras que não identificam o curso", () => {
    expect(suggestAcronym("CURSO SUPERIOR DE TECNOLOGIA EM REDES DE COMPUTADORES")).toBe("REDES")
    expect(suggestAcronym("LICENCIATURA EM QUÍMICA")).toBe("QUIMICA")
  })

  it("devolve sempre algo que o cadastro aceita, até para nome vazio ou curto", () => {
    for (const name of ["CIÊNCIAS BIOLÓGICAS", "BACHARELADO ENGENHARIA ELÉTRICA", "A", "", "   "]) {
      expect(suggestAcronym(name)).toMatch(/^[A-Z0-9]{2,8}$/)
    }
  })

  it("quando sobra só palavra genérica, usa o próprio nome em vez de inventar", () => {
    expect(suggestAcronym("CURSO DE")).toBe("CURSO")
  })

  it("nunca devolve acento nem caractere que o cadastro recusaria", () => {
    expect(suggestAcronym("MANUTENÇÃO ELETROMECÂNICA")).toBe("MANUTENC")
  })
})

describe("sugerirCursoExistente", () => {
  const REGISTRY = [
    { nome: "Desenvolvimento de Sistemas" },
    { nome: "Edificações" },
    { nome: "Eletrotécnica" },
    { nome: "Engenharia Civil" },
    { nome: "Gestão de Turismo" },
    { nome: "Letras" },
    { nome: "Química" },
  ]
  const nameOf = (s: string) => suggestExistingCourse(s, REGISTRY)?.nome ?? null

  it("reconhece o curso escrito no PDF sem uma letra", () => {
    expect(nameOf("ELETROTÉNICA")).toBe("Eletrotécnica")
  })

  it("reconhece quando o cadastro abrevia o nome do PDF", () => {
    expect(nameOf("LETRAS/ PORTUGUÊS")).toBe("Letras")
  })

  it("não casa por uma palavra compartilhada: sistemas de informação não é desenvolvimento", () => {
    expect(nameOf("SISTEMAS DE INFORMAÇÃO")).toBeNull()
  })

  it("não casa cursos parecidos que são outros cursos", () => {
    expect(nameOf("ELETRÔNICA")).toBeNull()
    expect(nameOf("MECÂNICA")).toBeNull()
    expect(nameOf("CIÊNCIAS BIOLÓGICAS")).toBeNull()
    expect(nameOf("FÍSICA")).toBeNull()
  })
})
