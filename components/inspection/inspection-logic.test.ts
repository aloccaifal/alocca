import { describe, expect, it } from "vitest"

import {
  avisoCapacidade,
  cadeirasEmUso,
  conferirVistoria,
  gruposDeVistoria,
  progressoPorBloco,
  salasParaVistoria,
  situacaoItem,
  type SalaDaVistoria,
} from "./inspection-logic"

const sala = (id: number, codigo: string, extra: Partial<SalaDaVistoria> = {}): SalaDaVistoria => ({
  id,
  codigo,
  bloco: { id: codigo.startsWith("BPRI") ? 1 : 2, sigla: codigo.slice(0, 4), nome: codigo.slice(0, 4) },
  capacidade: 30,
  defeitos: [],
  ultimaVistoria: null,
  situacao: "concluida",
  ...extra,
})

const salas = [
  sala(1, "BPRI-1-10"),
  sala(2, "BPRI-1-11", { situacao: "rascunho" }),
  sala(3, "BPRI-1-12", { situacao: "pendente", capacidade: null }),
  sala(4, "BEDI-1-01", { defeitos: ["Projetor"] }),
]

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
  it("conta as salas com vistoria concluída no semestre sobre as ativas de cada bloco", () => {
    expect(progressoPorBloco(salas)).toEqual([
      { sigla: "BEDI", ativas: 1, feitas: 1 },
      { sigla: "BPRI", ativas: 3, feitas: 1 },
    ])
  })
})

describe("salasParaVistoria", () => {
  it("mostra só as salas do bloco pedido", () => {
    expect(salasParaVistoria(salas, { bloco: "BEDI", termo: "", grupo: "" }).map((s) => s.codigo)).toEqual(["BEDI-1-01"])
  })

  it("separa a em andamento da pendente, como o serviço: pendente é a sem vistoria concluída", () => {
    expect(salasParaVistoria(salas, { bloco: "", termo: "", grupo: "rascunho" }).map((s) => s.codigo)).toEqual(["BPRI-1-11"])
    expect(salasParaVistoria(salas, { bloco: "", termo: "", grupo: "pendente" }).map((s) => s.codigo)).toEqual(["BPRI-1-11", "BPRI-1-12"])
    expect(salasParaVistoria(salas, { bloco: "", termo: "", grupo: "semcap" }).map((s) => s.codigo)).toEqual(["BPRI-1-12"])
    expect(salasParaVistoria(salas, { bloco: "", termo: "", grupo: "defeito" }).map((s) => s.codigo)).toEqual(["BEDI-1-01"])
  })

  it("acha a sala pelo código", () => {
    expect(salasParaVistoria(salas, { bloco: "", termo: "bpri-1-1", grupo: "" })).toHaveLength(3)
  })
})

describe("gruposDeVistoria", () => {
  it("conta cada situação das salas dadas", () => {
    expect(gruposDeVistoria(salas.filter((s) => s.bloco.sigla === "BPRI"))).toEqual({ "": 3, rascunho: 1, pendente: 2, defeito: 0, semcap: 1 })
  })
})
