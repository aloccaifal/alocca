import { describe, expect, it } from "vitest"
import { interpretarTitulo } from "./titulo"

const casos: [string, Partial<ReturnType<typeof interpretarTitulo>>][] = [
  // Código NNN+letra é técnico integrado: o próprio código diz (curso, turno, ano, subturma).
  ["EDIFICAÇÕES - 213A", { tipo: "turma", curso: "EDIFICAÇÕES", nivel: "Técnico integrado", identificador: "213A", reoferta: false }],
  ["DESENVOLVIMENTO DE SISTEMAS-923A", { tipo: "turma", curso: "DESENVOLVIMENTO DE SISTEMAS", nivel: "Técnico integrado", identificador: "923A", reoferta: false }],
  ["PROEJA EM ARTESANATO - 1º P", { tipo: "turma", curso: "ARTESANATO", nivel: "PROEJA", identificador: "1º Período", reoferta: false }],
  ["SUBSEQUENTE EM MECÂNICA-631C", { tipo: "turma", curso: "MECÂNICA", nivel: "Subsequente", identificador: "631C", reoferta: false }],
  ["LICENCIATURA EM QUÍMICA - REOFERTA", { tipo: "turma", curso: "QUÍMICA", nivel: "Superior", identificador: "Reoferta", reoferta: true }],
  ["LIC. EM CIÊNCIAS BIOLÓGICAS - 2º Período", { tipo: "turma", curso: "CIÊNCIAS BIOLÓGICAS", nivel: "Superior", identificador: "2º Período", reoferta: false }],
  ["BACHARELADO EM ENGENHARIA CIVIL - 5º P", { tipo: "turma", curso: "ENGENHARIA CIVIL", nivel: "Superior", identificador: "5º Período", reoferta: false }],
  ["CURSO DE ARTESANATO", { tipo: "capa", curso: "ARTESANATO", nivel: null, identificador: "", reoferta: false }],
  ["CURSOS SUBSEQUENTES", { tipo: "capa", curso: "", nivel: "Subsequente", identificador: "", reoferta: false }],
  ["COORDENAÇÃO DE SEGURANÇA DO TRABALHO", { tipo: "capa", curso: "SEGURANÇA DO TRABALHO", nivel: null, identificador: "", reoferta: false }],
  ["LICENCIATURA EM CIÊNCIAS BIOLÓGICAS", { tipo: "capa", curso: "CIÊNCIAS BIOLÓGICAS", nivel: "Superior", identificador: "", reoferta: false }],
  ["SISTEMAS DE INFORMAÇÃO - ELETIVAS", { tipo: "turma", curso: "SISTEMAS DE INFORMAÇÃO", nivel: null, identificador: "ELETIVAS", reoferta: false }],
  // Sem "BACHARELADO" escrito, o período é o que separa superior de técnico.
  ["ALIMENTOS - 1º Período", { tipo: "turma", curso: "ALIMENTOS", nivel: "Superior", identificador: "1º Período", reoferta: false }],
  ["SUBSEQUENTE EM ELETROTÉNICA-431C", { tipo: "turma", curso: "ELETROTÉNICA", nivel: "Subsequente", identificador: "431C", reoferta: false }],
]

describe("interpretarTitulo", () => {
  for (const [titulo, esperado] of casos) {
    it(`lê "${titulo}"`, () => {
      const r = interpretarTitulo(titulo) as unknown as Record<string, unknown>
      for (const [campo, valor] of Object.entries(esperado)) expect(r[campo]).toBe(valor)
    })
  }

  it("o nome da turma e o titulo inteiro, normalizado em espacos", () => {
    expect(interpretarTitulo("ALIMENTOS - 1º Período").nomeTurma).toBe("ALIMENTOS - 1º Período")
    expect(interpretarTitulo("PROEJA EM ARTESANATO - 2º P").nomeTurma).toBe("PROEJA EM ARTESANATO - 2º P")
    expect(interpretarTitulo("DESENVOLVIMENTO   DE   SISTEMAS-923A").nomeTurma).toBe(
      "DESENVOLVIMENTO DE SISTEMAS-923A",
    )
  })

  it("titulo vazio nao explode", () => {
    expect(interpretarTitulo("").tipo).toBe("capa")
  })
})

describe("nivelDe pelo formato do título", () => {
  it("código de turma é técnico integrado, período é superior", () => {
    expect(interpretarTitulo("ESTRADAS - 511C").nivel).toBe("Técnico integrado")
    expect(interpretarTitulo("HOTELARIA - 2º P").nivel).toBe("Superior")
    expect(interpretarTitulo("DESIGN DE INTERIORES - 3º Período").nivel).toBe("Superior")
  })

  it("a palavra do documento vence o formato do código", () => {
    expect(interpretarTitulo("SUBSEQUENTE EM MECÂNICA-611C").nivelPorPalavra).toBe(true)
    expect(interpretarTitulo("MECÂNICA - 611C").nivelPorPalavra).toBe(false)
  })

  it("nada inventa nível quando o título não é turma nem período", () => {
    expect(interpretarTitulo("SISTEMAS DE INFORMAÇÃO - ELETIVAS").nivel).toBeNull()
    expect(interpretarTitulo("COORDENAÇÃO DE QUÍMICA").nivel).toBeNull()
  })
})
