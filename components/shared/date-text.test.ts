import { describe, expect, it } from "vitest"

import { dataNoCampus } from "./date-text"

describe("dataNoCampus", () => {
  it("mostra a data do banco como dd/mm/aaaa", () => {
    expect(dataNoCampus("2026-11-28")).toBe("28/11/2026")
  })

  it("mostra o instante em ISO como o dia no fuso do campus", () => {
    expect(dataNoCampus("2026-11-28T18:12:01.691Z")).toBe("28/11/2026")
    // 01:00 em UTC ainda é o dia anterior em Maceió (UTC-3).
    expect(dataNoCampus("2026-11-29T01:00:00.000Z")).toBe("28/11/2026")
  })

  it("devolve como veio o que não é data", () => {
    expect(dataNoCampus("10/02/2026")).toBe("10/02/2026")
  })
})
