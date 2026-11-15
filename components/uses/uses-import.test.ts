import { beforeEach, describe, expect, it } from "vitest"

import { turmas } from "../classes/classes-data"
import { configUsos } from "./uses-import"

const confere = (brutas: Record<string, string>[]) => {
  const cfg = configUsos(turmas)
  const lidas = brutas.map((b) => cfg.ler(b))
  return lidas.map((l, i) => cfg.validar(l, i, lidas))
}

const uso = (sala: string, turno: string, atividade = "Monitoria") => ({
  tipo: "Uso fixo",
  sala,
  turno,
  atividade,
  curso: "",
})

describe("import config for usos fixos e destinações", () => {
  beforeEach(() => {
    turmas.forEach(() => undefined)
  })

  it("includes a fixed use that brings its activity", () => {
    const [r] = confere([uso("BPRI-1-03", "Manhã", "Projeto de robótica")])
    expect(r).toEqual({ acao: "inclui", nota: expect.any(String) })
  })

  it("rejects a tipo that is neither fixed use nor destination", () => {
    const [r] = confere([{ ...uso("BPRI-1-03", "Manhã"), tipo: "Reserva" }])
    expect(r.problema).toMatch(/Tipo inválido/)
  })

  it("rejects a room that is not registered", () => {
    const [r] = confere([uso("BZZZ-9-99", "Manhã")])
    expect(r.problema).toBe("Sala BZZZ-9-99 não cadastrada")
  })

  it("rejects a deactivated room", () => {
    const [r] = confere([uso("BPRI-T-01", "Manhã")])
    expect(r.problema).toMatch(/desativada/)
  })

  it("rejects a shift that is not Manhã, Tarde or Noite", () => {
    const [r] = confere([uso("BPRI-1-03", "Madrugada")])
    expect(r.problema).toMatch(/Turno/)
  })

  it("asks for the activity when the row is a fixed use", () => {
    const [r] = confere([uso("BPRI-1-03", "Manhã", "")])
    expect(r.problema).toBe("Informe a atividade do uso fixo")
  })

  it("asks for a registered course when the row is a destination", () => {
    const [r] = confere([
      { tipo: "Destinação", sala: "BPRI-1-03", turno: "Manhã", atividade: "", curso: "Astrologia" },
    ])
    expect(r.problema).toBe("Curso Astrologia não cadastrado")
  })

  it("refuses the reference room of a class in that shift", () => {
    const comSala = turmas.find((t) => t.sala)!
    const [r] = confere([uso(comSala.sala!, comSala.turno)])
    expect(r.problema).toBe(`A sala é de referência da ${comSala.codigo} nesse turno`)
  })

  it("flags a room and shift repeated inside the sheet", () => {
    const [primeira, segunda] = confere([
      uso("BPRI-1-03", "Manhã"),
      uso("bpri-1-03", "manhã", "Outra atividade"),
    ])
    expect(primeira.problema).toBeUndefined()
    expect(segunda.problema).toBe("Sala e turno repetidos na planilha (linha 2)")
  })

  it("marks an update and names what the row replaces", () => {
    const [r] = confere([uso("BPRI-1-21", "Manhã", "Monitoria de matemática")])
    expect(r.acao).toBe("atualiza")
    expect(r.nota).toContain("Sala de projetos e monitoria")
  })

  it("says a destination replaces the fixed use already in that shift", () => {
    const [r] = confere([
      { tipo: "Destinação", sala: "BPRI-1-21", turno: "Manhã", atividade: "", curso: "Química" },
    ])
    expect(r.acao).toBe("atualiza")
    expect(r.nota).toContain("substitui o uso fixo")
  })

  it("says nothing changes when the same row comes back", () => {
    const [r] = confere([uso("BPRI-1-21", "Manhã", "Sala de projetos e monitoria")])
    expect(r.nota).toContain("Sem mudança")
  })
})
