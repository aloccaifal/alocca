/**
 * Fase 5: entrada, sessão e saída pelo Better Auth, com os usuários incluídos
 * pelo serviço de usuários (B15). No PGlite, com as migrações reais.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { type Autenticacao, criarAutenticacao, MENSAGEM_USUARIO_INATIVO } from "../../src/autenticacao"
import {
  desativarUsuario,
  incluirPrimeiroAdministrador,
  incluirUsuario,
  reativarUsuario,
  redefinirSenha,
} from "../../src/usuarios"
import { type Banco, bancoDeTeste } from "../apoio"

let banco: Banco
let auth: Autenticacao
let administradorId: number

beforeAll(async () => {
  banco = await bancoDeTeste()
  auth = criarAutenticacao(banco.db, {
    segredo: "segredo-de-teste-com-mais-de-trinta-e-dois-caracteres",
    url: "http://localhost:3000",
  })
  const { usuario } = await incluirPrimeiroAdministrador(banco.db, {
    nome: "Paulo Henrique Lima",
    login: "Paulo.Lima",
    email: "paulo.lima@ifal.edu.br",
    senha: "senha-do-paulo",
  })
  administradorId = usuario.id
})

afterAll(async () => {
  await banco.cliente.close()
})

/** Entra pelo login e devolve os cabeçalhos com o cookie da sessão. */
async function entrar(login: string, senha: string) {
  const { headers } = await auth.api.signInUsername({ body: { username: login, password: senha }, returnHeaders: true })
  return new Headers({ cookie: headers.get("set-cookie") ?? "" })
}

let numero = 0
/** Inclui um usuário comum, pela Administração. */
async function novoUsuario(senha = "senha-da-ana") {
  numero++
  const usuario = await incluirUsuario(banco.db, administradorId, {
    nome: `Ana Souza ${numero}`,
    login: `ana.souza${numero}`,
    email: `ana.souza${numero}@ifal.edu.br`,
    senha,
  })
  return { ...usuario, senha }
}

describe("entrada", () => {
  it("entra pelo login, sem diferença de caixa, e a sessão traz o login e o campo ativo", async () => {
    const cabecalhos = await entrar("PAULO.LIMA", "senha-do-paulo")
    const sessao = await auth.api.getSession({ headers: cabecalhos })

    expect(sessao?.user).toMatchObject({ name: "Paulo Henrique Lima", username: "paulo.lima", ativo: true })
    expect(Number(sessao?.user.id)).toBe(administradorId)
  })

  it("entra pelo e-mail cadastrado com maiúsculas", async () => {
    const ana = await incluirUsuario(banco.db, administradorId, {
      nome: "Ana Ribeiro",
      login: "ana.ribeiro",
      email: "  Ana.Ribeiro@IFAL.edu.br ",
      senha: "senha-da-ana",
    })
    expect(ana.email).toBe("ana.ribeiro@ifal.edu.br")

    const resposta = await auth.api.signInEmail({ body: { email: "ANA.RIBEIRO@ifal.edu.br", password: "senha-da-ana" } })
    expect(Number(resposta.user.id)).toBe(ana.id)
  })

  it("recusa no cadastro a senha que o Better Auth não aceitaria na entrada (mais de 128)", async () => {
    await expect(
      incluirUsuario(banco.db, administradorId, {
        nome: "Senha Longa",
        login: "senha.longa",
        email: "senha.longa@ifal.edu.br",
        senha: "x".repeat(129),
      }),
    ).rejects.toThrow(/de 8 a 128/)
    await expect(redefinirSenha(banco.db, administradorId, administradorId, "x".repeat(129))).rejects.toThrow(/de 8 a 128/)
  })

  it("entra pelo e-mail", async () => {
    const resposta = await auth.api.signInEmail({ body: { email: "paulo.lima@ifal.edu.br", password: "senha-do-paulo" } })
    expect(resposta.user.email).toBe("paulo.lima@ifal.edu.br")
  })

  it("recusa a senha errada", async () => {
    await expect(entrar("paulo.lima", "errada-errada")).rejects.toThrow()
  })

  it("o cadastro aberto está desligado: usuário novo só pela Administração", async () => {
    await expect(
      auth.api.signUpEmail({
        body: { name: "Intruso", email: "intruso@exemplo.com", password: "senha-do-intruso", username: "intruso" },
      }),
    ).rejects.toThrow()
  })

  it("sair encerra a sessão", async () => {
    const cabecalhos = await entrar("paulo.lima", "senha-do-paulo")
    await auth.api.signOut({ headers: cabecalhos })
    expect(await auth.api.getSession({ headers: cabecalhos })).toBeNull()
  })
})

describe("usuário inativo (RN46)", () => {
  it("não entra, com a mensagem do protótipo", async () => {
    const ana = await novoUsuario()
    await desativarUsuario(banco.db, administradorId, ana.id)

    await expect(entrar(ana.login, ana.senha)).rejects.toThrow(MENSAGEM_USUARIO_INATIVO)
  })

  it("desativar encerra as sessões que estavam abertas", async () => {
    const ana = await novoUsuario()
    const cabecalhos = await entrar(ana.login, ana.senha)
    expect(await auth.api.getSession({ headers: cabecalhos })).not.toBeNull()

    await desativarUsuario(banco.db, administradorId, ana.id)
    expect(await auth.api.getSession({ headers: cabecalhos })).toBeNull()
  })

  it("reativado, volta a entrar com a mesma senha", async () => {
    const ana = await novoUsuario()
    await desativarUsuario(banco.db, administradorId, ana.id)
    await reativarUsuario(banco.db, administradorId, ana.id)

    await expect(entrar(ana.login, ana.senha)).resolves.toBeInstanceOf(Headers)
  })
})

describe("senha", () => {
  it("a Administração redefine a senha: a antiga deixa de valer e as sessões caem", async () => {
    const ana = await novoUsuario()
    const cabecalhos = await entrar(ana.login, ana.senha)

    await redefinirSenha(banco.db, administradorId, ana.id, "senha-nova-da-ana")

    expect(await auth.api.getSession({ headers: cabecalhos })).toBeNull()
    await expect(entrar(ana.login, ana.senha)).rejects.toThrow()
    await expect(entrar(ana.login, "senha-nova-da-ana")).resolves.toBeInstanceOf(Headers)
  })

  it("o próprio usuário troca a senha pelo Better Auth, sem autor informado", async () => {
    const ana = await novoUsuario()
    const cabecalhos = await entrar(ana.login, ana.senha)

    await auth.api.changePassword({
      headers: cabecalhos,
      body: { currentPassword: ana.senha, newPassword: "trocada-pela-ana", revokeOtherSessions: true },
    })

    await expect(entrar(ana.login, "trocada-pela-ana")).resolves.toBeInstanceOf(Headers)
  })
})
