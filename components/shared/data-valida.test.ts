import { describe, expect, it } from "vitest"

import { dataValida } from "./data-valida"

describe("dataValida", () => {
  it("aceita dia que existe, inclusive 29/02 de ano bissexto", () => {
    expect(dataValida("2026-04-15")).toBe(true)
    expect(dataValida("2028-02-29")).toBe(true)
  })

  it("recusa o que tem o formato mas não é dia do calendário", () => {
    expect(dataValida("2026-13-01")).toBe(false)
    expect(dataValida("2026-02-30")).toBe(false)
    expect(dataValida("2027-02-29")).toBe(false)
  })

  it("recusa vazio, indefinido e outro formato", () => {
    expect(dataValida(undefined)).toBe(false)
    expect(dataValida("")).toBe(false)
    expect(dataValida("15/04/2026")).toBe(false)
  })
})
