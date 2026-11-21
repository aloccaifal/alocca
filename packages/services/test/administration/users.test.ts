import { type Executor, schema } from "@aloca/database"
import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { EntradaInvalida } from "../../src/errors"
import {
  alterarUsuario,
  desativarUsuario,
  incluirUsuario,
  listarUsuarios,
  reativarUsuario,
  redefinirSenha,
} from "../../src/administration/users"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function idDoPapel(db: Executor, nome: string) {
  const [papel] = await db.select({ id: schema.papel.id }).from(schema.papel).where(eq(schema.papel.nome, nome))
  return papel.id
}

async function idDoUsuario(db: Executor, login: string) {
  const [usuario] = await db.select({ id: schema.usuario.id }).from(schema.usuario).where(eq(schema.usuario.login, login))
  return usuario.id
}

async function senhaGravada(db: Executor, usuarioId: number) {
  const [conta] = await db
    .select({ senha: schema.conta.senha })
    .from(schema.conta)
    .where(and(eq(schema.conta.usuarioId, usuarioId), eq(schema.conta.provedorId, "credential")))
  return conta?.senha
}

describe("listarUsuarios", () => {
  it("lists the accounts by name, with the roles of each one", async () => {
    const { itens } = await emTransacao(async (db) => listarUsuarios(await contextoDe(db, "paulo.lima"), undefined))
    expect(itens.map((u) => u.login)).toEqual(["joana.prado", "marina.costa", "paulo.lima", "rogerio.alves", "tiago.ramos"])
    const paulo = itens.find((u) => u.login === "paulo.lima")!
    expect(paulo.papeis.map((p) => p.nome)).toEqual(["Administrador", "alocação", "mapeamento"])
    expect(itens.find((u) => u.login === "rogerio.alves")!.ativo).toBe(false)
  })

  it("is only for whoever can read the Administração", async () => {
    await emTransacao(async (db) => recusa(listarUsuarios(await contextoDe(db, "marina.costa"), undefined), "sem_permissao"))
  })
})

describe("incluirUsuario", () => {
  it("creates the account with the roles and a password shown once", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const { usuario, senha } = await incluirUsuario(ctx, {
        nome: "Ana Souza",
        login: "Ana.Souza",
        email: "Ana.Souza@IFAL.edu.br",
        ramal: " 2150 ",
        papelIds: [await idDoPapel(db, "mapeamento")],
      })
      expect(usuario).toMatchObject({
        nome: "Ana Souza",
        login: "ana.souza",
        email: "ana.souza@ifal.edu.br",
        ramal: "2150",
        ativo: true,
        papeis: [{ nome: "mapeamento" }],
      })
      expect(senha).toHaveLength(16)
      const gravada = await senhaGravada(db, usuario.id)
      expect(gravada).toBeTruthy()
      expect(gravada).not.toContain(senha)
    })
  })

  it("refuses a login or an e-mail another account already uses", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const papelIds = [await idDoPapel(db, "alocação")]
      const login = await recusa(
        incluirUsuario(ctx, { nome: "Outra Marina", login: "Marina.Costa", email: "outra@ifal.edu.br", papelIds }),
        "regra",
      )
      expect(login.message).toBe("Já existe o usuário marina.costa.")
      const [marina] = await db.select().from(schema.usuario).where(eq(schema.usuario.login, "marina.costa"))
      const email = await recusa(
        incluirUsuario(ctx, { nome: "Outra", login: "outra", email: marina.email.toUpperCase(), papelIds }),
        "regra",
      )
      expect(email.message).toBe(`O e-mail ${marina.email} já é de outra conta.`)
    })
  })

  it("says what is wrong in each field", async () => {
    const erro = await emTransacao(async (db) =>
      recusa(
        incluirUsuario(await contextoDe(db, "paulo.lima"), {
          nome: "Ana",
          login: "ana souza",
          email: "ana",
          papelIds: [],
        }),
        "entrada_invalida",
      ),
    )
    const { campos } = erro as EntradaInvalida
    expect(Object.keys(campos).sort()).toEqual(["email", "login", "papelIds"])
    expect(campos.papelIds).toEqual(["Marque ao menos um papel."])
    expect(campos.login[0]).toContain("letras sem acento")
  })

  it("refuses a role that does not exist", async () => {
    await emTransacao(async (db) =>
      recusa(
        incluirUsuario(await contextoDe(db, "paulo.lima"), {
          nome: "Ana",
          login: "ana",
          email: "ana@ifal.edu.br",
          papelIds: [9999],
        }),
        "regra",
      ),
    )
  })
})

