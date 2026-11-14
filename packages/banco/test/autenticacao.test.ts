/**
 * Prova de conceito (fase 0): o Better Auth 1.7, com o adaptador Drizzle, grava
 * e lê nas tabelas do modelo (usuario, sessao, conta, verificacao), com nomes em
 * português e id numérico gerado pelo banco (B15), usando o Drizzle 1.0 RC.
 */
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { username } from "better-auth/plugins"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import * as schema from "../src/schema"
import { type Banco, bancoDeTeste, definirAutor, proximoIdDeUsuario } from "./apoio"

let banco: Banco
let auth: ReturnType<typeof criarAuth>

function criarAuth(db: Banco["db"]) {
  const datas = { createdAt: "criadoEm", updatedAt: "atualizadoEm" }
  return betterAuth({
    secret: "segredo-de-teste-com-mais-de-trinta-e-dois-caracteres",
    baseURL: "http://localhost:3000",
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true },
    // validateSchema: false porque o modelo não tem as colunas que não usamos
    // (imagem e nome de exibição do usuário, tokens de OAuth da conta), ver B13.
    // Este teste é que garante que os fluxos usados funcionam com o schema.
    advanced: { database: { generateId: "serial", validateSchema: false } },
    user: {
      modelName: "usuario",
      fields: { name: "nome", emailVerified: "emailVerificado", ...datas },
    },
    session: {
      modelName: "sessao",
      fields: { userId: "usuarioId", expiresAt: "expiraEm", ipAddress: "ip", userAgent: "agente", ...datas },
    },
    account: {
      modelName: "conta",
      fields: { userId: "usuarioId", accountId: "contaId", providerId: "provedorId", password: "senha", ...datas },
    },
    verification: {
      modelName: "verificacao",
      fields: { identifier: "identificador", value: "valor", expiresAt: "expiraEm", ...datas },
    },
    plugins: [username({ schema: { user: { fields: { username: "login", displayUsername: "loginExibicao" } } } })],
  })
}

beforeAll(async () => {
  banco = await bancoDeTeste()
  auth = criarAuth(banco.db)
})

afterAll(async () => {
  await banco.cliente.close()
})

describe("Better Auth com o adaptador Drizzle", () => {
  it("cria o usuário e a credencial nas tabelas do modelo", async () => {
    // O gatilho de histórico exige autor para incluir usuário (B15). No sistema, quem
    // inclui é a Administração (fase 5). Aqui, a primeira usuária é autora da própria
    // inclusão, como nos testes do 05-banco da modelagem.
    await definirAutor(banco, await proximoIdDeUsuario(banco))
    const resposta = await auth.api.signUpEmail({
      body: { name: "Ana Lima", email: "ana.lima@ifal.edu.br", password: "senha-forte-123", username: "ana.lima" },
    })
    expect(resposta.user.email).toBe("ana.lima@ifal.edu.br")

    const [linha] = await banco.db.select().from(schema.usuario).where(eq(schema.usuario.login, "ana.lima"))
    expect(linha.nome).toBe("Ana Lima")
    expect(Number.isInteger(linha.id)).toBe(true)

    const [credencial] = await banco.db.select().from(schema.conta).where(eq(schema.conta.usuarioId, linha.id))
    expect(credencial.provedorId).toBe("credential")
    expect(credencial.senha).toBeTruthy()
    expect(credencial.senha).not.toBe("senha-forte-123")
  })

  it("entra pelo login e devolve a sessão, sem autor informado", async () => {
    // A entrada roda fora das transações da aplicação. Se o Better Auth alterar a linha
    // do usuário, o gatilho usa o próprio usuário como autor (B15).
    await definirAutor(banco, null)
    const { headers } = await auth.api.signInUsername({
      body: { username: "ana.lima", password: "senha-forte-123" },
      returnHeaders: true,
    })
    const cookie = headers.get("set-cookie")
    expect(cookie).toBeTruthy()

    const sessao = await auth.api.getSession({ headers: new Headers({ cookie: cookie! }) })
    expect(sessao?.user.email).toBe("ana.lima@ifal.edu.br")

    // A sessão devolvida está gravada na tabela sessao, ligada ao usuário.
    const [gravada] = await banco.db.select().from(schema.sessao).where(eq(schema.sessao.token, sessao!.session.token))
    expect(String(gravada.usuarioId)).toBe(String(sessao!.user.id))
  })

  it("recusa a senha errada", async () => {
    await expect(
      auth.api.signInUsername({ body: { username: "ana.lima", password: "errada-errada" } }),
    ).rejects.toThrow()
  })
})
