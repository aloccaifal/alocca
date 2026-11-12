import { describe, expect, it } from "vitest"

import { pluralMudancas, primeiroNome, progressoPct, saudacaoPorHora } from "./logic"

describe("saudacaoPorHora", () => {
  it.each([
    [5, "Bom dia"],
    [11, "Bom dia"],
    [12, "Boa tarde"],
    [17, "Boa tarde"],
    [18, "Boa noite"],
    [23, "Boa noite"],
    [0, "Boa noite"],
    [4, "Boa noite"],
  ])("%ih → %s", (hora, esperado) => {
    expect(saudacaoPorHora(hora)).toBe(esperado)
  })
})

describe("primeiroNome", () => {
  it("drops the middle and last names", () => {
    expect(primeiroNome("Paulo Henrique Lima")).toBe("Paulo")
  })

  it("handles a single name", () => {
    expect(primeiroNome("Marina")).toBe("Marina")
  })

  it("trims extra whitespace", () => {
    expect(primeiroNome("   Ana   da Silva")).toBe("Ana")
  })

  it("returns empty for empty input instead of throwing", () => {
    expect(primeiroNome("")).toBe("")
  })
})

describe("progressoPct", () => {
  it("is the ratio rounded to a whole percent", () => {
    expect(progressoPct(22, 25)).toBe(88)
    expect(progressoPct(18, 21)).toBe(86)
    expect(progressoPct(9, 9)).toBe(100)
  })

  it("is zero when nothing is done", () => {
    expect(progressoPct(0, 9)).toBe(0)
  })

  it("never divides by zero when the total is unknown", () => {
    expect(progressoPct(0, 0)).toBe(0)
  })

  it("clamps an over-shot count to 100", () => {
    expect(progressoPct(30, 25)).toBe(100)
  })

  it("clamps a negative count to 0", () => {
    expect(progressoPct(-3, 25)).toBe(0)
  })
})

describe("pluralMudancas", () => {
  it.each([
    [0, "0 mudanças"],
    [1, "1 mudança"],
    [4, "4 mudanças"],
  ] as const)("%i → %s", (n, esperado) => {
    expect(pluralMudancas(n)).toBe(esperado)
  })
})
