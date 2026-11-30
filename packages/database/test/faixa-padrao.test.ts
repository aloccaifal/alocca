/** Faixas de horário padrão da instituição: o modelo que cada semestre copia. */
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { faixaPadrao, registroHistorico } from "../src/schema"
import { type Banco, bancoDeTeste, criarAutor, recusa } from "./support"

let banco: Banco

beforeAll(async () => {
  banco = await bancoDeTeste()
  await criarAutor(banco)
})

afterAll(async () => {
  await banco.cliente.close()
})

describe("faixa_padrao", () => {
  it("recusa ordem repetida no turno e fim antes do início", async () => {
    await banco.db.insert(faixaPadrao).values({ turnoId: 1, ordem: 1, inicio: "07:00", fim: "07:50" })
    await recusa(
      banco.db.insert(faixaPadrao).values({ turnoId: 1, ordem: 1, inicio: "08:00", fim: "08:50" }),
      "faixa_padrao_turno_id_ordem_key",
    )
    await recusa(banco.db.insert(faixaPadrao).values({ turnoId: 2, ordem: 1, inicio: "13:00", fim: "13:00" }), "faixa_padrao_check")
    await recusa(banco.db.insert(faixaPadrao).values({ turnoId: 2, ordem: 9, inicio: "13:00", fim: "13:50" }), "faixa_padrao_ordem_check")
  })

  it("o histórico registra a alteração da faixa padrão", async () => {
    const linhas = await banco.db.select().from(registroHistorico).where(eq(registroHistorico.entidade, "faixa_padrao"))
    expect(linhas.map((l) => l.acao)).toEqual(["inclusao"])
  })
})
