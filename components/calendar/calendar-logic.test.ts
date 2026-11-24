import { describe, expect, it } from "vitest"

import {
  antesDeOntem,
  diaLetivo,
  indiceDoDia,
  nomeDiaSemana,
  nomeDoDia,
  proximoDiaLetivo,
  rotuloData,
  rotuloDataCurta,
  rotuloDataLonga,
  isDataIso,
  segundaDaSemana,
  somarDias,
  dataDeAbertura,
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

  it("writes a date the way the screens do", () => {
    expect(rotuloData("2026-04-15")).toBe("15/04/2026")
    expect(rotuloDataCurta("2026-04-15")).toBe("15/04")
    expect(rotuloDataLonga("2026-04-15")).toBe("quarta-feira, 15 de abril de 2026")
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

describe("dataDeAbertura", () => {
  const semestre = { codigo: "2026.1", inicio: "2026-02-09", fim: "2026-07-10", situacao: "de_trabalho" as const }

  it("dentro do semestre, é hoje", () => {
    expect(dataDeAbertura("2026-04-15", semestre)).toEqual({ data: "2026-04-15", aviso: null })
  })

  it("depois do fim, é o último dia letivo do semestre, com o aviso", () => {
    expect(dataDeAbertura("2026-11-24", semestre)).toEqual({
      data: "2026-07-10",
      aviso: "O semestre de trabalho 2026.1 terminou em 10/07/2026: a tela mostra o último dia dele. Para seguir, torne o próximo semestre o de trabalho em Semestres.",
    })
  })

  it("o fim num sábado volta para a sexta", () => {
    expect(dataDeAbertura("2026-11-24", { ...semestre, fim: "2026-07-11" }).data).toBe("2026-07-10")
  })

  it("antes do início, é o primeiro dia letivo, com o aviso", () => {
    expect(dataDeAbertura("2026-01-20", { ...semestre, inicio: "2026-02-08" })).toEqual({
      data: "2026-02-09",
      aviso: "O semestre de trabalho 2026.1 começa em 08/02/2026: a tela mostra o primeiro dia dele.",
    })
  })

  it("o semestre escolhido no cabeçalho, já encerrado, abre no último dia sem mandar trocar o de trabalho", () => {
    expect(dataDeAbertura("2026-11-24", { ...semestre, codigo: "2025.2", fim: "2025-12-19", situacao: "encerrado" })).toEqual({
      data: "2025-12-19",
      aviso: "O semestre 2025.2 terminou em 19/12/2025: a tela mostra o último dia dele.",
    })
  })

  it("o semestre em preparação abre no primeiro dia dele", () => {
    expect(dataDeAbertura("2026-11-24", { ...semestre, codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-09", situacao: "em_preparacao" })).toEqual({
      data: "2027-02-08",
      aviso: "O semestre 2027.1 começa em 08/02/2027: a tela mostra o primeiro dia dele.",
    })
  })
})
