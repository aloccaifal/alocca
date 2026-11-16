import { describe, expect, it } from "vitest"

import { turmas as fixture } from "../classes/classes-data"

import { htmlDoDocumento, nomeDoArquivo, tabelaDoMapa } from "./exportar-logica"
import { linhasDoMapa } from "./map-logic"

const linhas = linhasDoMapa({ turmas: fixture })
const umaLinha = linhas.slice(0, 3)

describe("nomeDoArquivo", () => {
  it("names the whole map after the semester", () => {
    expect(nomeDoArquivo({ formato: "pdf", escopo: "completo", filtros: {} })).toBe(
      "mapa_salas_2026.1.pdf",
    )
  })

  it("puts the filter in the name of a filtered sheet", () => {
    expect(
      nomeDoArquivo({
        formato: "csv",
        escopo: "filtro",
        filtros: { bloco: "BPRI", curso: "Informática", turno: "Manhã" },
      }),
    ).toBe("mapa_salas_2026.1_bpri_informatica_manha.csv")
  })

  it("ignores the filter parts that are not set", () => {
    expect(
      nomeDoArquivo({ formato: "csv", escopo: "filtro", filtros: { turno: "Noite" } }),
    ).toBe("mapa_salas_2026.1_noite.csv")
  })
})

describe("tabelaDoMapa", () => {
  it("writes one column per turn when no turn is chosen", () => {
    const t = tabelaDoMapa({ linhas: umaLinha, turno: "" })
    expect(t.colunas).toEqual(["Sala", "Cadeiras", "Manhã", "Tarde", "Noite"])
    expect(t.linhas.length).toBe(3)
    expect(t.linhas[0][0]).toBe(umaLinha[0].sala.codigo)
  })

  it("writes the per-turn columns when one turn is chosen", () => {
    const t = tabelaDoMapa({ linhas: umaLinha, turno: "Manhã" })
    expect(t.colunas).toEqual([
      "Sala",
      "Cadeiras",
      "Turma",
      "Curso",
      "Alunos considerados",
      "Observação",
    ])
  })

  it("keeps a room without chairs as unknown", () => {
    const semCadeiras = linhas.filter((l) => l.sala.cadeiras == null).slice(0, 1)
    if (!semCadeiras.length) return
    const t = tabelaDoMapa({ linhas: semCadeiras, turno: "" })
    expect(t.linhas[0][1]).toBe("?")
  })
})

describe("htmlDoDocumento", () => {
  const doc = htmlDoDocumento({
    titulo: "Salas · Turmas",
    escopo: "TODOS OS BLOCOS",
    versao: 3,
    geradaEm: "15/11/2026",
    tabela: tabelaDoMapa({ linhas: umaLinha, turno: "" }),
  })

  it("carries the institution, the scope and the version", () => {
    expect(doc).toContain("INSTITUTO FEDERAL DE ALAGOAS · CAMPUS MACEIÓ")
    expect(doc).toContain("Departamento de Apoio Acadêmico")
    expect(doc).toContain("TODOS OS BLOCOS")
    expect(doc).toContain("Versão 3 · gerada em 15/11/2026")
  })

  it("is a printable document with the table inside", () => {
    expect(doc.startsWith("<!doctype html>")).toBe(true)
    expect(doc).toContain("<table>")
    expect(doc).toContain(umaLinha[0].sala.codigo)
    expect(doc).toContain("@page")
  })

  it("escapes what comes from the data", () => {
    const sujo = htmlDoDocumento({
      titulo: "Salas",
      escopo: "",
      versao: 1,
      geradaEm: "15/11/2026",
      tabela: { colunas: ["Sala"], linhas: [["<img src=x onerror=1>"]] },
    })
    expect(sujo).not.toContain("<img src=x")
    expect(sujo).toContain("&lt;img")
  })
})
