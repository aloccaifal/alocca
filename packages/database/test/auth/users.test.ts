/** Fase 5: serviço de usuários, papéis e permissões, com o autor no histórico (B15, RNF013). */
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"

import { traduzirRecusa } from "../../src/errors"
import { papel, permissao, usuarioPapel } from "../../src/schema"
import {
  desativarUsuario,
  incluirPrimeiroAdministrador,
  incluirUsuario,
  PAPEL_ADMINISTRADOR,
  papeisDoUsuario,
  pode,
  permissoesDoUsuario,
  UsuarioRecusado,
} from "../../src/users"
import { type Banco, bancoDeTeste } from "../support"

const PAULO = { nome: "Paulo Henrique Lima", login: "paulo.lima", email: "paulo.lima@ifal.edu.br", senha: "senha-do-paulo" }
const ANA = { nome: "Ana Souza", login: "Ana.Souza", email: "ana.souza@ifal.edu.br", senha: "senha-da-ana" }

let banco: Banco

beforeEach(async () => {
  banco = await bancoDeTeste()
})

const historico = (entidade: string) =>
  banco.cliente.query<{ usuario_id: number; registro_id: string; acao: string; detalhe: string | null }>(
    `select usuario_id, registro_id, acao, detalhe from registro_historico where entidade = $1 order by id`,
    [entidade],
  )

describe("administrador inicial", () => {
  it("é autor da própria inclusão e recebe o papel Administrador com todas as áreas", async () => {
    const { usuario } = await incluirPrimeiroAdministrador(banco.db, PAULO)

    expect((await historico("usuario")).rows).toEqual([
      { usuario_id: usuario.id, registro_id: String(usuario.id), acao: "inclusao", detalhe: "Administrador inicial" },
    ])
    expect(await papeisDoUsuario(banco.db, usuario.id)).toEqual([PAPEL_ADMINISTRADOR, "alocação", "mapeamento"])
    expect(Object.values(await permissoesDoUsuario(banco.db, usuario.id))).toEqual(Array(8).fill("consultar_e_alterar"))
  })

  it("é recusado quando o sistema já tem usuários", async () => {
    await incluirPrimeiroAdministrador(banco.db, PAULO)
    await expect(incluirPrimeiroAdministrador(banco.db, ANA)).rejects.toBeInstanceOf(UsuarioRecusado)
  })
})

describe("incluirUsuario", () => {
  it("grava o login em minúsculas, o login como digitado e o autor no histórico", async () => {
    const { usuario: paulo } = await incluirPrimeiroAdministrador(banco.db, PAULO)
    const ana = await incluirUsuario(banco.db, paulo.id, ANA)

    expect(ana).toMatchObject({ login: "ana.souza", loginExibicao: "Ana.Souza", ativo: true })
    expect((await historico("usuario")).rows.at(-1)).toMatchObject({ usuario_id: paulo.id, registro_id: String(ana.id) })
  })

  it("recusa login fora das regras, senha curta e e-mail inválido, antes de ir ao banco", async () => {
    const { usuario: paulo } = await incluirPrimeiroAdministrador(banco.db, PAULO)

    await expect(incluirUsuario(banco.db, paulo.id, { ...ANA, login: "ana souza" })).rejects.toThrow(/O login tem de 3 a 30/)
    await expect(incluirUsuario(banco.db, paulo.id, { ...ANA, senha: "curta" })).rejects.toThrow(/de 8 a 128/)
    await expect(incluirUsuario(banco.db, paulo.id, { ...ANA, email: "ana.souza" })).rejects.toThrow(/e-mail válido/)
  })

  it("login repetido, sem diferença de caixa, volta com a mensagem traduzida", async () => {
    const { usuario: paulo } = await incluirPrimeiroAdministrador(banco.db, PAULO)
    const erro = await incluirUsuario(banco.db, paulo.id, { ...ANA, login: "PAULO.LIMA" }).catch((e: unknown) => e)

    expect(traduzirRecusa(erro)?.mensagem).toBe("Já existe um usuário com esse login.")
  })

  it("dá os papéis informados", async () => {
    const { usuario: paulo, papel: administrador } = await incluirPrimeiroAdministrador(banco.db, PAULO)
    const ana = await incluirUsuario(banco.db, paulo.id, { ...ANA, papelIds: [administrador.id] })

    expect(await papeisDoUsuario(banco.db, ana.id)).toEqual([PAPEL_ADMINISTRADOR])
  })
})

describe("desativarUsuario", () => {
  it("recusa desativar o último usuário ativo que pode alterar a Administração", async () => {
    const { usuario: paulo } = await incluirPrimeiroAdministrador(banco.db, PAULO)
    await expect(desativarUsuario(banco.db, paulo.id, paulo.id)).rejects.toThrow(/pelo menos um usuário ativo/)
  })

  it("com outro administrador ativo, desativa e registra quem desativou", async () => {
    const { usuario: paulo, papel: administrador } = await incluirPrimeiroAdministrador(banco.db, PAULO)
    const ana = await incluirUsuario(banco.db, paulo.id, { ...ANA, papelIds: [administrador.id] })

    const desativado = await desativarUsuario(banco.db, ana.id, paulo.id)

    expect(desativado.ativo).toBe(false)
    expect((await historico("usuario")).rows.at(-1)).toMatchObject({ usuario_id: ana.id, acao: "alteracao" })
  })
})

describe("permissões", () => {
  it("valem o maior nível entre os papéis do usuário", async () => {
    const { usuario: paulo } = await incluirPrimeiroAdministrador(banco.db, PAULO)
    const ana = await incluirUsuario(banco.db, paulo.id, ANA)

    await banco.cliente.exec(`select set_config('app.usuario_id', '${paulo.id}', false)`)
    const [consulta] = await banco.db.insert(papel).values({ nome: "Consulta" }).returning()
    const [alocacao] = await banco.db.insert(papel).values({ nome: "Alocação" }).returning()
    await banco.db.insert(permissao).values([
      { papelId: consulta.id, area: "alocacao", nivel: "consultar" },
      { papelId: consulta.id, area: "mapa_de_salas", nivel: "consultar" },
      { papelId: alocacao.id, area: "alocacao", nivel: "consultar_e_alterar" },
    ])
    await banco.db.insert(usuarioPapel).values([
      { usuarioId: ana.id, papelId: consulta.id },
      { usuarioId: ana.id, papelId: alocacao.id },
    ])

    const permissoes = await permissoesDoUsuario(banco.db, ana.id)
    expect(permissoes).toMatchObject({ alocacao: "consultar_e_alterar", mapa_de_salas: "consultar", administracao: "sem_acesso" })
    expect(pode(permissoes, "alocacao", "consultar_e_alterar")).toBe(true)
    expect(pode(permissoes, "mapa_de_salas", "consultar_e_alterar")).toBe(false)
    expect(pode(permissoes, "mapa_de_salas", "consultar")).toBe(true)
    expect(pode(permissoes, "administracao", "consultar")).toBe(false)
    expect(await papeisDoUsuario(banco.db, ana.id)).toEqual(["Alocação", "Consulta"])
  })

  it("sem papel, o usuário fica sem acesso a todas as áreas", async () => {
    const { usuario: paulo } = await incluirPrimeiroAdministrador(banco.db, PAULO)
    const ana = await incluirUsuario(banco.db, paulo.id, ANA)

    expect(new Set(Object.values(await permissoesDoUsuario(banco.db, ana.id)))).toEqual(new Set(["sem_acesso"]))
    expect(await banco.db.select().from(usuarioPapel).where(eq(usuarioPapel.usuarioId, ana.id))).toEqual([])
  })
})
