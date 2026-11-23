/**
 * As migrações (base, tabelas, regras e carga inicial) sobem num PostgreSQL 18
 * embutido, e as migrações próprias funcionam. As regras de negócio em detalhe
 * ficam nos testes da fase 3; aqui só o essencial de cada migração própria.
 */
import { eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { configuracao, registroHistorico, semestre, turno, usuario } from "../src/schema"
import { type Banco, bancoDeTeste, criarAutor, definirAutor, recusa } from "./support"

let banco: Banco

beforeAll(async () => {
  banco = await bancoDeTeste()
})

afterAll(async () => {
  await banco.cliente.close()
})

describe("migração base", () => {
  it("roda num PostgreSQL 18", async () => {
    const { rows } = await banco.cliente.query<{ versao: string }>("select current_setting('server_version') as versao")
    expect(rows[0].versao).toMatch(/^18\./)
  })

  it("cria a extensão e a chave de texto", async () => {
    const { rows } = await banco.cliente.query<{ extname: string }>(
      "select extname from pg_extension where extname = 'btree_gist'",
    )
    expect(rows).toHaveLength(1)
    // No PGlite e no node-postgres, execute devolve o resultado do driver, com as linhas em rows.
    const resultado = await banco.db.execute<{ chave: string }>(sql`select chave_texto('  Educação   Física ') as chave`)
    expect(resultado.rows[0].chave).toBe("educacao fisica")
  })
})

describe("carga inicial", () => {
  it("grava os três turnos e a configuração", async () => {
    const turnos = await banco.db.select().from(turno).orderBy(turno.ordem)
    expect(turnos.map((t) => `${t.id} ${t.nome}`)).toEqual(["1 Manhã", "2 Tarde", "3 Noite"])

    const linhas = await banco.db.select().from(configuracao)
    expect(linhas).toEqual([{ id: true, limiteSobraCadeiras: 0.5 }])
  })

  it("recusa dois turnos com a mesma ordem", async () => {
    await recusa(banco.db.insert(turno).values({ id: 4, nome: "Integral", ordem: 1 }), "turno_ordem_key")
  })
})

describe("migração regras: histórico", () => {
  it("recusa gravar sem autor", async () => {
    await definirAutor(banco, null)
    await recusa(
      banco.db.insert(usuario).values({ nome: "Sem Autor", login: "sem.autor", email: "sem.autor@ifal.edu.br" }),
      "informe app.usuario_id",
    )
  })

  it("grava uma linha de histórico com o autor em cada inclusão", async () => {
    const autor = await criarAutor(banco)
    await banco.db.insert(semestre).values({ codigo: "2026.1", inicio: "2026-02-09", fim: "2026-07-10" })

    const linhas = await banco.db
      .select({ entidade: registroHistorico.entidade, acao: registroHistorico.acao, usuarioId: registroHistorico.usuarioId })
      .from(registroHistorico)
      .orderBy(registroHistorico.id)
    expect(linhas).toEqual([
      { entidade: "usuario", acao: "inclusao", usuarioId: autor.id },
      { entidade: "semestre", acao: "inclusao", usuarioId: autor.id },
    ])
  })

  it("recusa login repetido sem diferença de caixa (índice por expressão)", async () => {
    await recusa(
      banco.db.insert(usuario).values({ nome: "Paulo 2", login: "Paulo.Lima", email: "outro@ifal.edu.br" }),
      "usuario_login",
    )
  })

  it("atualiza atualizado_em pelo gatilho", async () => {
    const [antes] = await banco.db
      .update(usuario)
      .set({ atualizadoEm: new Date("2026-01-01T00:00:00Z") })
      .where(eq(usuario.login, "paulo.lima"))
      .returning()
    // O gatilho troca o valor informado por now().
    expect(antes.atualizadoEm.getTime()).toBeGreaterThan(new Date("2026-01-01T00:00:00Z").getTime())
  })
})

describe("migração regras: restrições de exclusão e visões", () => {
  it("recusa dois semestres com períodos sobrepostos", async () => {
    await recusa(
      banco.db.insert(semestre).values({ codigo: "2026.2", inicio: "2026-07-01", fim: "2026-12-18" }),
      "semestre_daterange_excl",
    )
  })

  it("cria as cinco visões e uso_da_sala", async () => {
    const { rows } = await banco.cliente.query<{ nome: string }>(
      `select viewname as nome from pg_views where schemaname = 'public'
       union all
       select proname from pg_proc where proname = 'uso_da_sala'
       order by 1`,
    )
    expect(rows.map((r) => r.nome)).toEqual([
      "uso_da_sala",
      "vw_aula_fora_da_sala",
      "vw_capacidade_sala",
      "vw_defeito_sala",
      "vw_quantidade_aula",
      "vw_quantidade_turma",
    ])
  })
})
