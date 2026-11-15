import { describe, expect, it } from "vitest"

import { salas } from "../allocation/rooms-data"

import {
  avisoCapacidade,
  cadeirasEmUso,
  conferirVistoria,
  gruposDeVistoria,
  progressoPorBloco,
  salasParaVistoria,
  situacaoItem,
} from "./inspection-logic"

const medida = (total: number, problema = 0, naoVerificado = 0, observacao = "") => ({
  total,
  problema,
  naoVerificado,
  observacao,
})

describe("cadeirasEmUso", () => {
  it("takes away from the present what cannot be used", () => {
    expect(cadeirasEmUso(30, 2)).toBe(28)
  })

  it("says nothing when the total was not counted", () => {
    expect(cadeirasEmUso(null, 0)).toBeNull()
  })
})

describe("conferirVistoria", () => {
  it("asks for the total before it lets the inspection finish", () => {
    const r = conferirVistoria({ cadeirasTotal: null, cadeirasProblema: 0, observacoes: "", itens: {} })
    expect(r.bloqueio).toContain("total de cadeiras")
    expect(r.capacidade).toBeNull()
  })

  it("refuses more broken chairs than chairs present", () => {
    const medida = { cadeirasTotal: 20, cadeirasProblema: 22, observacoes: "", itens: {} }
    expect(conferirVistoria(medida).erros).toContain("cadeiras")
    expect(avisoCapacidade(20, 22, null).texto).toContain("mais cadeiras com problema")
  })

  it("shows the capacity the allocation will use, and what it was before", () => {
    expect(avisoCapacidade(34, 4, 40).texto).toContain("30 cadeiras")
    expect(avisoCapacidade(34, 4, 40).texto).toContain("antes, 40")
  })

  it("refuses an item whose parts add up to more than what is present", () => {
    const r = conferirVistoria({
      cadeirasTotal: 20,
      cadeirasProblema: 0,
      observacoes: "",
      itens: { Projetor: medida(1, 2) },
    })
    expect(r.erros).toContain("Projetor")
    expect(r.bloqueio).toContain("Corrija")
  })

  it("keeps the inspection as pending work while anything was not checked", () => {
    const r = conferirVistoria({
      cadeirasTotal: 20,
      cadeirasProblema: 0,
      observacoes: "",
      itens: { Tomadas: medida(12, 0, 3) },
    })
    expect(r.naoVerificadas).toBe(3)
    expect(r.bloqueio).toContain("não verificadas")
  })

  it("lets a fully checked room finish and says what capacity it measured", () => {
    const r = conferirVistoria({
      cadeirasTotal: 34,
      cadeirasProblema: 4,
      observacoes: "duas cadeiras sem encosto",
      itens: { Projetor: medida(1) },
    })
    expect(r.bloqueio).toBeNull()
    expect(r.capacidade).toBe(30)
  })
})

describe("situacaoItem", () => {
  it("says the room does not have the item when nothing was present", () => {
    expect(situacaoItem(medida(0)).rotulo).toBe("Não tem")
  })

  it("counts what was not checked instead of calling it fine", () => {
    expect(situacaoItem(medida(12, 0, 3)).rotulo).toContain("não verificadas")
  })

  it("shows the broken units", () => {
    expect(situacaoItem(medida(12, 2, 0)).rotulo).toContain("com problema")
  })

  it("says everything works when it does", () => {
    expect(situacaoItem(medida(12)).rotulo).toBe("Todos em uso")
  })
})

describe("progressoPorBloco", () => {
  it("counts the inspected rooms of each block over the active ones", () => {
    const progresso = progressoPorBloco(salas)
    const total = progresso.reduce((soma, b) => soma + b.ativas, 0)
    expect(total).toBe(salas.filter((s) => s.situacao === "Ativa").length)
    expect(progresso.every((b) => b.feitas <= b.ativas)).toBe(true)
  })
})

describe("salasParaVistoria", () => {
  const rascunhos = {
    "BPRI-1-11": {
      cadeirasTotal: 30,
      cadeirasProblema: 0,
      observacoes: "",
      itens: { Projetor: medida(1) },
      em: "15/04/2026",
    },
  }

  it("shows only the rooms of the block that was asked for", () => {
    expect(salasParaVistoria(salas, rascunhos, { bloco: "BEDI", termo: "", grupo: "" }).every((s) => s.bloco === "BEDI")).toBe(true)
  })

  it("separates what is in progress from what was never measured", () => {
    const emAndamento = salasParaVistoria(salas, rascunhos, { bloco: "", termo: "", grupo: "rascunho" })
    expect(emAndamento.map((s) => s.codigo)).toEqual(["BPRI-1-11"])
    expect(salasParaVistoria(salas, rascunhos, { bloco: "", termo: "", grupo: "pendente" }).every((s) => !s.vistoria)).toBe(true)
  })

  it("finds a room by its code", () => {
    expect(salasParaVistoria(salas, rascunhos, { bloco: "", termo: "bpri-1-1", grupo: "" }).map((s) => s.codigo)).toContain("BPRI-1-11")
  })
})

describe("gruposDeVistoria", () => {
  it("counts each situation once, in the same block", () => {
    const grupos = gruposDeVistoria(salas.filter((s) => s.bloco === "BPRI"), {})
    expect(grupos[""]).toBe(salas.filter((s) => s.bloco === "BPRI" && s.situacao === "Ativa").length)
    expect(grupos[""] ).toBeGreaterThanOrEqual(grupos["defeito"])
  })
})
