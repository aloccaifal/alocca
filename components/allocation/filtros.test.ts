import { describe, expect, it } from "vitest"

import { buscaDosFiltros, filtrosDaBusca, temFiltro } from "./filtros"

describe("filtrosDaBusca", () => {
  it("sem nada na URL, não filtra", () => {
    expect(filtrosDaBusca({})).toEqual({ itens: [] })
  })

  it("lê o bloco, a capacidade mínima e os itens", () => {
    expect(filtrosDaBusca({ bloco: "3", capacidade: "40", item: ["Projetor", "Ar-condicionado"] })).toEqual({
      blocoId: 3,
      capacidadeMinima: 40,
      itens: ["Projetor", "Ar-condicionado"],
    })
    expect(filtrosDaBusca({ item: "Projetor" }).itens).toEqual(["Projetor"])
  })

  it("ignora o que não é número inteiro positivo", () => {
    expect(filtrosDaBusca({ bloco: "abc", capacidade: "-2" })).toEqual({ itens: [] })
    expect(filtrosDaBusca({ bloco: "1.5", capacidade: "0" })).toEqual({ itens: [] })
    expect(filtrosDaBusca({ bloco: ["2", "3"] })).toEqual({ blocoId: 2, itens: [] })
  })

  it("ignora item vazio ou repetido", () => {
    expect(filtrosDaBusca({ item: ["", " Projetor ", "Projetor"] }).itens).toEqual(["Projetor"])
  })
})

describe("buscaDosFiltros", () => {
  it("escreve só o que filtra, e volta igual pela leitura", () => {
    const filtros = { blocoId: 3, capacidadeMinima: 40, itens: ["Projetor"] }
    const busca = buscaDosFiltros(filtros)
    expect(busca).toBe("bloco=3&capacidade=40&item=Projetor")
    const lida = Object.fromEntries(new URLSearchParams(busca))
    expect(filtrosDaBusca(lida)).toEqual(filtros)
  })

  it("sem filtro, a busca é vazia", () => {
    expect(buscaDosFiltros({ itens: [] })).toBe("")
  })
})

describe("temFiltro", () => {
  it("diz se algum filtro está posto", () => {
    expect(temFiltro({ itens: [] })).toBe(false)
    expect(temFiltro({ blocoId: 1, itens: [] })).toBe(true)
    expect(temFiltro({ capacidadeMinima: 30, itens: [] })).toBe(true)
    expect(temFiltro({ itens: ["Projetor"] })).toBe(true)
  })
})
