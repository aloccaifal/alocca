import { afterEach, describe, expect, it } from "vitest"
import { renderHook } from "@testing-library/react"

import { definirSala, limparAviso, resetarTurmas, turmaPorId, useAviso } from "./loja"
import { turmas } from "./turmas-data"

afterEach(resetarTurmas)

describe("loja de turmas", () => {
  it("starts at the fixture", () => {
    expect(turmaPorId("912c-manha")?.sala).toBe("BPRI-1-24")
  })

  it("changes the room and remembers the previous one", () => {
    definirSala("912c-manha", "BINF-T-02", "20/04/2026")
    expect(turmaPorId("912c-manha")?.sala).toBe("BINF-T-02")
    expect(turmaPorId("912c-manha")?.salaAnterior).toBe("BPRI-1-24")
  })

  it("says what changed in the words the screen reads", () => {
    definirSala("912c-manha", "BINF-T-02", "20/04/2026")
    // Mesma frase do protótipo: a sala nova vale de uma data, não retroativo.
    expect(renderHook(useAviso).result.current).toBe(
      "912C na BINF-T-02 a partir de 20/04/2026. Antes disso, continua na BPRI-1-24.",
    )
    limparAviso()
    expect(renderHook(useAviso).result.current).toBeNull()
  })

  it("refuses a class that does not exist", () => {
    expect(definirSala("nao-existe", "BINF-T-02", "20/04/2026")).toBe(false)
    expect(turmas.length).toBe(21)
  })
})
