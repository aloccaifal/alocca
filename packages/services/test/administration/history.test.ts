import { type Executor, FUSO, schema } from "@aloca/database"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { EntradaInvalida } from "../../src/errors"
import { camposDaAlteracao, historico, historicoDoRegistro } from "../../src/administration/history"
import { alterarUsuario } from "../../src/administration/users"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(new Date())

async function marina(db: Executor) {
  const [usuario] = await db.select().from(schema.usuario).where(eq(schema.usuario.login, "marina.costa"))
  const papeis = await db
    .select({ papelId: schema.usuarioPapel.papelId })
    .from(schema.usuarioPapel)
    .where(eq(schema.usuarioPapel.usuarioId, usuario.id))
  return { ...usuario, papelIds: papeis.map((p) => p.papelId) }
}

describe("historico (UC50, RF124)", () => {
  it("shows who changed what, with only the fields that changed", async () => {
    const pagina = await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const m = await marina(db)
      await alterarUsuario(ctx, { id: m.id, nome: m.nome, email: m.email, ramal: "2199", papelIds: m.papelIds })
      return historico(ctx, { entidade: "usuario", registroId: String(m.id) })
    })
    const [ultima] = pagina.itens
    expect(ultima).toMatchObject({
      acao: "alteracao",
      entidade: "usuario",
      rotulo: "Usuário",
      usuario: { nome: "Paulo Henrique Lima" },
      campos: [{ campo: "ramal", antes: "2134", depois: "2199" }],
    })
    expect(Date.parse(ultima.em)).not.toBeNaN()
  })

  it("pages through the changes, newest first", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const primeira = await historico(ctx, { porPagina: 5 })
      const segunda = await historico(ctx, { porPagina: 5, pagina: 2 })
      expect(primeira.total).toBeGreaterThan(10)
      expect(primeira.itens).toHaveLength(5)
      expect(segunda.itens[0].id).toBeLessThan(primeira.itens[4].id)
    })
  })

  it("filters by period, counting whole days in the campus time zone", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const deHoje = await historico(ctx, { de: hoje, ate: hoje, porPagina: 1 })
      const total = await historico(ctx, { porPagina: 1 })
      expect(deHoje.total).toBe(total.total)
      expect((await historico(ctx, { de: "2099-01-01" })).total).toBe(0)
    })
  })

  it("refuses a period that ends before it starts", async () => {
    const erro = await emTransacao(async (db) =>
      recusa(historico(await contextoDe(db, "paulo.lima"), { de: "2026-05-02", ate: "2026-05-01" }), "entrada_invalida"),
    )
    expect((erro as EntradaInvalida).campos.ate).toEqual(["O fim vem depois do início."])
  })

  it("is only for whoever can read the Administração", async () => {
    await emTransacao(async (db) => recusa(historico(await contextoDe(db, "joana.prado"), {}), "sem_permissao"))
  })
})

describe("historicoDoRegistro (UC47)", () => {
  it("shows the changes of a record to whoever can read its area", async () => {
    const pagina = await emTransacao(async (db) => {
      const [sala] = await db.select({ id: schema.sala.id }).from(schema.sala).limit(1)
      return historicoDoRegistro(await contextoDe(db, "joana.prado"), { entidade: "sala", registroId: String(sala.id) })
    })
    expect(pagina.total).toBeGreaterThan(0)
    expect(pagina.itens.every((i) => i.entidade === "sala")).toBe(true)
  })

  it("refuses the record of an area the person cannot read", async () => {
    await emTransacao(async (db) => {
      const m = await marina(db)
      await recusa(
        historicoDoRegistro(await contextoDe(db, "joana.prado"), { entidade: "usuario", registroId: String(m.id) }),
        "sem_permissao",
      )
    })
  })
})

describe("camposDaAlteracao", () => {
  it("leaves out the technical fields and shows every field of an inclusion", () => {
    expect(camposDaAlteracao("inclusao", null, { id: 1, nome: "BPRI", criado_em: "x", atualizado_em: "x" })).toEqual([
      { campo: "id", antes: null, depois: 1 },
      { campo: "nome", antes: null, depois: "BPRI" },
    ])
  })
})
