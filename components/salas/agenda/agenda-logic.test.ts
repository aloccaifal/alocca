import { afterEach, describe, expect, it } from "vitest"

import { resetarUsos } from "../uses/uses-store"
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
})
