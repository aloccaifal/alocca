import { describe, expect, it } from "vitest"

import { pendencias, tipos } from "./backlog-data"

import {
  contarPorTipo,
  emOrdem,
  filtrarPorCursoETurno,
  paginaDe,
  proximaOrdem,
  rotuloTotalPendencias,
  TODAS,
} from "./logic"

describe("contarPorTipo", () => {
  it("counts every type over the whole fixture, matching the prototype", () => {
    expect(contarPorTipo(pendencias)).toEqual({
      "turma-sem-sala": 3,
      "acima-capacidade": 1,
      "aula-sem-sala": 7,
      "laboratorio-sem-sala": 0,
      "conflito-horario": 2,
      "eventualidade-sem-ocorrencia": 1,
      "sem-estimativa": 1,
    })
  })

  it("counts only what survives the other filters", () => {
    const noite = filtrarPorCursoETurno(pendencias, TODAS, "Noite")
    expect(contarPorTipo(noite)["aula-sem-sala"]).toBe(0)
    expect(contarPorTipo(noite)["turma-sem-sala"]).toBe(1)
  })
})

describe("filtrarPorCursoETurno", () => {
  it("keeps everything when both filters are the neutral option", () => {
    expect(filtrarPorCursoETurno(pendencias, TODAS, TODAS).length).toBe(15)
  })

  it("filters by course", () => {
    const quimica = filtrarPorCursoETurno(pendencias, "Química", TODAS)
    expect(quimica.map((p) => p.id)).toEqual(["aula-711c-quimica"])
  })

  it("filters by shift", () => {
    expect(
      filtrarPorCursoETurno(pendencias, TODAS, "Tarde").every(
        (p) => p.turno === "Tarde",
      ),
    ).toBe(true)
  })

  it("combines both filters", () => {
    expect(
      filtrarPorCursoETurno(pendencias, "Desenvolvimento de Sistemas", "Manhã")
        .map((p) => p.id)
        .sort(),
    ).toEqual(
      ["turma-911c-manha", "turma-913c-manha", "aula-912c-fisica"].sort(),
    )
    // 411C é Eletrotécnica no protótipo de Turmas; aparece no curso certo.
    expect(
      filtrarPorCursoETurno(pendencias, "Eletrotécnica", "Manhã").map((p) => p.id),
    ).toEqual(["conflito-411c"])
  })
})

describe("emOrdem", () => {
  it("keeps the prototype order when nothing is sorted", () => {
    expect(emOrdem(pendencias, null).map((p) => p.id)).toEqual(
      pendencias.map((p) => p.id),
    )
  })

  it("sorts by course ascending with pt-BR collation", () => {
    const cursos = emOrdem(pendencias, {
      coluna: "curso",
      direcao: "asc",
    })
      .map((p) => p.curso)
      .filter((c): c is string => c !== null)
    expect(cursos).toEqual([...cursos].sort(new Intl.Collator("pt-BR").compare))
  })

  it("sorts by type label and inverts on desc", () => {
    const rotulos = (lista: typeof pendencias) =>
      lista.map(
        (p) => tipos.find((t) => t.id === p.tipo)!.rotulo.toLowerCase(),
      )
    const asc = rotulos(emOrdem(pendencias, { coluna: "tipo", direcao: "asc" }))
    const desc = rotulos(
      emOrdem(pendencias, { coluna: "tipo", direcao: "desc" }),
    )
    expect(desc).toEqual([...asc].reverse())
    expect(asc[0]).toBe("acima da capacidade")
  })

  it("sorts shift by the school day, not alphabetically", () => {
    const turnos = emOrdem(pendencias, {
      coluna: "turno",
      direcao: "asc",
    }).map((p) => p.turno)
    expect(turnos).toEqual([...turnos].sort((a, b) => a === b ? 0 : ["Manhã", "Tarde", "Noite"].indexOf(a) - ["Manhã", "Tarde", "Noite"].indexOf(b)))
    expect(turnos[0]).toBe("Manhã")
    expect(turnos[turnos.length - 1]).toBe("Noite")
  })

  it("puts rows without a course last, in both directions", () => {
    for (const direcao of ["asc", "desc"] as const) {
      const cauda = emOrdem(pendencias, { coluna: "curso", direcao }).slice(-2)
      expect(cauda.every((p) => p.curso === null)).toBe(true)
    }
  })
})

describe("proximaOrdem", () => {
  it("starts ascending on a column nobody sorted", () => {
    expect(proximaOrdem(null, "turma")).toEqual({
      coluna: "turma",
      direcao: "asc",
    })
  })

  it("flips the direction on the same column", () => {
    expect(proximaOrdem({ coluna: "turma", direcao: "asc" }, "turma")).toEqual({
      coluna: "turma",
      direcao: "desc",
    })
  })

  it("drops back to the natural order on the third click", () => {
    expect(proximaOrdem({ coluna: "turma", direcao: "desc" }, "turma")).toBeNull()
  })

  it("moves to the new column ascending", () => {
    expect(proximaOrdem({ coluna: "turma", direcao: "desc" }, "turno")).toEqual({
      coluna: "turno",
      direcao: "asc",
    })
  })
})

describe("paginaDe", () => {
  it("slices the first page and reports the range", () => {
    const p = paginaDe(pendencias, 1, 10)
    expect(p.itens.length).toBe(10)
    expect(p).toMatchObject({
      inicio: 1,
      fim: 10,
      total: 15,
      totalPaginas: 2,
      paginaAtual: 1,
    })
  })

  it("slices the last page short", () => {
    const p = paginaDe(pendencias, 2, 10)
    expect(p.itens.length).toBe(5)
    expect(p.inicio).toBe(11)
    expect(p.fim).toBe(15)
  })

  it("clamps a page beyond the end instead of showing nothing", () => {
    const p = paginaDe(pendencias, 9, 10)
    expect(p.paginaAtual).toBe(2)
    expect(p.itens.length).toBe(5)
  })

  it("reports one empty page with a zero range when filters match nothing", () => {
    const p = paginaDe([], 3, 10)
    expect(p).toEqual({
      itens: [],
      inicio: 0,
      fim: 0,
      total: 0,
      totalPaginas: 1,
      paginaAtual: 1,
    })
  })

  it("recomputes pages when the page size grows", () => {
    expect(paginaDe(pendencias, 1, 25).totalPaginas).toBe(1)
  })
})

describe("rotuloTotalPendencias", () => {
  it("is singular at one and plural everywhere else", () => {
    expect(rotuloTotalPendencias(1)).toBe("1 pendência")
    expect(rotuloTotalPendencias(0)).toBe("0 pendências")
    expect(rotuloTotalPendencias(15)).toBe("15 pendências")
  })
})
