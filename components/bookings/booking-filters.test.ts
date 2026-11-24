import { describe, expect, it } from "vitest"

import { filtrosDaUrl, pedidoDaLista, prefillDaUrl, urlDosFiltros } from "./booking-filters"

describe("filtros das reservas na URL", () => {
  it("sem nada, mostra as ativas, na primeira página", () => {
    expect(filtrosDaUrl({})).toEqual({ situacao: "ativa", pagina: 1, porPagina: 10 })
    expect(urlDosFiltros(filtrosDaUrl({}))).toBe("")
  })

  it("lê e escreve os filtros", () => {
    const f = filtrosDaUrl({ situacao: "todas", busca: " Silva ", de: "2026-04-01", ate: "2026-05-01", turno: "2", finalidade: "evento", pagina: "3", porPagina: "25" })
    expect(f).toEqual({ situacao: "todas", busca: "Silva", de: "2026-04-01", ate: "2026-05-01", turnoId: 2, finalidade: "evento", pagina: 3, porPagina: 25 })
    expect(filtrosDaUrl(Object.fromEntries(new URLSearchParams(urlDosFiltros(f))))).toEqual(f)
  })

  it("ignora o que não vale", () => {
    expect(filtrosDaUrl({ situacao: "x", de: "ontem", turno: "-1", finalidade: "festa", pagina: "0", porPagina: "7" })).toEqual({ situacao: "ativa", pagina: 1, porPagina: 10 })
  })

  it("ignora datas que não existem no calendário", () => {
    expect(filtrosDaUrl({ de: "2026-02-30", ate: "2026-13-01" })).toEqual({ situacao: "ativa", pagina: 1, porPagina: 10 })
    expect(prefillDaUrl({ nova: "1", data: "2026-02-30" })).toEqual({ faixas: [] })
  })

  it("o pedido ao serviço: 'todas' não filtra a situação", () => {
    expect(pedidoDaLista({ situacao: "todas", pagina: 2, porPagina: 10 })).toEqual({ pagina: 2, porPagina: 10 })
    expect(pedidoDaLista({ situacao: "cancelada", busca: "x", turnoId: 1, pagina: 1, porPagina: 10 })).toEqual({ situacao: "cancelada", busca: "x", turnoId: 1, pagina: 1, porPagina: 10 })
  })

  it("o preenchimento vindo de Salas livres só existe com nova=1", () => {
    expect(prefillDaUrl({ sala: "BPRI-1-01" })).toBeUndefined()
    expect(prefillDaUrl({ nova: "1", sala: "BPRI-1-01", data: "2026-04-15", turno: "Manhã", faixas: "2,1,x" })).toEqual({ sala: "BPRI-1-01", data: "2026-04-15", turno: "Manhã", faixas: [1, 2] })
    expect(prefillDaUrl({ nova: "1" })).toEqual({ faixas: [] })
  })
})
