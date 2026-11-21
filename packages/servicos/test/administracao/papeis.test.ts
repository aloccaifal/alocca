import { type Executor, schema } from "@aloca/banco"
import { PAPEL_ADMINISTRADOR as NO_BANCO } from "@aloca/banco/autenticacao"
import { administracao } from "@aloca/contratos"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { alterarPapel, definirPermissao, excluirPapel, incluirPapel, listarPapeis } from "../../src/administracao/papeis"
import { alterarUsuario } from "../../src/administracao/usuarios"
import { recusa, usarBancoDeDemonstracao } from "../apoio"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function idDoPapel(db: Executor, nome: string) {
  const [papel] = await db.select({ id: schema.papel.id }).from(schema.papel).where(eq(schema.papel.nome, nome))
  return papel.id
}

async function idDoUsuario(db: Executor, login: string) {
  const [usuario] = await db.select({ id: schema.usuario.id }).from(schema.usuario).where(eq(schema.usuario.login, login))
  return usuario.id
}

it("names the fixed role as the database does", () => {
  expect(administracao.PAPEL_ADMINISTRADOR).toBe(NO_BANCO)
})

describe("listarPapeis", () => {
  it("lists the reference roles with the prototype matrix and who has each one", async () => {
    const { itens } = await emTransacao(async (db) => listarPapeis(await contextoDe(db, "paulo.lima"), undefined))
    expect(itens.map((p) => p.nome)).toEqual(["alocação", "mapeamento", "Administrador"])
    const [alocacao, mapeamento, administrador] = itens
    expect(alocacao.permissoes).toMatchObject({ alocacao: "consultar_e_alterar", vistoria: "consultar", administracao: "sem_acesso" })
    expect(mapeamento.permissoes).toMatchObject({ cadastros: "consultar_e_alterar", vistoria: "consultar_e_alterar" })
    expect(administrador.permissoes.administracao).toBe("consultar_e_alterar")
    expect(mapeamento.usuarios.map((u) => u.nome)).toEqual(["Joana Prado", "Paulo Henrique Lima", "Rogério Alves", "Tiago Ramos"])
    expect(itens.map((p) => p.fixo)).toEqual([false, false, true])
  })
})

describe("incluirPapel", () => {
  it("starts by reading every area but the Administração, as in the prototype", async () => {
    const papel = await emTransacao(async (db) =>
      incluirPapel(await contextoDe(db, "paulo.lima"), { nome: "Coordenação", descricao: "Acompanha o semestre." }),
    )
    expect(papel.permissoes).toMatchObject({ semestres: "consultar", alocacao: "consultar", administracao: "sem_acesso" })
    expect(papel.usuarios).toEqual([])
  })

  it("copies the permissions of another role, or starts with none", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const mapeamento = await idDoPapel(db, "mapeamento")
      const copia = await incluirPapel(ctx, { nome: "Vistoria", base: { tipo: "copiar", papelId: mapeamento } })
      const { itens } = await listarPapeis(ctx, undefined)
      expect(copia.permissoes).toEqual(itens.find((p) => p.id === mapeamento)!.permissoes)
      const vazio = await incluirPapel(ctx, { nome: "Visitante", base: { tipo: "nada" } })
      expect(new Set(Object.values(vazio.permissoes))).toEqual(new Set(["sem_acesso"]))
    })
  })

  it("refuses a name another role uses, without minding accents or case", async () => {
    const erro = await emTransacao(async (db) =>
      recusa(incluirPapel(await contextoDe(db, "paulo.lima"), { nome: "ALOCACAO" }), "regra"),
    )
    expect(erro.message).toBe("Já existe um papel com o nome alocação.")
  })
})

