/**
 * A base dos serviços: permissão, validação da entrada e tradução das recusas,
 * com operações de teste sobre o banco de demonstração.
 */
import { comAutor, schema } from "@aloca/database"
import { id, texto, z } from "@aloca/contracts"
import { and, desc, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { Conflito, EntradaInvalida } from "../src/errors"
import { alteracao, consulta } from "../src/operation"
import { quemEntrou } from "../src/session/signed-in-user"
import { recusa, usarBancoDeDemonstracao } from "./support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

// Operações só para o teste, com áreas que os papéis de exemplo tratam de jeitos diferentes.
const contarSalas = consulta({
  area: "cadastros",
  entrada: z.object({}).optional(),
  async executar(ctx) {
    return (await ctx.db.select({ id: schema.sala.id }).from(schema.sala)).length
  },
})

const trocarSigla = alteracao({
  area: "cadastros",
  entrada: z.object({ id, sigla: texto }),
  executar: (ctx, { id: blocoId, sigla }) =>
    comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const [bloco] = await tx.update(schema.bloco).set({ sigla }).where(eq(schema.bloco.id, blocoId)).returning()
      return bloco
    }),
})

const verUsuarios = consulta({
  area: "administracao",
  entrada: z.object({}).optional(),
  executar: async () => "ok",
})

describe("permissão (RN45)", () => {
  it("lets whoever can read the area run a read", async () => {
    const total = await emTransacao(async (db) => contarSalas(await contextoDe(db, "joana.prado"), {}))
    expect(total).toBe(26)
  })

  it("refuses a read in an area the role has no access to", async () => {
    const erro = await emTransacao(async (db) => recusa(verUsuarios(await contextoDe(db, "marina.costa"), {}), "sem_permissao"))
    expect(erro.message).toBe("Você não tem permissão para consultar Administração. Fale com o Administrador.")
    expect(erro.regra).toBe("RN45")
  })

  it("refuses a change to whoever can only read the area", async () => {
    await emTransacao(async (db) => {
      // O papel alocação consulta a Vistoria, mas não a altera: testa com uma área só de consulta.
      const alterarVistoria = alteracao({ area: "vistoria", entrada: z.object({}), executar: async () => "gravou" })
      const erro = await recusa(alterarVistoria(await contextoDe(db, "marina.costa"), {}), "sem_permissao")
      expect(erro.message).toContain("alterar Vistoria")
    })
  })

  it("checks the permission before reading the input", async () => {
    await emTransacao(async (db) => {
      const alterarVistoria = alteracao({ area: "vistoria", entrada: z.object({ id }), executar: async () => "gravou" })
      // Entrada inválida, mas quem pediu não pode alterar: a recusa é a de permissão.
      await recusa(alterarVistoria(await contextoDe(db, "marina.costa"), { id: -1 }), "sem_permissao")
    })
  })
})

describe("entrada", () => {
  it("validates the input with the contract and says what is wrong in each field", async () => {
    const erro = await emTransacao(async (db) =>
      recusa(trocarSigla(await contextoDe(db, "joana.prado"), { id: 0, sigla: "  " }), "entrada_invalida"),
    )
    expect(erro).toBeInstanceOf(EntradaInvalida)
    expect(Object.keys((erro as EntradaInvalida).campos).sort()).toEqual(["id", "sigla"])
    expect((erro as EntradaInvalida).campos.sigla).toEqual(["Preencha este campo."])
  })

  it("writes with the author of the request (RNF013)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const [bloco] = await db.select().from(schema.bloco).limit(1)
      await trocarSigla(ctx, { id: bloco.id, sigla: "BNOVO" })

      const [ultimo] = await db
        .select({ usuarioId: schema.registroHistorico.usuarioId })
        .from(schema.registroHistorico)
        .where(and(eq(schema.registroHistorico.entidade, "bloco"), eq(schema.registroHistorico.registroId, String(bloco.id))))
        .orderBy(desc(schema.registroHistorico.id))
        .limit(1)
      expect(ultimo.usuarioId).toBe(ctx.usuario.id)
    })
  })
})

describe("recusas do banco", () => {
  it("turns a repeated code into a conflict with the message of the constraint", async () => {
    const erro = await emTransacao(async (db) => {
      const [primeiro, segundo] = await db.select().from(schema.bloco).orderBy(schema.bloco.id).limit(2)
      return recusa(trocarSigla(await contextoDe(db, "joana.prado"), { id: segundo.id, sigla: primeiro.sigla }), "conflito")
    })
    expect(erro).toBeInstanceOf(Conflito)
    expect(erro.message).not.toMatch(/duplicate key|violates/)
  })
})

describe("quemEntrou (UC44)", () => {
  it("returns the name, the roles and the level of each area", async () => {
    const eu = await emTransacao(async (db) => quemEntrou(await contextoDe(db, "marina.costa"), undefined))
    expect(eu).toMatchObject({ nome: "Marina Costa", login: "marina.costa", iniciais: "MC", papeis: ["alocação"] })
    expect(eu.permissoes).toMatchObject({ alocacao: "consultar_e_alterar", vistoria: "consultar", administracao: "sem_acesso" })
  })

  it("does not return the e-mail or anything the screens do not show", async () => {
    const eu = await emTransacao(async (db) => quemEntrou(await contextoDe(db, "paulo.lima"), undefined))
    expect(Object.keys(eu).sort()).toEqual(["id", "iniciais", "login", "nome", "papeis", "permissoes"])
  })
})
