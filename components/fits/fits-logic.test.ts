import { describe, expect, it } from "vitest"

import { turmas } from "../classes/classes-data"
import {
  aulasParaEncaixe,
  filtroEncaixePadrao,
  horariosDaAula,
  nomeDaAula,
  rotuloQuando,
  salasParaEncaixe,
} from "./fits-logic"
import { aulasSemSala } from "./fits-data"

const aula = (id: string) => {
  const encontrada = aulasSemSala.find((a) => a.id === id)
  if (!encontrada) throw new Error(`aula ${id} não existe no fixture`)
  return encontrada
}

const codigos = (lista: { sala: { codigo: string } }[]) =>
  lista.map((c) => c.sala.codigo)

describe("nomeDaAula", () => {
  it("names the class by the turma it belongs to", () => {
    expect(nomeDaAula(aula("aula-912c-fisica"))).toBe("912C")
  })

  it("keeps the name of a class that belongs to no turma", () => {
    expect(nomeDaAula(aula("aula-reoferta-biologia"))).toBe("Reoferta de Biologia")
  })
})

describe("rotuloQuando", () => {
  it("writes the slot the way the pendências screen writes it", () => {
    expect(rotuloQuando(aula("aula-912c-fisica"))).toBe("quinta-feira, 2ª aula da manhã")
    expect(rotuloQuando(aula("aula-911c-projeto"))).toBe(
      "quinta-feira, 1ª e 2ª aula da tarde",
    )
  })
})

describe("horariosDaAula", () => {
  it("shows the clock range of each slot of the class", () => {
    expect(horariosDaAula(aula("aula-912c-fisica"))).toBe("7h50 às 8h40")
    expect(horariosDaAula(aula("aula-911c-projeto"))).toBe(
      "13h30 às 14h20; 14h20 às 15h10",
    )
  })
})

describe("aulasParaEncaixe", () => {
  it("starts with the classes the schedule already announced", () => {
    const lista = aulasParaEncaixe(turmas, {})
    expect(lista.map((a) => a.id)).toEqual(aulasSemSala.map((a) => a.id))
    expect(lista.every((a) => a.sala === null)).toBe(true)
  })

  it("carries the room the session gave to a class", () => {
    const lista = aulasParaEncaixe(turmas, { "aula-912c-fisica": "BPRI-1-11" })
    expect(lista.find((a) => a.id === "aula-912c-fisica")?.sala).toBe("BPRI-1-11")
  })

  it("lists a class written outside the grade as a class waiting for a room", () => {
    const comAula = turmas.map((t) =>
      t.id !== "912c-manha"
        ? t
        : {
            ...t,
            aulasSemSala: [
              {
                id: "aula-912c-manha-1",
                disciplina: "Física",
                quando: "quinta-feira, 6ª aula da manhã",
                motivo: "Sala ocupada na inclusão manual",
                turno: "Manhã" as const,
                dia: "Quinta" as const,
                faixas: [6],
                alunos: 35,
              },
            ],
          },
    )
    const escrita = aulasParaEncaixe(comAula, {}).find(
      (a) => a.id === "aula-912c-manha-1",
    )
    expect(escrita).toMatchObject({
      turma: "912C",
      disciplina: "Física",
      turno: "Manhã",
      alunos: 35,
    })
  })
})

