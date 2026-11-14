import { afterEach, describe, expect, it } from "vitest"

import { turmas } from "../classes/classes-data"
import { resetarReservas } from "./booking-store"
import {
  conferirReserva,
  datasDaSerie,
  datasPedidas,
  filtroReservaPadrao,
  reservasFiltradas,
} from "./booking-logic"

const QUARTA = "2026-04-15"

afterEach(resetarReservas)

describe("datas pedidas", () => {
  it("repeats weekly until the end date", () => {
    expect(datasDaSerie("2026-04-15", "2026-05-13")).toEqual([
      "2026-04-15",
      "2026-04-22",
      "2026-04-29",
      "2026-05-06",
      "2026-05-13",
    ])
  })

  it("keeps loose dates once, in order", () => {
    expect(
      datasPedidas({ modo: "avulsas", desde: "2026-05-01", avulsas: ["2026-04-20", "2026-05-01"] }),
    ).toEqual(["2026-04-20", "2026-05-01"])
  })

  it("asks for one date when that is what was chosen", () => {
    expect(datasPedidas({ modo: "uma", desde: QUARTA, ate: "2026-06-01" })).toEqual([
      QUARTA,
    ])
  })
})

describe("conferência da reserva", () => {
  it("accepts the room that is free in the asked slots", () => {
    const c = conferirReserva(
      { sala: "BPRI-1-11", turno: "Manhã", faixas: [1, 2], datas: [QUARTA], participantes: 30 },
      turmas,
    )
    expect(c.podeSalvar).toBe(true)
    expect(c.livres).toEqual([QUARTA])
    expect(c.avisos[0]).toMatchObject({ tom: "ok" })
  })

  it("refuses the room that has a class in the slot", () => {
    const c = conferirReserva(
      { sala: "BPRI-1-24", turno: "Manhã", faixas: [1], datas: [QUARTA], participantes: 30 },
      turmas,
    )
    expect(c.podeSalvar).toBe(false)
    expect(c.avisos.some((a) => a.titulo === "Sala com uso nessa data")).toBe(true)
    expect(c.datas[0].conflitos[0]).toContain("aula da 912C")
  })

  it("refuses the room with a fixed use in the turn", () => {
    const c = conferirReserva(
      { sala: "BPRI-1-21", turno: "Manhã", faixas: [1], datas: [QUARTA], participantes: 10 },
      turmas,
    )
    expect(c.datas[0].conflitos[0]).toContain("uso fixo")
  })

  it("refuses the slot another reservation already took", () => {
    const c = conferirReserva(
      { sala: "BPRI-1-07", turno: "Manhã", faixas: [1], datas: [QUARTA], participantes: 10 },
      turmas,
    )
    expect(c.datas[0].conflitos[0]).toContain("já reservada")
  })

  it("warns when there are more people than chairs", () => {
    const c = conferirReserva(
      { sala: "BPRI-1-11", turno: "Manhã", faixas: [1], datas: [QUARTA], participantes: 80 },
      turmas,
    )
    expect(c.avisos.map((a) => a.titulo)).toContain("Mais participantes que cadeiras")
  })

  it("says the day has no regular class", () => {
    const c = conferirReserva(
      { sala: "BPRI-1-11", turno: "Manhã", faixas: [1], datas: ["2026-04-21"], participantes: 10 },
      turmas,
    )
    expect(c.avisos.map((a) => a.titulo)).toContain("Dia sem aula")
    expect(c.podeSalvar).toBe(true)
  })

  it("keeps the free dates of a series and tells which ones did not fit", () => {
    const c = conferirReserva(
      {
        sala: "BPRI-1-07",
        turno: "Manhã",
        faixas: [1],
        datas: ["2026-04-15", "2026-04-22"],
        participantes: 10,
      },
      turmas,
    )
    expect(c.livres).toEqual(["2026-04-22"])
    expect(c.avisos.map((a) => a.titulo)).toContain("Uma data tem uso nesta sala")
    expect(c.podeSalvar).toBe(true)
  })

  it("does not fight with the reservation being changed", () => {
    const c = conferirReserva(
      {
        sala: "BPRI-1-07",
        turno: "Manhã",
        faixas: [1],
        datas: [QUARTA],
        participantes: 10,
        ignorarId: "r2",
      },
      turmas,
    )
    expect(c.datas[0].conflitos).toEqual([])
  })
})

describe("lista de reservas", () => {
  it("filters by situation, shift and word", () => {
    const ativas = reservasFiltradas(filtroReservaPadrao)
    expect(ativas.every((r) => r.situacao === "Ativa")).toBe(true)

    const canceladas = reservasFiltradas({ ...filtroReservaPadrao, situacao: "Cancelada" })
    expect(canceladas.every((r) => r.situacao === "Cancelada")).toBe(true)

    const noite = reservasFiltradas({ ...filtroReservaPadrao, situacao: "Todas", turno: "Noite" })
    expect(noite.every((r) => r.turno === "Noite")).toBe(true)

    const gremio = reservasFiltradas({ ...filtroReservaPadrao, situacao: "Todas", termo: "grêmio" })
    expect(gremio.length).toBeGreaterThan(0)
    expect(gremio.every((r) => r.responsavel.includes("Grêmio"))).toBe(true)
  })

  it("cuts the list by the asked period and sorts by date", () => {
    const abril = reservasFiltradas({
      ...filtroReservaPadrao,
      situacao: "Todas",
      de: "2026-04-01",
      ate: "2026-04-30",
    })
    expect(abril.every((r) => r.data >= "2026-04-01" && r.data <= "2026-04-30")).toBe(true)
    expect(abril.map((r) => r.data)).toEqual([...abril.map((r) => r.data)].sort())
  })
})
