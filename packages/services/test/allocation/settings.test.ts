/** Limite da sobra de cadeiras (RF052, RN26): ler e alterar o percentual da configuração. */
import { schema } from "@aloca/database"
import { describe, expect, it } from "vitest"

import { alterarLimiteDaSobra, limiteDaSobra } from "../../src/allocation/settings"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

describe("limite da sobra de cadeiras", () => {
  it("lê o percentual da configuração e grava o novo", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const [config] = await db.select().from(schema.configuracao)
      expect(await limiteDaSobra(ctx, undefined)).toEqual({ percentual: Math.round(config.limiteSobraCadeiras * 100) })

      expect(await alterarLimiteDaSobra(ctx, { percentual: 30 })).toEqual({ percentual: 30 })
      expect(await limiteDaSobra(ctx, undefined)).toEqual({ percentual: 30 })
      expect((await db.select().from(schema.configuracao))[0].limiteSobraCadeiras).toBe(0.3)
    })
  })

  it("cria a linha da configuração se ela não existir", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await db.delete(schema.configuracao)
      expect(await limiteDaSobra(ctx, undefined)).toEqual({ percentual: 50 })
      expect(await alterarLimiteDaSobra(ctx, { percentual: 40 })).toEqual({ percentual: 40 })
    })
  })

  it("recusa fora de 10 a 90 e o número quebrado", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      for (const percentual of [9, 91, 33.5]) {
        const erro = await recusa(alterarLimiteDaSobra(ctx, { percentual }), "entrada_invalida")
        expect(Object.keys((erro as unknown as { campos: Record<string, string[]> }).campos)).toEqual(["percentual"])
      }
    })
  })

  it("quem só consulta a alocação não altera o limite", async () => {
    await emTransacao(async (db) => {
      await recusa(alterarLimiteDaSobra(await contextoDe(db, "joana.prado"), { percentual: 30 }), "sem_permissao")
    })
  })
})
