import { describe, expect, it } from "vitest"

import { filtrosDasExcecoes, urlDasExcecoes } from "./exceptions-filters"

describe("filtrosDasExcecoes", () => {
  it("sem nada na URL, as ativas", () => {
    expect(filtrosDasExcecoes({})).toEqual({ situacao: "ativas" })
  })

  it("lê a situação, o tipo, o período e a busca", () => {
    expect(filtrosDasExcecoes({ situacao: "todas", tipo: "turma_fora", de: "2026-03-01", ate: "2026-03-31", q: " visita " })).toEqual({
      situacao: "todas",
      tipo: "turma_fora",
      de: "2026-03-01",
      ate: "2026-03-31",
      busca: "visita",
    })
  })

  it("ignora o que não vale, e o tipo de eventualidade que não é exceção", () => {
    expect(filtrosDasExcecoes({ situacao: "apagadas", tipo: "troca_na_data", de: "2026-02-30", ate: "x", q: "  " })).toEqual({ situacao: "ativas" })
  })

  it("período invertido fica só com o início", () => {
    expect(filtrosDasExcecoes({ de: "2026-04-10", ate: "2026-04-01" })).toEqual({ situacao: "ativas", de: "2026-04-10" })
  })
})

describe("urlDasExcecoes", () => {
  it("escreve só o que foi escolhido; as ativas são o padrão", () => {
    expect(urlDasExcecoes({ situacao: "ativas" })).toBe("")
    expect(urlDasExcecoes({ situacao: "desfeitas", tipo: "aula_nao_ocorre", de: "2026-03-01", busca: "931C" })).toBe(
      "situacao=desfeitas&tipo=aula_nao_ocorre&de=2026-03-01&q=931C",
    )
  })
})
