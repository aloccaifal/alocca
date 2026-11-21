/** Regras do banco na área 1, Tempo: semestres. */
import { describe, it } from "vitest"

import { usarBancoDeExemplo } from "./example"

const db = usarBancoDeExemplo()

describe("semestre", () => {
  it("decisão 19: só um semestre de trabalho", async () => {
    await db.recusa(`update semestre set situacao = 'de_trabalho' where codigo = '2025.2'`, "semestre_um_de_trabalho")
  })

  it("semestres não se sobrepõem no tempo", async () => {
    await db.recusa(
      `insert into semestre (codigo, inicio, fim) values ('2026.2', '2026-07-01', '2026-12-18')`,
      "semestre_daterange_excl",
    )
  })

  it("código no formato ano.número", async () => {
    await db.recusa(
      `insert into semestre (codigo, inicio, fim) values ('2026.3', '2027-02-01', '2027-06-30')`,
      "semestre_codigo_check",
    )
  })
})
