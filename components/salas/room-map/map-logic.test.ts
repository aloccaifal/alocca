import { describe, expect, it } from "vitest"

import { turmas } from "../classes/classes-data"
import {
  alunosDaCelula,
  linhasDoMapa,
  observacaoDaCelula,
  textoCelulaMapa,
  turmasSemSala,
} from "./map-logic"

const linha = (codigo: string) =>
  linhasDoMapa({ turmas }).find((l) => l.sala.codigo === codigo)!

describe("mapa de salas", () => {
  it("draws one line per active room", () => {
    const linhas = linhasDoMapa({ turmas })
    expect(linhas.every((l) => l.sala.situacao === "Ativa")).toBe(true)
    expect(linhas.some((l) => l.sala.codigo === "BPRI-T-01")).toBe(false)
  })

  it("keeps only the rooms of the block asked for", () => {
    const quimica = linhasDoMapa({ bloco: "BQUI", turmas })
    expect(quimica.length).toBeGreaterThan(0)
    expect(quimica.every((l) => l.sala.bloco === "BQUI")).toBe(true)
  })

  it("reads the class, the fixed use, the destination and the empty room", () => {
    expect(textoCelulaMapa(linha("BPRI-1-03").celulas.Tarde, linha("BPRI-1-03").sala)).toBe(
      "921C",
    )
    expect(
      textoCelulaMapa(linha("BPRI-1-21").celulas.Manhã, linha("BPRI-1-21").sala),
    ).toBe("Sala de projetos e monitoria")
    expect(
      textoCelulaMapa(linha("BPRI-1-03").celulas.Noite, linha("BPRI-1-03").sala),
    ).toBe("Letras")
    expect(textoCelulaMapa(linha("BPRI-1-11").celulas.Manhã, linha("BPRI-1-11").sala)).toBe(
      "livre",
    )
    expect(textoCelulaMapa(linha("BINF-1-02").celulas.Manhã, linha("BINF-1-02").sala)).toBe(
      "laboratório",
    )
  })

  it("says what needs attention in each turn", () => {
    expect(observacaoDaCelula(linha("BPRI-1-21").celulas.Manhã, linha("BPRI-1-21").sala)).toBe(
      "Uso fixo",
    )
    expect(
      observacaoDaCelula(linha("BPRI-1-03").celulas.Noite, linha("BPRI-1-03").sala),
    ).toBe("Destinada ao curso")
    expect(
      observacaoDaCelula(linha("BPRI-2-17").celulas.Noite, linha("BPRI-2-17").sala),
    ).toBe("Acima da capacidade")
    expect(
      observacaoDaCelula(linha("BINF-1-02").celulas.Tarde, linha("BINF-1-02").sala),
    ).toBe("Laboratório (horário oficial)")
  })

  it("lists the classes that still have no room", () => {
    expect(turmasSemSala({}, turmas).map((t) => t.codigo)).toEqual([
      "911C",
      "913C",
      "1º P de Gestão de Turismo",
    ])
  })

  it("narrows the classes without room to the turn asked for", () => {
    expect(turmasSemSala({ turno: "Noite" }, turmas).map((t) => t.codigo)).toEqual([
      "1º P de Gestão de Turismo",
    ])
    expect(turmasSemSala({ turno: "Tarde" }, turmas)).toEqual([])
  })

  it("keeps every class that shares the room in the turn", () => {
    /* Duas turmas de manhã na mesma sala: o mapa mostra as duas, não a primeira. */
    const duas = turmas.map((t) => (t.codigo === "412C" ? { ...t, sala: "BPRI-1-24" } : t))
    const l = linhasDoMapa({ turmas: duas }).find((x) => x.sala.codigo === "BPRI-1-24")!
    expect(l.celulas.Manhã.turmas.map((t) => t.codigo)).toEqual(["912C", "412C"])
    expect(textoCelulaMapa(l.celulas.Manhã, l.sala)).toContain("412C")
  })

  it("counts the students of every class in the room, and says when it does not fit", () => {
    const duas = turmas.map((t) => (t.codigo === "412C" ? { ...t, sala: "BPRI-1-24" } : t))
    const l = linhasDoMapa({ turmas: duas }).find((x) => x.sala.codigo === "BPRI-1-24")!
    expect(alunosDaCelula(l.celulas.Manhã)).toBe(
      l.celulas.Manhã.turmas.reduce((s, t) => s + (t.alunos ?? 0), 0),
    )
    expect(observacaoDaCelula(l.celulas.Manhã, l.sala)).toBe("Acima da capacidade")

    /* O curso de qualquer uma das duas traz a sala para o filtro. */
    const curso = turmas.find((t) => t.codigo === "412C")!.curso
    expect(
      linhasDoMapa({ curso, turmas: duas }).some((x) => x.sala.codigo === "BPRI-1-24"),
    ).toBe(true)
  })

  it("keeps a room whose course matches the filter, even in another turn", () => {
    const letras = linhasDoMapa({ curso: "Letras", turmas })
    expect(letras.length).toBeGreaterThan(0)
    expect(
      letras.every((l) =>
        ["Manhã", "Tarde", "Noite"].some((t) => l.celulas[t as "Manhã"].cursos.includes("Letras")),
      ),
    ).toBe(true)
  })
})
