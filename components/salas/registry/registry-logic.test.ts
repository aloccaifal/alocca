import { beforeEach, describe, expect, it } from "vitest"

import { salas } from "../allocation/rooms-data"
import { turmas } from "../classes/classes-data"
import { criarReservas, resetarReservas } from "../bookings/booking-store"

import { filtrarSalas, situacaoVisivel, usosAtingidos } from "./registry-logic"
import { resetarCadastro } from "./registry-store"

beforeEach(() => {
  resetarCadastro()
  resetarReservas()
})

describe("a lista de salas do cadastro", () => {
  it("separa a sala em obra da sala ativa", () => {
    const bele = salas.find((s) => s.codigo === "BELE-1-02")!
    expect(situacaoVisivel(bele)).toBe("Indisponível")
    expect(situacaoVisivel(salas.find((s) => s.codigo === "BPRI-1-11")!)).toBe("Ativa")
    expect(situacaoVisivel(salas.find((s) => s.codigo === "BPRI-T-01")!)).toBe("Desativada")
  })

  it("a situação Ativa não traz a sala com janela indisponível", () => {
    const ativas = filtrarSalas(salas, {
      termo: "",
      bloco: "",
      tipo: "",
      situacao: "Ativa",
    })
    expect(ativas.map((s) => s.codigo)).not.toContain("BELE-1-02")
    expect(ativas.length).toBeGreaterThan(0)
  })

  it("filtra por bloco, tipo e código", () => {
    expect(
      filtrarSalas(salas, { termo: "BINF", bloco: "", tipo: "Laboratório", situacao: "" }).map((s) => s.codigo),
    ).toEqual(["BINF-1-02", "BINF-1-03", "BINF-1-04"])
    expect(
      filtrarSalas(salas, { termo: "2-2", bloco: "BPRI", tipo: "", situacao: "" }).map((s) => s.codigo),
    ).toEqual(["BPRI-2-20"])
  })
})

describe("o que uma janela de obra atinge", () => {
  it("conta as faixas de aula e de uso fixo e aponta as reservas do intervalo", () => {
    criarReservas([
      {
        data: "2026-04-08",
        sala: "BPRI-1-21",
        turno: "Manhã",
        faixas: [1, 2],
        responsavel: "Coordenação",
        finalidade: "Evento",
        participantes: 20,
        situacao: "Ativa",
      },
    ])
    const usos = usosAtingidos("BPRI-1-21", "2026-04-06", "2026-04-10", turmas)
    // A sala é uso fixo de segunda a sexta, manhã e tarde: cinco dias úteis × faixas.
    expect(usos.aulas.some((u) => u.rotulo.startsWith("Uso fixo:"))).toBe(true)
    expect(usos.aulas.reduce((n, u) => n + u.faixas, 0)).toBeGreaterThan(0)
    expect(usos.reservas.map((r) => r.id)).toHaveLength(1)
  })

  it("janela invertida não conta nada", () => {
    expect(usosAtingidos("BPRI-1-21", "2026-04-10", "2026-04-06", turmas).aulas).toEqual([])
  })
})
