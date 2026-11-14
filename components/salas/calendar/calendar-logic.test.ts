import { describe, expect, it } from "vitest"

import {
  antesDeOntem,
  diaLetivo,
  diaSemAulaNa,
  indiceDoDia,
  isoDeDataBr,
  nomeDiaSemana,
  nomeDoDia,
  proximoDiaLetivo,
  rotuloData,
  rotuloDataCurta,
  rotuloDataLonga,
  isDataIso,
  segundaDaSemana,
  somarDias,
} from "./calendar-logic"

describe("datas do calendário", () => {
  it("names the weekday of the reference date", () => {
    expect(indiceDoDia("2026-04-15")).toBe(2)
    expect(nomeDoDia("2026-04-15")).toBe("Quarta")
    expect(diaLetivo("2026-04-15")).toBe(true)
  })

  it("has no grade on a weekend", () => {
    expect(nomeDoDia("2026-04-18")).toBeNull()
    expect(diaLetivo("2026-04-18")).toBe(false)
  })

  it("reads the monday of the week", () => {
    expect(segundaDaSemana("2026-04-15")).toBe("2026-04-13")
    expect(segundaDaSemana("2026-04-13")).toBe("2026-04-13")
  })

  it("jumps the weekend when stepping a day", () => {
    expect(proximoDiaLetivo("2026-04-17", 1)).toBe("2026-04-20")
    expect(proximoDiaLetivo("2026-04-13", -1)).toBe("2026-04-10")
    expect(proximoDiaLetivo("2026-04-15", 1)).toBe("2026-04-16")
  })

  it("knows the days without class", () => {
    expect(diaSemAulaNa("2026-04-21")?.motivo).toBe("Tiradentes")
    expect(diaSemAulaNa("2026-04-15")).toBeNull()
  })

  it("writes a date the way the screens do", () => {
    expect(rotuloData("2026-04-15")).toBe("15/04/2026")
    expect(rotuloDataCurta("2026-04-15")).toBe("15/04")
    expect(rotuloDataLonga("2026-04-15")).toBe("quarta-feira, 15 de abril de 2026")
  })

  it("reads a date written the Brazilian way", () => {
    expect(isoDeDataBr("06/04/2026")).toBe("2026-04-06")
  })

  it("names the day of the week", () => {
    expect(nomeDiaSemana("2026-04-15")).toBe("quarta-feira")
    expect(nomeDiaSemana("2026-05-01")).toBe("sexta-feira")
  })

  it("tells what already happened", () => {
    expect(antesDeOntem("2026-04-14", "2026-04-15")).toBe(true)
    expect(antesDeOntem("2026-04-15", "2026-04-15")).toBe(false)
  })

  it("adds days across the month", () => {
    expect(somarDias("2026-04-30", 1)).toBe("2026-05-01")
  })

  it("accepts only a date that exists", () => {
    expect(isDataIso("2026-04-15")).toBe(true)
    expect(isDataIso("2026-02-30")).toBe(false)
    expect(isDataIso("2026-13-01")).toBe(false)
    expect(isDataIso("15/04/2026")).toBe(false)
    expect(isDataIso("banana")).toBe(false)
  })

  it("keeps the local date, not the UTC one", () => {
    /* Uma semana depois da quarta é a quarta seguinte, em qualquer fuso. */
    expect(somarDias("2026-04-15", 7)).toBe("2026-04-22")
    expect(indiceDoDia(somarDias("2026-04-15", 7))).toBe(indiceDoDia("2026-04-15"))
    /* Domingo pertence à semana da segunda que passou. */
    expect(segundaDaSemana("2026-04-19")).toBe("2026-04-13")
  })
})
