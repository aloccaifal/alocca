import { describe, expect, it } from "vitest"

import { diaUtilVizinho, diasDaSemana, filtrosDaUrl, segundaDaSemana, urlDosFiltros } from "./agenda-filters"

describe("filtros da agenda na URL", () => {
  it("sem nada, é o dia de hoje e o primeiro turno: a URL fica vazia", () => {
    expect(filtrosDaUrl({})).toEqual({ modo: "dia" })
    expect(urlDosFiltros({ modo: "dia" })).toBe("")
  })

  it("lê e escreve os filtros", () => {
    const f = filtrosDaUrl({ modo: "semana", data: "2026-04-15", turno: "2", bloco: "3", turma: "7", sala: "9" })
    expect(f).toEqual({ modo: "semana", data: "2026-04-15", turnoId: 2, blocoId: 3, turmaId: 7, salaId: 9 })
    expect(filtrosDaUrl(Object.fromEntries(new URLSearchParams(urlDosFiltros(f))))).toEqual(f)
  })

  it("ignora o que não vale", () => {
    expect(filtrosDaUrl({ data: "2026-13-01" })).toEqual({ modo: "dia" })
    expect(filtrosDaUrl({ modo: "ano", data: "15/04", turno: "x", bloco: "0", turma: "-1" })).toEqual({ modo: "dia" })
  })
})

describe("datas da semana", () => {
  it("a segunda e os cinco dias úteis, de qualquer dia da semana", () => {
    expect(segundaDaSemana("2026-04-15")).toBe("2026-04-13")
    expect(segundaDaSemana("2026-04-19")).toBe("2026-04-13")
    expect(diasDaSemana("2026-04-15")).toEqual(["2026-04-13", "2026-04-14", "2026-04-15", "2026-04-16", "2026-04-17"])
  })

  it("o dia útil vizinho pula o fim de semana; a semana anda de 7 em 7", () => {
    expect(diaUtilVizinho("2026-04-17", 1)).toBe("2026-04-20")
    expect(diaUtilVizinho("2026-04-20", -1)).toBe("2026-04-17")
    expect(diaUtilVizinho("2026-04-15", 7)).toBe("2026-04-22")
  })
})
