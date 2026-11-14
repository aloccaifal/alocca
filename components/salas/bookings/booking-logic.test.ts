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

  it("refuses a room that is not in the registry", () => {
    const c = conferirReserva(
      { sala: "BPRI-9-99", turno: "Manhã", faixas: [1], datas: [QUARTA], participantes: 10 },
      turmas,
    )
    expect(c.podeSalvar).toBe(false)
    expect(c.avisos.map((a) => a.titulo)).toContain("Sala que não existe")
  })

  it("refuses a room that is out of use", () => {
    const c = conferirReserva(
      { sala: "BPRI-T-01", turno: "Manhã", faixas: [1], datas: [QUARTA], participantes: 10 },
      turmas,
    )
    expect(c.podeSalvar).toBe(false)
    expect(c.avisos.map((a) => a.titulo)).toContain("Sala desativada")
  })

  it("refuses a period the turn does not have", () => {
    const c = conferirReserva(
      { sala: "BPRI-1-11", turno: "Manhã", faixas: [9], datas: [QUARTA], participantes: 10 },
      turmas,
    )
    expect(c.datas[0].conflitos[0]).toContain("faixa 9 não existe")
    expect(c.podeSalvar).toBe(false)
  })

  it("refuses a date outside the semester", () => {
    const c = conferirReserva(
      { sala: "BPRI-1-11", turno: "Manhã", faixas: [1], datas: ["2027-01-05"], participantes: 10 },
      turmas,
    )
    expect(c.datas[0].conflitos[0]).toContain("fora do semestre")
    expect(c.podeSalvar).toBe(false)
  })
})

describe("período pedido", () => {
  it("asks for nothing when the series ends before it starts", () => {
    expect(
      datasPedidas({ modo: "serie", desde: "2026-04-15", ate: "2026-04-01" }),
    ).toEqual([])
    const c = conferirReserva(
      { sala: "BPRI-1-11", turno: "Manhã", faixas: [1], datas: [], participantes: 10 },
      turmas,
    )
    expect(c.podeSalvar).toBe(false)
    expect(c.avisos.map((a) => a.titulo)).toContain("Confira as datas")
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
