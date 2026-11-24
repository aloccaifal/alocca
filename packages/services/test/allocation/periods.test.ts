/** A partir de quando uma mudança na grade vale (RN23, RN56). Só datas: não precisa de banco. */
import { describe, expect, it } from "vitest"

import { inicioDasMudancas, type Semestre } from "../../src/allocation/periods"
import { ErroDoServico } from "../../src/errors"
import { fixarHoje } from "../support"

fixarHoje("2026-11-24")

const semestre = (extra: Partial<Semestre>): Semestre =>
  ({ id: 1, codigo: "2026.1", inicio: "2026-02-09", fim: "2026-07-10", situacao: "de_trabalho", ...extra }) as Semestre

describe("inicioDasMudancas", () => {
  it("no semestre de trabalho que já terminou, diz que terminou e o que fazer", () => {
    const erro = (() => {
      try {
        inicioDasMudancas(semestre({}))
      } catch (e) {
        return e
      }
    })()
    expect(erro).toBeInstanceOf(ErroDoServico)
    expect((erro as Error).message).toBe(
      "O semestre de trabalho 2026.1 terminou em 10/07/2026, e as mudanças valem de hoje em diante. Em Semestres, torne o próximo semestre o de trabalho.",
    )
  })

  it("no semestre de trabalho em curso, vale de hoje em diante", () => {
    expect(inicioDasMudancas(semestre({ codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" }))).toBe("2026-11-24")
  })

  it("no semestre em preparação, vale desde o início", () => {
    expect(inicioDasMudancas(semestre({ codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-09", situacao: "em_preparacao" }))).toBe("2027-02-08")
  })
})
