import { describe, expect, it } from "vitest"

import { hoje } from "./hoje"

describe("hoje", () => {
  it("usa o dia do campus, não o do servidor", () => {
    // 01:30 UTC de 16/04 ainda é 22:30 de 15/04 em Maceió.
    expect(hoje(new Date("2026-04-16T01:30:00Z"))).toBe("2026-04-15")
    expect(hoje(new Date("2026-04-16T12:00:00Z"))).toBe("2026-04-16")
  })
})
