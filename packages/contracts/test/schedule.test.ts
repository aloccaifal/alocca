import { describe, expect, it } from "vitest"

import { horario } from "../src"

const aula = {
  schoolClass: "211C",
  turno: "Manhã",
  courseAcronym: "EDI",
  courseName: "Edificações",
  nivel: "Técnico integrado",
  dia: "Segunda",
  order: 1,
  inicio: "07:00",
  fim: "07:50",
  disciplina: "Matemática",
  docente: "Sílvia Moura",
  lab: null,
}

const payload = {
  semesterCode: "2026.2",
  semesterStart: "2026-08-03",
  semesterEnd: "2026-12-18",
  arquivo: "horario.pdf",
  formato: "pdf",
  escopo: "completo",
  lessons: [aula],
}

describe("importarHorarioOficial", () => {
  it("aceita o payload mínimo com escopo", () => {
    expect(horario.importarHorarioOficial.safeParse(payload).success).toBe(true)
  })

  it("recusa sem escopo", () => {
    const semEscopo: Partial<typeof payload> = { ...payload }
    delete semEscopo.escopo
    expect(horario.importarHorarioOficial.safeParse(semEscopo).success).toBe(false)
  })

  it("recusa data fora do formato ISO", () => {
    expect(horario.importarHorarioOficial.safeParse({ ...payload, valeAPartirDe: "10/03/2026" }).success).toBe(false)
    expect(horario.importarHorarioOficial.safeParse({ ...payload, valeAPartirDe: "2026-09-01" }).success).toBe(true)
  })

  it("laboratório vazio é null, não string vazia", () => {
    expect(horario.importarHorarioOficial.safeParse({ ...payload, lessons: [{ ...aula, lab: "" }] }).success).toBe(false)
    expect(horario.importarHorarioOficial.safeParse({ ...payload, lessons: [{ ...aula, lab: "LAB 3" }] }).success).toBe(true)
  })
})
