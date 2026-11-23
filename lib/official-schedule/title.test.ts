import { describe, expect, it } from "vitest"
import { parseTitle } from "../official-schedule/title"

const cases: [string, Partial<ReturnType<typeof parseTitle>>][] = [
  // Código NNN+letra é técnico integrado: o próprio código diz (curso, turno, ano, subturma).
  ["EDIFICAÇÕES - 213A", { type: "turma", curso: "EDIFICAÇÕES", nivel: "Técnico integrado", identifier: "213A", reoffer: false }],
  ["DESENVOLVIMENTO DE SISTEMAS-923A", { type: "turma", curso: "DESENVOLVIMENTO DE SISTEMAS", nivel: "Técnico integrado", identifier: "923A", reoffer: false }],
  ["PROEJA EM ARTESANATO - 1º P", { type: "turma", curso: "ARTESANATO", nivel: "PROEJA", identifier: "1º Período", reoffer: false }],
  ["SUBSEQUENTE EM MECÂNICA-631C", { type: "turma", curso: "MECÂNICA", nivel: "Subsequente", identifier: "631C", reoffer: false }],
  ["LICENCIATURA EM QUÍMICA - REOFERTA", { type: "turma", curso: "QUÍMICA", nivel: "Superior", identifier: "Reoferta", reoffer: true }],
  ["LIC. EM CIÊNCIAS BIOLÓGICAS - 2º Período", { type: "turma", curso: "CIÊNCIAS BIOLÓGICAS", nivel: "Superior", identifier: "2º Período", reoffer: false }],
  ["BACHARELADO EM ENGENHARIA CIVIL - 5º P", { type: "turma", curso: "ENGENHARIA CIVIL", nivel: "Superior", identifier: "5º Período", reoffer: false }],
  ["CURSO DE ARTESANATO", { type: "capa", curso: "ARTESANATO", nivel: null, identifier: "", reoffer: false }],
  ["CURSOS SUBSEQUENTES", { type: "capa", curso: "", nivel: "Subsequente", identifier: "", reoffer: false }],
  ["COORDENAÇÃO DE SEGURANÇA DO TRABALHO", { type: "capa", curso: "SEGURANÇA DO TRABALHO", nivel: null, identifier: "", reoffer: false }],
  ["LICENCIATURA EM CIÊNCIAS BIOLÓGICAS", { type: "capa", curso: "CIÊNCIAS BIOLÓGICAS", nivel: "Superior", identifier: "", reoffer: false }],
  ["SISTEMAS DE INFORMAÇÃO - ELETIVAS", { type: "turma", curso: "SISTEMAS DE INFORMAÇÃO", nivel: null, identifier: "ELETIVAS", reoffer: false }],
  // Sem "BACHARELADO" escrito, o período é o que separa superior de técnico.
  ["ALIMENTOS - 1º Período", { type: "turma", curso: "ALIMENTOS", nivel: "Superior", identifier: "1º Período", reoffer: false }],
  ["SUBSEQUENTE EM ELETROTÉNICA-431C", { type: "turma", curso: "ELETROTÉNICA", nivel: "Subsequente", identifier: "431C", reoffer: false }],
]

describe("interpretarTitulo", () => {
  for (const [title, expected] of cases) {
    it(`lê "${title}"`, () => {
      const r = parseTitle(title) as unknown as Record<string, unknown>
      for (const [field, value] of Object.entries(expected)) expect(r[field]).toBe(value)
    })
  }

  it("o nome da turma e o titulo inteiro, normalizado em espacos", () => {
    expect(parseTitle("ALIMENTOS - 1º Período").schoolClassName).toBe("ALIMENTOS - 1º Período")
    expect(parseTitle("PROEJA EM ARTESANATO - 2º P").schoolClassName).toBe("PROEJA EM ARTESANATO - 2º P")
    expect(parseTitle("DESENVOLVIMENTO   DE   SISTEMAS-923A").schoolClassName).toBe(
      "DESENVOLVIMENTO DE SISTEMAS-923A",
    )
  })

  it("titulo vazio nao explode", () => {
    expect(parseTitle("").type).toBe("capa")
  })
})

describe("nivelDe pelo formato do título", () => {
  it("código de turma é técnico integrado, período é superior", () => {
    expect(parseTitle("ESTRADAS - 511C").nivel).toBe("Técnico integrado")
    expect(parseTitle("HOTELARIA - 2º P").nivel).toBe("Superior")
    expect(parseTitle("DESIGN DE INTERIORES - 3º Período").nivel).toBe("Superior")
  })

  it("a palavra do documento vence o formato do código", () => {
    expect(parseTitle("SUBSEQUENTE EM MECÂNICA-611C").levelByWord).toBe(true)
    expect(parseTitle("MECÂNICA - 611C").levelByWord).toBe(false)
  })

  it("nada inventa nível quando o título não é turma nem período", () => {
    expect(parseTitle("SISTEMAS DE INFORMAÇÃO - ELETIVAS").nivel).toBeNull()
    expect(parseTitle("COORDENAÇÃO DE QUÍMICA").nivel).toBeNull()
  })
})
