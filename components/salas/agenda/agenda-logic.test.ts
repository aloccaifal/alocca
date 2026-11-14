import { afterEach, describe, expect, it } from "vitest"

import { resetarUsos } from "../uses/uses-store"
import { turmas } from "../classes/classes-data"
import {
  desfazerExcecao,
  registrarRemanejamento,
  registrarTrocaPontual,
  resetarEventualidades,
} from "../calendar/eventuality-store"
import { eventualidadesDoDia, salasDaAgenda } from "./agenda-logic"

afterEach(() => {
  resetarEventualidades()
  resetarUsos()
})

const tipos = (data: string) => eventualidadesDoDia(data).map((e) => e.tipo)
const textos = (data: string) => eventualidadesDoDia(data).map((e) => e.texto)

describe("eventualidades de um dia", () => {
  it("lists the reservation the day has", () => {
    expect(textos("2026-04-15")).toContain(
      "BPRI-1-07 · Evento · Coordenação de Hotelaria",
    )
  })

  it("warns about the room under work", () => {
    expect(textos("2026-04-10")).toContain("BELE-1-02 · Pintura")
    expect(tipos("2026-04-10")).toContain("Sala indisponível")
  })

  it("names the holiday", () => {
    expect(eventualidadesDoDia("2026-02-16")[0]).toMatchObject({
      tipo: "Dia sem aula",
      texto: "Carnaval",
    })
  })

  it("shows the exception with what it covers", () => {
    expect(textos("2026-04-08")).toContain(
      "912C · 2ª aula da manhã · Docente em capacitação",
    )
    expect(textos("2026-05-20")).toContain("911C · Manhã inteira · Visita técnica")
  })

  it("loses the exception that was undone", () => {
    desfazerExcecao("e2")
    expect(textos("2026-04-08").join(" ")).not.toContain("Docente em capacitação")
    expect(tipos("2026-04-08")).not.toContain("Aula que não vai ocorrer")
  })

  it("shows the swap and the move written in this session", () => {
    registrarTrocaPontual({
      turma: "912C",
      disciplina: "Biologia",
      data: "2026-04-15",
      turno: "Manhã",
      faixas: [1],
      de: "BPRI-1-24",
      para: "BPRI-1-11",
      motivo: "Projetor quebrado",
    })
    registrarRemanejamento({
      turma: "912C",
      disciplina: "História",
      data: "2026-04-15",
      turno: "Manhã",
      faixa: 3,
      sala: "BPRI-1-24",
      dataDestino: "2026-04-16",
      turnoDestino: "Manhã",
      faixaDestino: 1,
      salaDestino: "BPRI-1-11",
      motivo: "Sala ocupada",
    })
    expect(tipos("2026-04-15")).toEqual(
      expect.arrayContaining(["Troca de sala numa data", "Remanejamento de aula"]),
    )
    expect(textos("2026-04-15")).toContain(
      "912C · Biologia · BPRI-1-24 → BPRI-1-11 · 1ª aula da manhã · Projetor quebrado",
    )
  })

  it("lists only the active rooms of the block asked for", () => {
    const principal = salasDaAgenda({ bloco: "BPRI" })
    expect(principal.every((s) => s.bloco === "BPRI")).toBe(true)
    expect(principal.some((s) => s.codigo === "BPRI-T-01")).toBe(false)
    expect(salasDaAgenda().length).toBeGreaterThan(principal.length)
  })

  it("names the rooms each eventuality touches", () => {
    const excecao = eventualidadesDoDia("2026-04-08", turmas).find(
      (e) => e.tipo === "Aula que não vai ocorrer",
    )
    /* A exceção é da 912C: a sala que ela muda é a de referência da turma. */
    expect(excecao?.salas).toEqual(["BPRI-1-24"])

    const indisponivel = eventualidadesDoDia("2026-04-10", turmas).find(
      (e) => e.tipo === "Sala indisponível",
    )
    expect(indisponivel?.salas).toEqual(["BELE-1-02"])

    /* O dia sem aula é do calendário, não de uma sala. */
    expect(eventualidadesDoDia("2026-02-16", turmas)[0].salas).toEqual([])
  })

  it("names both rooms of a swap and both of a move", () => {
    registrarTrocaPontual({
      turma: "912C",
      disciplina: "Biologia",
      data: "2026-04-20",
      turno: "Manhã",
      faixas: [1],
      de: "BPRI-1-24",
      para: "BPRI-1-11",
      motivo: "Projetor",
    })
    registrarRemanejamento({
      turma: "912C",
      disciplina: "História",
      data: "2026-04-20",
      turno: "Manhã",
      faixa: 3,
      sala: "BPRI-1-24",
      dataDestino: "2026-04-24",
      turnoDestino: "Manhã",
      faixaDestino: 1,
      salaDestino: "BPRI-1-11",
      motivo: "Sala ocupada",
    })
    expect(
      eventualidadesDoDia("2026-04-20", turmas).find((e) => e.tipo === "Troca de sala numa data")
        ?.salas,
    ).toEqual(["BPRI-1-24", "BPRI-1-11"])
    /* Na origem o evento também aparece: a sala é a primeira da lista. */
    expect(
      eventualidadesDoDia("2026-04-24", turmas).find((e) => e.tipo === "Remanejamento de aula")
        ?.salas,
    ).toEqual(["BPRI-1-24", "BPRI-1-11"])
  })

  it("does not offer to undo what already happened", () => {
    /* e2 é de 08/04, antes de 15/04: a agenda só consulta o passado. */
    expect(eventualidadesDoDia("2026-04-08", turmas).some((e) => e.desfazer)).toBe(false)
  })

  it("offers to undo what is still to come", () => {
    registrarTrocaPontual({
      turma: "912C",
      disciplina: "Biologia",
      data: "2026-04-20",
      turno: "Manhã",
      faixas: [1],
      de: "BPRI-1-24",
      para: "BPRI-1-11",
      motivo: "Projetor",
    })
    expect(
      eventualidadesDoDia("2026-04-20", turmas).find((e) => e.tipo === "Troca de sala numa data")
        ?.desfazer,
    ).toBeTruthy()
  })
})
