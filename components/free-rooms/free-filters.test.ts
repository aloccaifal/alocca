import { describe, expect, it } from "vitest"

import { buscaDaUrl, linkDeReserva, urlDaBusca } from "./free-filters"

describe("busca de salas livres na URL", () => {
  it("sem nada, não escolhe nada: a página usa hoje, o primeiro turno e as duas primeiras faixas", () => {
    expect(buscaDaUrl({})).toEqual({ faixas: [], itens: [] })
  })

  it("lê a data, o turno, as faixas, os participantes, o bloco e os itens", () => {
    expect(buscaDaUrl({ data: "2026-04-15", turno: "2", faixas: "3,1", participantes: "30", bloco: "4", item: ["Projetor", "Ar-condicionado"] })).toEqual({
      data: "2026-04-15",
      turnoId: 2,
      faixas: [1, 3],
      participantes: 30,
      blocoId: 4,
      itens: ["Projetor", "Ar-condicionado"],
    })
  })

  it("ignora o que não vale, em vez de recusar a página", () => {
    expect(buscaDaUrl({ data: "15/04/2026", turno: "abc", faixas: "x,2,2,0,-1", participantes: "0", bloco: "-3", item: [" ", ""] })).toEqual({ faixas: [2], itens: [] })
  })

  it("só a URL com a marca de busca enviada pede a consulta", () => {
    expect(buscaDaUrl({}).enviada).toBeUndefined()
    expect(buscaDaUrl({ buscar: "1" }).enviada).toBe(true)
    expect(urlDaBusca({ faixas: [], itens: [], enviada: true })).toBe("buscar=1")
  })

  it("ignora data que não existe no calendário", () => {
    expect(buscaDaUrl({ data: "2026-02-30" })).toEqual({ faixas: [], itens: [] })
  })

  it("escreve só o que foi escolhido, e lê de volta", () => {
    const busca = { data: "2026-04-15", turnoId: 1, faixas: [1, 2], participantes: 30, itens: ["Projetor"] }
    expect(urlDaBusca(busca)).toBe("data=2026-04-15&turno=1&faixas=1%2C2&participantes=30&item=Projetor")
    expect(buscaDaUrl(Object.fromEntries(new URLSearchParams(urlDaBusca(busca))))).toEqual({ ...busca, faixas: [1, 2] })
    expect(urlDaBusca({ faixas: [], itens: [] })).toBe("")
  })

  it("o link de reserva leva a sala, a data, o turno e as faixas", () => {
    expect(linkDeReserva({ sala: "BPRI-1-01", data: "2026-04-15", turno: "Manhã", faixas: [1, 2] })).toBe(
      "/salas/reservas?nova=1&sala=BPRI-1-01&data=2026-04-15&turno=Manh%C3%A3&faixas=1%2C2",
    )
  })
})
