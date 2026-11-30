/** Fase 6: a semente de referência grava os papéis e as permissões do protótipo, sem desfazer o que a Administração mudou. */
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"

import { faixaPadrao, papel, permissao, usuario } from "../../src/schema"
import { SementeRecusada } from "../../src/seeds/errors"
import { ADMINISTRADOR_INICIAL, semearReferencia } from "../../src/seeds/production"
import { gravarPapeisDeReferencia, PAPEIS_DE_REFERENCIA, PAPEL_ADMINISTRADOR } from "../../src/seeds/reference"
import { comAutor } from "../../src/transaction"
import { desativarUsuario, incluirPrimeiroAdministrador, incluirUsuario, papeisDoUsuario, permissoesDoUsuario } from "../../src/users"
import { type Banco, bancoDeTeste } from "../support"

let banco: Banco
let autor: number

beforeEach(async () => {
  banco = await bancoDeTeste()
  const { usuario } = await incluirPrimeiroAdministrador(banco.db, {
    nome: "Paulo Henrique Lima",
    login: "paulo.lima",
    email: "paulo.lima@ifal.edu.br",
    senha: "senha-do-paulo",
  })
  autor = usuario.id
})

const permissoesDoPapel = async (nome: string) => {
  const linhas = await banco.db
    .select({ area: permissao.area, nivel: permissao.nivel })
    .from(permissao)
    .innerJoin(papel, eq(papel.id, permissao.papelId))
    .where(eq(papel.nome, nome))
  return Object.fromEntries(linhas.map((l) => [l.area, l.nivel]))
}

describe("semente de referência", () => {
  it("o administrador inicial já recebe os três papéis, com a matriz do protótipo", async () => {
    expect(await papeisDoUsuario(banco.db, autor)).toEqual([PAPEL_ADMINISTRADOR, "alocação", "mapeamento"])
    for (const referencia of PAPEIS_DE_REFERENCIA) {
      expect(await permissoesDoPapel(referencia.nome), referencia.nome).toEqual(referencia.permissoes)
    }
    // Juntos, os três papéis permitem consultar e alterar todas as áreas.
    expect(new Set(Object.values(await permissoesDoUsuario(banco.db, autor)))).toEqual(new Set(["consultar_e_alterar"]))
  })

  it("rodar de novo não duplica nem desfaz o que a Administração mudou", async () => {
    const [mapeamento] = await banco.db.select().from(papel).where(eq(papel.nome, "mapeamento"))
    await comAutor(banco.db, autor, (tx) =>
      tx.update(permissao).set({ nivel: "consultar_e_alterar" }).where(eq(permissao.papelId, mapeamento.id)),
    )

    const ids = await comAutor(banco.db, autor, (tx) => gravarPapeisDeReferencia(tx))

    expect(ids.get("mapeamento")).toBe(mapeamento.id)
    expect(await banco.db.select().from(papel)).toHaveLength(3)
    expect(new Set(Object.values(await permissoesDoPapel("mapeamento")))).toEqual(new Set(["consultar_e_alterar"]))
  })

  it("o papel Administrador consulta e altera todas as áreas", async () => {
    const permissoes = await permissoesDoPapel(PAPEL_ADMINISTRADOR)
    expect(Object.keys(permissoes)).toHaveLength(8)
    expect(new Set(Object.values(permissoes))).toEqual(new Set(["consultar_e_alterar"]))
  })

  it("acerta o Administrador que já existia com outras permissões", async () => {
    const [administrador] = await banco.db.select().from(papel).where(eq(papel.nome, PAPEL_ADMINISTRADOR))
    await comAutor(banco.db, autor, (tx) =>
      tx.update(permissao).set({ nivel: "consultar" }).where(eq(permissao.papelId, administrador.id)),
    )

    await comAutor(banco.db, autor, (tx) => gravarPapeisDeReferencia(tx))

    expect(new Set(Object.values(await permissoesDoPapel(PAPEL_ADMINISTRADOR)))).toEqual(new Set(["consultar_e_alterar"]))
  })

  it("inclui o papel que falta, com as permissões dele", async () => {
    await comAutor(banco.db, autor, async (tx) => {
      const [alocacao] = await tx.select().from(papel).where(eq(papel.nome, "alocação"))
      await tx.delete(papel).where(eq(papel.id, alocacao.id))
    })

    await comAutor(banco.db, autor, (tx) => gravarPapeisDeReferencia(tx))

    expect(await permissoesDoPapel("alocação")).toEqual(PAPEIS_DE_REFERENCIA[0].permissoes)
  })
})

