import { describe, expect, it } from "vitest"

import { nomeDoArquivo, urlDoMapa } from "./export-logic"

describe("nomeDoArquivo", () => {
  it("nomeia o mapa inteiro pelo semestre", () => {
    expect(nomeDoArquivo({ formato: "pdf", escopo: "completo", filtros: {}, semestre: "2026.1" })).toBe("mapa_salas_2026.1.pdf")
  })

  it("põe o filtro no nome da planilha filtrada", () => {
    expect(nomeDoArquivo({ formato: "csv", escopo: "filtro", filtros: { bloco: "Bloco Principal", curso: "Informática", turno: "Manhã" }, semestre: "2026.1" })).toBe(
      "mapa_salas_2026.1_bloco_principal_informatica_manha.csv",
    )
  })

  it("ignora o que não está filtrado", () => {
    expect(nomeDoArquivo({ formato: "csv", escopo: "filtro", filtros: { turno: "Noite" }, semestre: "2026.1" })).toBe("mapa_salas_2026.1_noite.csv")
  })
})

describe("urlDoMapa", () => {
  it("pede o mapa inteiro só com o formato", () => {
    expect(urlDoMapa("pdf", {})).toBe("/api/documentos/mapa?formato=pdf")
  })

  it("leva os filtros pelos ids do banco", () => {
    expect(urlDoMapa("xlsx", { blocoId: 2, cursoId: 5, turnoId: 1 })).toBe("/api/documentos/mapa?formato=xlsx&bloco=2&curso=5&turno=1")
  })
})
