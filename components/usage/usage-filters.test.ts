import { describe, expect, it } from "vitest"

import { buscaDosFiltros, filtrosDaBusca } from "./usage-filters"

describe("filtros do uso na URL", () => {
  it("sem nada, são as salas convencionais de todos os blocos", () => {
    expect(filtrosDaBusca({})).toEqual({ tipo: "convencional" })
  })

  it("lê o laboratório e o bloco pelo id", () => {
    expect(filtrosDaBusca({ tipo: "laboratorio", bloco: "2" })).toEqual({ tipo: "laboratorio", blocoId: 2 })
  })

  it("ignora o que não vale, em vez de recusar a página", () => {
    expect(filtrosDaBusca({ tipo: "auditorio", bloco: "abc" })).toEqual({ tipo: "convencional" })
    expect(filtrosDaBusca({ bloco: "0" })).toEqual({ tipo: "convencional" })
    expect(filtrosDaBusca({ tipo: ["laboratorio", "x"], bloco: ["3"] })).toEqual({ tipo: "laboratorio", blocoId: 3 })
  })

  it("escreve só o que foge do padrão", () => {
    expect(buscaDosFiltros({ tipo: "convencional" })).toBe("")
    expect(buscaDosFiltros({ tipo: "laboratorio", blocoId: 2 })).toBe("tipo=laboratorio&bloco=2")
    expect(buscaDosFiltros({ tipo: "convencional", blocoId: 2 })).toBe("bloco=2")
  })
})