describe("alterarPapel", () => {
  it("renames a role", async () => {
    const papel = await emTransacao(async (db) =>
      alterarPapel(await contextoDe(db, "paulo.lima"), {
        id: await idDoPapel(db, "mapeamento"),
        nome: "mapeamento e vistoria",
        descricao: "Salas e vistoria.",
      }),
    )
    expect(papel).toMatchObject({ nome: "mapeamento e vistoria", descricao: "Salas e vistoria." })
  })

  it("keeps the name of the Administrador role, but lets its description change", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const id = await idDoPapel(db, "Administrador")
      await recusa(alterarPapel(ctx, { id, nome: "Gestão" }), "regra")
      expect((await alterarPapel(ctx, { id, nome: "Administrador", descricao: "Usuários e papéis." })).descricao).toBe(
        "Usuários e papéis.",
      )
    })
  })
})

describe("excluirPapel", () => {
  it("deletes a role nobody has", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const { id } = await incluirPapel(ctx, { nome: "Temporário" })
      await excluirPapel(ctx, { id })
      const { itens } = await listarPapeis(ctx, undefined)
      expect(itens.map((p) => p.nome)).not.toContain("Temporário")
    })
  })

  it("refuses a role that people still have, and says who", async () => {
    const erro = await emTransacao(async (db) =>
      recusa(excluirPapel(await contextoDe(db, "paulo.lima"), { id: await idDoPapel(db, "alocação") }), "regra"),
    )
    expect(erro.message).toBe(
      "O papel alocação está com Marina Costa, Paulo Henrique Lima. Tire o papel desses usuários antes de excluir.",
    )
  })

  it("never deletes the Administrador role", async () => {
    await emTransacao(async (db) =>
      recusa(excluirPapel(await contextoDe(db, "paulo.lima"), { id: await idDoPapel(db, "Administrador") }), "regra"),
    )
  })
})

describe("definirPermissao (RF099, RF100)", () => {
  it("changes one cell of the matrix", async () => {
    const papel = await emTransacao(async (db) =>
      definirPermissao(await contextoDe(db, "paulo.lima"), {
        papelId: await idDoPapel(db, "alocação"),
        area: "vistoria",
        nivel: "consultar_e_alterar",
      }),
    )
    expect(papel.permissoes.vistoria).toBe("consultar_e_alterar")
  })

  it("keeps the Administração of the Administrador role fixed", async () => {
    const erro = await emTransacao(async (db) =>
      recusa(
        definirPermissao(await contextoDe(db, "paulo.lima"), {
          papelId: await idDoPapel(db, "Administrador"),
          area: "administracao",
          nivel: "consultar",
        }),
        "regra",
      ),
    )
    expect(erro.message).toContain("é fixa")
  })

  it("refuses a change that leaves no active account able to change the Administração", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      // A Marina passa a administrar por outro papel, e o Paulo deixa o Administrador.
      const gestao = await incluirPapel(ctx, { nome: "Gestão", base: { tipo: "nada" } })
      await definirPermissao(ctx, { papelId: gestao.id, area: "administracao", nivel: "consultar_e_alterar" })
      await alterarUsuario(ctx, {
        id: await idDoUsuario(db, "marina.costa"),
        nome: "Marina Costa",
        email: "marina.costa@ifal.edu.br",
        papelIds: [gestao.id],
      })
      await alterarUsuario(ctx, {
        id: await idDoUsuario(db, "paulo.lima"),
        nome: "Paulo Henrique Lima",
        email: "paulo.lima@ifal.edu.br",
        papelIds: [await idDoPapel(db, "alocação")],
      })
      // Agora, tirar a Administração da Gestão deixaria o sistema sem quem a altere.
      const daMarina = await contextoDe(db, "marina.costa")
      await recusa(definirPermissao(daMarina, { papelId: gestao.id, area: "administracao", nivel: "consultar" }), "regra")
    })
  })

  it("is only for whoever can change the Administração", async () => {
    await emTransacao(async (db) =>
      recusa(
        definirPermissao(await contextoDe(db, "marina.costa"), {
          papelId: await idDoPapel(db, "alocação"),
          area: "vistoria",
          nivel: "consultar_e_alterar",
        }),
        "sem_permissao",
      ),
    )
  })
})
