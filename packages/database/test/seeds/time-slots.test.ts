/** As faixas de horário padrão da instituição, gravadas pela semente de referência. */
import { and, asc, eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"

import { faixaPadrao } from "../../src/schema"
import { FAIXAS_PADRAO, gravarFaixasPadrao } from "../../src/seeds/time-slots"
import { comAutor } from "../../src/transaction"
import { incluirPrimeiroAdministrador } from "../../src/users"
import { type Banco, bancoDeTeste } from "../support"

let banco: Banco
let autor: number

beforeEach(async () => {
  banco = await bancoDeTeste()
  const { usuario } = await incluirPrimeiroAdministrador(banco.db, {
    nome: "Paulo Henrique Lima",
    login: "paulo.lima",
    email: "paulo.lima@ifal.edu.br",
    senha: "senha-do-paulo",
  })
  autor = usuario.id
})

const lerPadrao = async () =>
  banco.db
    .select({ turnoId: faixaPadrao.turnoId, inicio: faixaPadrao.inicio, fim: faixaPadrao.fim })
    .from(faixaPadrao)
    .orderBy(asc(faixaPadrao.turnoId), asc(faixaPadrao.ordem))

describe("faixas padrão", () => {
  it("grava as 16 faixas padrão", async () => {
    expect(await comAutor(banco.db, autor, (tx) => gravarFaixasPadrao(tx))).toBe(16)

    const faixas = await lerPadrao()
    const doTurno = (turnoId: number) =>
      faixas.filter((f) => f.turnoId === turnoId).map((f) => [f.inicio.slice(0, 5), f.fim.slice(0, 5)])
    expect(doTurno(1)).toEqual(FAIXAS_PADRAO[1])
    expect(doTurno(2)).toEqual(FAIXAS_PADRAO[2])
    expect(doTurno(3)).toEqual(FAIXAS_PADRAO[3])
    expect([FAIXAS_PADRAO[1].length, FAIXAS_PADRAO[2].length, FAIXAS_PADRAO[3].length]).toEqual([6, 6, 4])
    expect(FAIXAS_PADRAO[1][3]).toEqual(["09:50", "10:40"])
    expect(FAIXAS_PADRAO[3][2]).toEqual(["20:40", "21:30"])
  })

  it("rodar de novo não duplica nem desfaz o padrão editado", async () => {
    await comAutor(banco.db, autor, (tx) => gravarFaixasPadrao(tx))
    await comAutor(banco.db, autor, (tx) =>
      tx.update(faixaPadrao).set({ inicio: "07:10" }).where(and(eq(faixaPadrao.turnoId, 1), eq(faixaPadrao.ordem, 1))),
    )

    expect(await comAutor(banco.db, autor, (tx) => gravarFaixasPadrao(tx))).toBe(0)

    const faixas = await lerPadrao()
    expect(faixas).toHaveLength(16)
    expect(faixas[0].inicio).toBe("07:10:00")
  })
})
