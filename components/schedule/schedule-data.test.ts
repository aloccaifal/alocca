import { describe, expect, it } from "vitest"

import { resumoDaVersao } from "./schedule-data"

describe("resumoDaVersao", () => {
  it("concorda cada número com o seu", () => {
    expect(resumoDaVersao({ mantidas: 12, encerradas: 4, novas: 1 })).toBe("12 mantidas · 4 encerradas · 1 nova")
    expect(resumoDaVersao({ mantidas: 1, encerradas: 1, novas: 0 })).toBe("1 mantida · 1 encerrada · 0 novas")
  })
})