describe("semearReferencia", () => {
  const SENHA = "senha-do-admin"
  let vazio: Banco

  beforeEach(async () => {
    vazio = await bancoDeTeste()
  })

  it("cria o admin com a senha informada, os papéis e as faixas padrão", async () => {
    const resultado = await semearReferencia(vazio.db, { senhaDoAdministrador: SENHA })

    expect(resultado).toMatchObject({ administradorCriado: true, autor: { login: "admin" }, faixasIncluidas: 16 })
    expect([...resultado.papeis].sort()).toEqual([PAPEL_ADMINISTRADOR, "alocação", "mapeamento"])
    const [admin] = await vazio.db.select().from(usuario)
    expect(admin).toMatchObject({ nome: ADMINISTRADOR_INICIAL.nome, login: "admin", email: "admin@ifal.edu.br", ativo: true })
    expect(await papeisDoUsuario(vazio.db, admin.id)).toContain(PAPEL_ADMINISTRADOR)
  })

  it("recusa sem senha num banco sem usuários", async () => {
    await expect(semearReferencia(vazio.db, {})).rejects.toThrow(
      new SementeRecusada("Defina ADMIN_SENHA no .env para criar o administrador inicial."),
    )
    await expect(semearReferencia(vazio.db, { senhaDoAdministrador: "" })).rejects.toBeInstanceOf(SementeRecusada)
    expect(await vazio.db.select().from(usuario)).toHaveLength(0)
  })

  it("recusa senha curta", async () => {
    await expect(semearReferencia(vazio.db, { senhaDoAdministrador: "curta" })).rejects.toThrow(/A senha precisa ter de 8 a/)
    expect(await vazio.db.select().from(usuario)).toHaveLength(0)
  })

  it("o autor pode ser quem altera a Administração por outro papel, com o admin desativado", async () => {
    const { autor: admin } = await semearReferencia(vazio.db, { senhaDoAdministrador: SENHA })
    const [gestao] = await comAutor(vazio.db, admin.id, async (tx) => {
      const [novo] = await tx.insert(papel).values({ nome: "gestão", descricao: "Administra." }).returning()
      await tx.insert(permissao).values({ papelId: novo.id, area: "administracao", nivel: "consultar_e_alterar" })
      return [novo]
    })
    const outro = await incluirUsuario(vazio.db, admin.id, {
      nome: "Ana Gestora",
      login: "ana.gestora",
      email: "ana.gestora@ifal.edu.br",
      senha: SENHA,
      papelIds: [gestao.id],
    })
    await desativarUsuario(vazio.db, outro.id, admin.id)

    const resultado = await semearReferencia(vazio.db, {})
    expect(resultado.autor.login).toBe("ana.gestora")
  })

  it("num banco com usuários não cria outro nem duplica as faixas", async () => {
    await semearReferencia(vazio.db, { senhaDoAdministrador: SENHA })
    const segunda = await semearReferencia(vazio.db, {})

    expect(segunda).toMatchObject({ administradorCriado: false, autor: { login: "admin" }, faixasIncluidas: 0 })
    expect(await vazio.db.select().from(usuario)).toHaveLength(1)
    expect(await vazio.db.select().from(faixaPadrao)).toHaveLength(16)
  })
})
