import { beforeEach, describe, expect, it } from "vitest"

import { turmas } from "../classes/classes-data"
import {
  destinacoesAtuais,
  registrarDestinacao,
  registrarUsoFixo,
  removerDestinacao,
  removerUsoFixo,
  resetarUsos,
  usoFixoDaSala,
  usosFixosAtuais,
  avisoUsoAtual,
} from "./uses-store"

describe("uses store", () => {
  beforeEach(resetarUsos)

  it("starts with the uses the semester opened with", () => {
    expect(usosFixosAtuais()).toHaveLength(7)
    expect(destinacoesAtuais()).toHaveLength(7)
  })

  it("registers a fixed use and says so", () => {
    const r = registrarUsoFixo(
      { sala: "BPRI-1-03", turno: "Manhã", atividade: "Monitoria de cálculo" },
      turmas,
    )
    expect(r.ok).toBe(true)
    expect(usoFixoDaSala("BPRI-1-03", "Manhã")?.atividade).toBe("Monitoria de cálculo")
    expect(avisoUsoAtual()).toBe("Uso fixo registrado para a BPRI-1-03.")
  })

  it("replaces the use the room already had in that shift", () => {
    registrarUsoFixo(
      { sala: "BPRI-1-21", turno: "Manhã", atividade: "Núcleo de robótica" },
      turmas,
    )
    expect(usoFixoDaSala("BPRI-1-21", "Manhã")?.atividade).toBe("Núcleo de robótica")
    expect(usosFixosAtuais().filter((u) => u.sala === "BPRI-1-21")).toHaveLength(2)
  })

  it("refuses the room that is a turma's reference room in that shift", () => {
    const r = registrarUsoFixo(
      { sala: "BPRI-1-24", turno: "Manhã", atividade: "Curso de extensão" },
      turmas,
    )
    expect(r).toEqual({
      ok: false,
      motivo:
        "A BPRI-1-24 é sala de referência da 912C nesse turno. Troque a sala de referência da turma antes.",
    })
    expect(usoFixoDaSala("BPRI-1-24", "Manhã")).toBeUndefined()
  })

  it("removes a fixed use", () => {
    removerUsoFixo("BPRI-1-21", "Manhã")
    expect(usoFixoDaSala("BPRI-1-21", "Manhã")).toBeUndefined()
    expect(avisoUsoAtual()).toBe("Uso fixo da BPRI-1-21 removido.")
  })

  it("registers and removes a designation", () => {
    registrarDestinacao(
      { sala: "BPRI-2-05", turno: "Tarde", curso: "Letras" },
      turmas,
    )
    expect(
      destinacoesAtuais().find((d) => d.sala === "BPRI-2-05" && d.turno === "Tarde")
        ?.curso,
    ).toBe("Letras")
    removerDestinacao("BPRI-2-05", "Tarde")
    expect(
      destinacoesAtuais().find((d) => d.sala === "BPRI-2-05" && d.turno === "Tarde"),
    ).toBeUndefined()
  })

  it("comes back to the fixture on reset", () => {
    registrarUsoFixo({ sala: "BPRI-1-03", turno: "Manhã", atividade: "X" }, turmas)
    resetarUsos()
    expect(usoFixoDaSala("BPRI-1-03", "Manhã")).toBeUndefined()
    expect(usosFixosAtuais()).toHaveLength(7)
  })
})
