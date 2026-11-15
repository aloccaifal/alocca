import { describe, expect, it } from "vitest"

import { TODAS } from "../shared/filter-neutral"
import { situacaoDaTurma, turmas, turmasTotal } from "./classes-data"
import {
  combinaComBusca,
  emOrdem,
  filtrarTurmas,
  type FiltroTurmas,
  proximaOrdem,
  rotuloTotalTurmas,
} from "./logic"

const semFiltro: FiltroTurmas = {
  termo: "",
  curso: TODAS,
  turno: TODAS,
  situacao: TODAS,
}

const codigos = (lista: typeof turmas) => lista.map((t) => t.codigo)

describe("fixture", () => {
  it("has the 21 turmas the screen announces", () => {
    expect(turmasTotal).toBe(21)
  })

  it("keeps the prototype order on the first page", () => {
    expect(codigos(turmas.slice(0, 10))).toEqual([
      "911C",
      "912C",
      "211C",
      "411C",
      "711C",
      "913C",
      "921C",
      "221C",
      "421C",
      "721C",
    ])
  })

  it("agrees with the pendências count of turmas without a room", () => {
    const semSala = turmas
      .filter((t) => situacaoDaTurma(t) === "sem-sala")
      .map((t) => t.codigo)
    expect(semSala).toEqual(["911C", "913C", "1º P de Gestão de Turismo"])
  })
})

describe("combinaComBusca", () => {
  it("matches the class code ignoring case", () => {
    const achadas = turmas.filter((t) => combinaComBusca(t, "911c"))
    expect(codigos(achadas)).toEqual(["911C"])
  })

  it("matches the course ignoring accents", () => {
    const achadas = turmas.filter((t) => combinaComBusca(t, "quimica"))
    expect(codigos(achadas).sort()).toEqual(["711C", "712C", "721C", "722C"])
  })

  it("matches the reference room", () => {
    expect(codigos(turmas.filter((t) => combinaComBusca(t, "bpri-1-04")))).toEqual(
      ["211C", "221C"],
    )
  })

  it("treats blank text as no search", () => {
    expect(turmas.every((t) => combinaComBusca(t, "   "))).toBe(true)
  })
})

describe("filtrarTurmas", () => {
  it("keeps everything with no filter", () => {
    expect(filtrarTurmas(turmas, semFiltro)).toHaveLength(21)
  })

  it("filters by course", () => {
    const filtradas = filtrarTurmas(turmas, { ...semFiltro, curso: "Edificações" })
    expect(filtradas.every((t) => t.curso === "Edificações")).toBe(true)
    expect(filtradas.length).toBeGreaterThan(0)
  })

  it("filters by shift", () => {
    const filtradas = filtrarTurmas(turmas, { ...semFiltro, turno: "Noite" })
    expect(filtradas.every((t) => t.turno === "Noite")).toBe(true)
  })

  it("filters by situation", () => {
    expect(
      codigos(filtrarTurmas(turmas, { ...semFiltro, situacao: "sem-sala" })),
    ).toEqual(["911C", "913C", "1º P de Gestão de Turismo"])
  })

  it("combines search with the other filters", () => {
    const filtradas = filtrarTurmas(turmas, {
      termo: "química",
      curso: TODAS,
      turno: "Tarde",
      situacao: "alocada",
    })
    expect(codigos(filtradas)).toEqual(["721C", "722C"])
    expect(filtradas.every((t) => t.turno === "Tarde" && t.sala)).toBe(true)
  })

  it("searches only what the field promises: turma, curso e sala", () => {
    // "Técnico" é nível do curso, e o campo não promete buscar por ele.
    expect(filtrarTurmas(turmas, { ...semFiltro, termo: "técnico" })).toEqual([])
  })
})

describe("emOrdem", () => {
  it("keeps the fixture order with no sort", () => {
    expect(emOrdem(turmas, null)).toBe(turmas)
  })

  it("sorts students numerically and keeps unknown counts last", () => {
    const asc = emOrdem(turmas, { coluna: "alunos", direcao: "asc" })
    expect(asc[asc.length - 1].codigo).toBe("1º P de Gestão de Turismo")
    expect(asc[0].alunos).toBe(22)
  })

  it("keeps unknown counts last when sorting descending too", () => {
    const desc = emOrdem(turmas, { coluna: "alunos", direcao: "desc" })
    expect(desc[desc.length - 1].codigo).toBe("1º P de Gestão de Turismo")
    expect(desc[0].alunos).toBe(45)
  })

  it("orders shifts by the school day, not alphabetically", () => {
    const asc = emOrdem(turmas, { coluna: "turno", direcao: "asc" })
    expect(asc.slice(0, 2).every((t) => t.turno === "Manhã")).toBe(true)
    expect(asc[asc.length - 1].turno).toBe("Noite")
  })

  it("puts classes without a room first when sorting by situation", () => {
    const asc = emOrdem(turmas, { coluna: "situacao", direcao: "asc" })
    expect(situacaoDaTurma(asc[0])).toBe("sem-sala")
  })

  it("sorts the code with pt-BR collation, strings not numbers", () => {
    const asc = emOrdem(turmas, { coluna: "codigo", direcao: "asc" })
    expect(codigos(asc.slice(0, 3))).toEqual([
      "1º P de Gestão de Turismo",
      "211C",
      "221C",
    ])
  })
})

describe("proximaOrdem", () => {
  it("cycles ascending, descending, back to natural order", () => {
    const um = proximaOrdem(null, "curso")
    const dois = proximaOrdem(um, "curso")
    const tres = proximaOrdem(dois, "curso")
    expect(um).toEqual({ coluna: "curso", direcao: "asc" })
    expect(dois).toEqual({ coluna: "curso", direcao: "desc" })
    expect(tres).toBeNull()
  })

  it("starts over when another column is picked", () => {
    expect(proximaOrdem({ coluna: "alunos", direcao: "desc" }, "sala")).toEqual({
      coluna: "sala",
      direcao: "asc",
    })
  })
})

describe("rotuloTotalTurmas", () => {
  it("agrees with the count in Portuguese", () => {
    expect(rotuloTotalTurmas(1)).toBe("1 turma")
    expect(rotuloTotalTurmas(21)).toBe("21 turmas")
    expect(rotuloTotalTurmas(0)).toBe("0 turmas")
  })
})
