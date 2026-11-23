import { describe, expect, it } from "vitest"

import { defeitosDaSala } from "./logic"
import { salasPorCodigo } from "./rooms-data"

describe("defeitosDaSala", () => {
  it("reports what broke in the inspection", () => {
    expect(defeitosDaSala(salasPorCodigo.get("BPRI-1-07")!)).toEqual(["Ar-condicionado"])
    expect(defeitosDaSala(salasPorCodigo.get("BPRI-1-24")!)).toEqual([])
  })
})