describe("salasParaEncaixe", () => {
  const fisica = aula("aula-912c-fisica") // Quinta, 2ª aula da manhã

  it("leaves out the room the class's own turma already uses in that slot", () => {
    const { lista } = salasParaEncaixe(fisica, filtroEncaixePadrao, turmas)
    expect(codigos(lista)).not.toContain("BPRI-1-24")
  })

  it("leaves out rooms with a fixed use in the shift and rooms not active", () => {
    const { lista } = salasParaEncaixe(fisica, filtroEncaixePadrao, turmas)
    const codigosLista = codigos(lista)
    expect(codigosLista).not.toContain("BPRI-1-21") // uso fixo de manhã
    expect(codigosLista).not.toContain("BPRI-T-01") // desativada
    expect(codigosLista).not.toContain("BELE-1-02") // indisponível por pintura
  })

  it("offers only conventional rooms to a class that is not a lab class", () => {
    const { lista } = salasParaEncaixe(fisica, filtroEncaixePadrao, turmas)
    expect(lista.every((c) => c.sala.tipo === "Sala convencional")).toBe(true)
  })

  it("counts every room free in the slots, and lists only what the filters keep", () => {
    const semFiltro = salasParaEncaixe(fisica, filtroEncaixePadrao, turmas)
    const soBPRI = salasParaEncaixe(
      fisica,
      { ...filtroEncaixePadrao, bloco: "BPRI" },
      turmas,
    )
    expect(semFiltro.lista.length).toBe(semFiltro.total)
    expect(soBPRI.lista.length).toBeLessThan(semFiltro.total)
    expect(soBPRI.total).toBe(semFiltro.total)
    expect(soBPRI.lista.every((c) => c.sala.bloco === "BPRI")).toBe(true)
  })

  it("puts the room that fits the class size closest first", () => {
    const reoferta = aula("aula-reoferta-biologia") // 18 alunos
    const { lista } = salasParaEncaixe(reoferta, filtroEncaixePadrao, turmas)
    const distancias = lista
      .filter((c) => c.sala.cadeiras !== null)
      .map((c) => Math.abs((c.sala.cadeiras ?? 0) - 18))
    expect(distancias).toEqual([...distancias].sort((a, b) => a - b))
    /* Na quarta 3ª da tarde nenhuma sala de 30 está livre: a mais perto de 18 é 36. */
    expect(lista[0].sala.cadeiras).toBe(36)
  })

  it("keeps only rooms that seat the class when asked", () => {
    const reoferta = aula("aula-reoferta-biologia")
    const { lista } = salasParaEncaixe(
      reoferta,
      { ...filtroEncaixePadrao, cabe: true },
      turmas,
    )
    expect(lista.every((c) => c.sala.cadeiras === null || c.sala.cadeiras >= 18)).toBe(
      true,
    )
  })

  it("marks what the room cannot tell about the class size", () => {
    const grande = { ...aula("aula-reoferta-biologia"), alunos: 44 }
    const { lista } = salasParaEncaixe(grande, filtroEncaixePadrao, turmas)
    expect(lista.some((c) => c.capacidade === "acima")).toBe(true)
    expect(lista.some((c) => c.capacidade === "comporta")).toBe(true)
    expect(lista.some((c) => c.capacidade === "desconhecida")).toBe(true)
  })

  it("keeps only rooms that have every equipment asked for working", () => {
    const fisica = aula("aula-912c-fisica")
    const { lista } = salasParaEncaixe(
      fisica,
      { ...filtroEncaixePadrao, itens: ["Ar-condicionado"] },
      turmas,
    )
    expect(lista.every((c) => c.sala.itens["Ar-condicionado"] === true)).toBe(true)
    expect(codigos(lista)).not.toContain("BPRI-1-07")
  })

  it("drops a room that does not have the equipment at all", () => {
    const fisica = aula("aula-912c-fisica")
    const { lista } = salasParaEncaixe(
      fisica,
      { ...filtroEncaixePadrao, itens: ["Computador do docente"] },
      turmas,
    )
    expect(lista.every((c) => c.sala.itens["Computador do docente"] === true)).toBe(true)
  })

  it("takes a room out of the list once another class of the same slot took it", () => {
    const desenho = aula("aula-211c-desenho") // Segunda, 1ª e 2ª da tarde
    const antes = salasParaEncaixe(desenho, filtroEncaixePadrao, turmas)
    const primeira = antes.lista[0].sala.codigo
    const depois = salasParaEncaixe(
      { ...desenho },
      filtroEncaixePadrao,
      turmas,
      { "aula-211c-desenho": primeira },
    )
    expect(codigos(depois.lista)).not.toContain(primeira)
  })

  it("offers lab rooms to a lab class", () => {
    const laboratorio = {
      ...aula("aula-911c-projeto"),
      disciplina: "Química Orgânica (laboratório)",
    }
    const { lista } = salasParaEncaixe(laboratorio, filtroEncaixePadrao, turmas)
    expect(lista.length).toBeGreaterThan(0)
    expect(
      lista.every((c) => c.sala.tipo === "Laboratório" || c.sala.bloco === "BQUI"),
    ).toBe(true)
  })
})
