import { afterEach, describe, expect, it } from "vitest"

import {
  alterarReserva,
  cancelarReserva,
  criarReservas,
  reservasAtuais,
  resetarReservas,
} from "./booking-store"

afterEach(resetarReservas)

const proposta = (data: string) => ({
  data,
  sala: "BPRI-1-11",
  turno: "Manhã" as const,
  faixas: [1],
  responsavel: "Clube de Astronomia",
  finalidade: "Evento" as const,
  participantes: 20,
  situacao: "Ativa" as const,
})

describe("criarReservas", () => {
  it("gives each date of a series its own id", () => {
    const criadas = criarReservas([
      proposta("2026-04-20"),
      proposta("2026-04-27"),
      proposta("2026-05-04"),
    ])
    expect(new Set(criadas.map((r) => r.id)).size).toBe(3)
    expect(reservasAtuais().filter((r) => r.responsavel === "Clube de Astronomia")).toHaveLength(
      3,
    )
  })

  it("cancels one date of the series without touching the others", () => {
    const [primeira, segunda] = criarReservas([
      proposta("2026-04-20"),
      proposta("2026-04-27"),
    ])
    cancelarReserva(primeira.id, "Evento adiado")
    const gravadas = reservasAtuais().filter((r) => r.responsavel === "Clube de Astronomia")
    expect(gravadas.find((r) => r.id === primeira.id)?.situacao).toBe("Cancelada")
    expect(gravadas.find((r) => r.id === segunda.id)?.situacao).toBe("Ativa")
  })

  it("changes one reservation of the series", () => {
    const [primeira, segunda] = criarReservas([
      proposta("2026-04-20"),
      proposta("2026-04-27"),
    ])
    alterarReserva(segunda.id, { participantes: 12 })
    expect(reservasAtuais().find((r) => r.id === primeira.id)?.participantes).toBe(20)
    expect(reservasAtuais().find((r) => r.id === segunda.id)?.participantes).toBe(12)
  })
})
