import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs"
import { describe, expect, it } from "vitest"

import { boxes } from "./extractor"

/** Um caminho fechado, como o aSc emite (um canto, retas até os outros, fecha), seguido da pintura. */
function page(...shapes: { pts: number[][]; paint: number }[]) {
  const steps = (cantos: number) => [OPS.moveTo, ...Array(cantos - 1).fill(OPS.lineTo), OPS.closePath]
  return {
    fnArray: shapes.flatMap((s) => [OPS.constructPath, s.paint]),
    argsArray: shapes.flatMap((s) => [[steps(s.pts.length), s.pts.flat()], null]),
  }
}
const IDENTIDADE = [1, 0, 0, 1, 0, 0]

describe("boxes: as células da grade", () => {
  it("célula comum é o retângulo preenchido", () => {
    const ops = page({ pts: [[543, 246], [687, 246], [687, 273], [543, 273]], paint: OPS.fill })
    expect(boxes(ops, IDENTIDADE)).toEqual([[543, 246, 687, 273]])
  })

  it("célula de vários docentes: as faixas diagonais da mesma altura viram uma célula só", () => {
    // As três faixas da Produção Mecânica I da 612C (página 43 do horário 2026), da 2ª à 4ª aula.
    const ops = page(
      { pts: [[543, 379], [551, 379], [631, 299], [543, 299]], paint: OPS.fillStroke },
      { pts: [[551, 379], [599, 379], [679, 299], [631, 299]], paint: OPS.fillStroke },
      { pts: [[599, 379], [687, 379], [687, 299], [679, 299]], paint: OPS.fillStroke },
    )
    expect(boxes(ops, IDENTIDADE)).toEqual([[543, 299, 687, 379]])
  })

  it("célula de dois docentes: os dois triângulos viram uma célula só", () => {
    // A Produção Mecânica I da 631C (página 67), dividida na diagonal.
    const ops = page(
      { pts: [[257, 459], [257, 566], [400, 459]], paint: OPS.fillStroke },
      { pts: [[257, 566], [400, 566], [400, 459]], paint: OPS.fillStroke },
    )
    expect(boxes(ops, IDENTIDADE)).toEqual([[257, 459, 400, 566]])
  })

  it("células listradas lado a lado, que só se encostam na borda, continuam separadas", () => {
    // Design de Interiores, 1º período (página 94): segunda e terça com dois docentes, na mesma faixa.
    const ops = page(
      { pts: [[114, 459], [114, 512], [257, 459]], paint: OPS.fillStroke },
      { pts: [[114, 512], [257, 512], [257, 459]], paint: OPS.fillStroke },
      { pts: [[257, 459], [257, 512], [400, 459]], paint: OPS.fillStroke },
      { pts: [[257, 512], [400, 512], [400, 459]], paint: OPS.fillStroke },
    )
    expect(boxes(ops, IDENTIDADE)).toEqual([
      [114, 459, 257, 512],
      [257, 459, 400, 512],
    ])
  })

  it("faixas de células vizinhas não se juntam", () => {
    const ops = page(
      { pts: [[543, 379], [600, 379], [620, 299], [543, 299]], paint: OPS.fillStroke },
      { pts: [[543, 459], [600, 459], [620, 379], [543, 379]], paint: OPS.fillStroke },
      { pts: [[800, 379], [860, 379], [880, 299], [800, 299]], paint: OPS.fillStroke },
    )
    expect(boxes(ops, IDENTIDADE)).toEqual([
      [543, 299, 620, 379],
      [800, 299, 880, 379],
      [543, 379, 620, 459],
    ])
  })

  it("faixas de células vizinhas com alturas quase iguais não se intercalam", () => {
    // A1 e A2 são uma célula; B1 e B2, a vizinha, que só encosta em A2 na borda (x = 100).
    const ops = page(
      { pts: [[0, 50], [10, 50], [60, 0], [0, 0]], paint: OPS.fillStroke },
      { pts: [[20, 50.1], [100, 50.1], [100, 0.1], [50, 0.1]], paint: OPS.fillStroke },
      { pts: [[100, 50], [110, 50], [160, 0], [100, 0]], paint: OPS.fillStroke },
      { pts: [[120, 50.1], [200, 50.1], [200, 0.1], [150, 0.1]], paint: OPS.fillStroke },
    )
    expect(boxes(ops, IDENTIDADE)).toEqual([
      [0, 0, 100, 50.1],
      [100, 0, 200, 50.1],
    ])
  })

  it("retângulo só contornado, sem preenchimento, não é célula", () => {
    const ops = page({ pts: [[543, 246], [687, 246], [687, 273], [543, 273]], paint: OPS.stroke })
    expect(boxes(ops, IDENTIDADE)).toEqual([])
  })
})
