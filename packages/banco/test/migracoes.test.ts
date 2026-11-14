/**
 * Prova de conceito (fase 0): as migrações do Drizzle Kit, as geradas e as
 * próprias, sobem num PostgreSQL 18 embutido, e o schema do Drizzle grava e lê.
 */
import { eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { turno, usuario } from "../src/schema"
import { bancoDeTeste } from "./apoio"

let banco: Awaited<ReturnType<typeof bancoDeTeste>>

beforeAll(async () => {
  banco = await bancoDeTeste()
})

afterAll(async () => {
  await banco.cliente.close()
})

describe("migrações", () => {
  it("rodam num PostgreSQL 18", async () => {
    const { rows } = await banco.cliente.query<{ versao: string }>("select current_setting('server_version') as versao")
    expect(rows[0].versao).toMatch(/^18\./)
  })

  it("criam a extensão e as funções da migração própria", async () => {
    const { rows } = await banco.cliente.query<{ extname: string }>(
      "select extname from pg_extension where extname = 'btree_gist'",
    )
    expect(rows).toHaveLength(1)
    // No PGlite e no node-postgres, execute devolve o resultado do driver, com as linhas em rows.
    const resultado = await banco.db.execute<{ chave: string }>(sql`select chave_texto('  Educação   Física ') as chave`)
    expect(resultado.rows[0].chave).toBe("educacao fisica")
  })
})

describe("turno", () => {
  it("grava e lê pelo schema do Drizzle", async () => {
    await banco.db.insert(turno).values([
      { id: 1, nome: "Manhã", ordem: 1 },
      { id: 2, nome: "Tarde", ordem: 2 },
      { id: 3, nome: "Noite", ordem: 3 },
    ])
    const turnos = await banco.db.select().from(turno).orderBy(turno.ordem)
    expect(turnos.map((t) => t.nome)).toEqual(["Manhã", "Tarde", "Noite"])
  })

  it("recusa dois turnos com a mesma ordem", async () => {
    await expect(banco.db.insert(turno).values({ id: 4, nome: "Integral", ordem: 1 })).rejects.toThrow()
  })
})

describe("usuario", () => {
  it("recusa login repetido sem diferença de caixa (índice por expressão)", async () => {
    await banco.db.insert(usuario).values({ nome: "Ana", login: "ana.lima", email: "ana@ifal.edu.br" })
    await expect(
      banco.db.insert(usuario).values({ nome: "Ana 2", login: "Ana.Lima", email: "outra@ifal.edu.br" }),
    ).rejects.toThrow()
  })

  it("atualiza atualizado_em pelo gatilho da migração própria", async () => {
    const [antes] = await banco.db
      .update(usuario)
      .set({ atualizadoEm: new Date("2026-01-01T00:00:00Z") })
      .where(eq(usuario.login, "ana.lima"))
      .returning()
    // O gatilho troca o valor informado por now().
    expect(antes.atualizadoEm.getTime()).toBeGreaterThan(new Date("2026-01-01T00:00:00Z").getTime())
  })
})
