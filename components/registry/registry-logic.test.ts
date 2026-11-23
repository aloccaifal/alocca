import { beforeEach, describe, expect, it } from "vitest"

import { salas } from "../allocation/rooms-data"
import { resetarReservas } from "../bookings/booking-store"

import { filtrarSalas, situacaoVisivel } from "./registry-logic"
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