describe("alterarUsuario", () => {
  it("changes the data and the roles of the account", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const marina = await idDoUsuario(db, "marina.costa")
      const alterado = await alterarUsuario(ctx, {
        id: marina,
        nome: "Marina Costa Lima",
        email: "marina.lima@ifal.edu.br",
        ramal: "",
        papelIds: [await idDoPapel(db, "alocação"), await idDoPapel(db, "mapeamento")],
      })
      expect(alterado).toMatchObject({
        login: "marina.costa",
        nome: "Marina Costa Lima",
        ramal: null,
        papeis: [{ nome: "alocação" }, { nome: "mapeamento" }],
      })
    })
  })

  it("refuses to leave no active account able to change the Administração", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const paulo = await idDoUsuario(db, "paulo.lima")
      const semAdministrador = [await idDoPapel(db, "alocação")]
      const erro = await recusa(
        alterarUsuario(ctx, { id: paulo, nome: "Paulo Henrique Lima", email: "paulo.lima@ifal.edu.br", papelIds: semAdministrador }),
        "regra",
      )
      expect(erro.message).toBe("Nenhuma conta restaria ativa e com papel para alterar a Administração.")
      // Nada mudou: a recusa desfez a transação.
      const { itens } = await listarUsuarios(ctx, undefined)
      expect(itens.find((u) => u.id === paulo)!.papeis.map((p) => p.nome)).toContain("Administrador")
    })
  })

  it("lets the Administrador role go once another active account has it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const administrador = await idDoPapel(db, "Administrador")
      const alocacao = await idDoPapel(db, "alocação")
      await alterarUsuario(ctx, {
        id: await idDoUsuario(db, "marina.costa"),
        nome: "Marina Costa",
        email: "marina.costa@ifal.edu.br",
        papelIds: [alocacao, administrador],
      })
      const paulo = await alterarUsuario(ctx, {
        id: await idDoUsuario(db, "paulo.lima"),
        nome: "Paulo Henrique Lima",
        email: "paulo.lima@ifal.edu.br",
        papelIds: [alocacao],
      })
      expect(paulo.papeis.map((p) => p.nome)).toEqual(["alocação"])
    })
  })

  it("answers not found for an account that does not exist", async () => {
    await emTransacao(async (db) =>
      recusa(
        alterarUsuario(await contextoDe(db, "paulo.lima"), {
          id: 9999,
          nome: "Ninguém",
          email: "ninguem@ifal.edu.br",
          papelIds: [await idDoPapel(db, "alocação")],
        }),
        "nao_encontrado",
      ),
    )
  })
})

describe("desativarUsuario e reativarUsuario (RN46)", () => {
  it("deactivates and reactivates an account", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const joana = await idDoUsuario(db, "joana.prado")
      expect((await desativarUsuario(ctx, { id: joana })).ativo).toBe(false)
      expect((await reativarUsuario(ctx, { id: joana })).ativo).toBe(true)
    })
  })

  it("refuses to deactivate the last account able to change the Administração", async () => {
    await emTransacao(async (db) => {
      const erro = await recusa(
        desativarUsuario(await contextoDe(db, "paulo.lima"), { id: await idDoUsuario(db, "paulo.lima") }),
        "regra",
      )
      expect(erro.message).toContain("pelo menos um usuário ativo que possa alterar a Administração")
    })
  })
})

describe("redefinirSenha", () => {
  it("generates a new password and replaces the old one", async () => {
    await emTransacao(async (db) => {
      const joana = await idDoUsuario(db, "joana.prado")
      const antes = await senhaGravada(db, joana)
      const { senha, usuario } = await redefinirSenha(await contextoDe(db, "paulo.lima"), { id: joana })
      expect(usuario.login).toBe("joana.prado")
      expect(senha).toHaveLength(16)
      expect(await senhaGravada(db, joana)).not.toBe(antes)
    })
  })

  it("answers not found for an account that does not exist", async () => {
    await emTransacao(async (db) => recusa(redefinirSenha(await contextoDe(db, "paulo.lima"), { id: 9999 }), "nao_encontrado"))
  })
})
