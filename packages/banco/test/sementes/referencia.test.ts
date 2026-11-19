/** Fase 6: a semente de referência grava os papéis e as permissões do protótipo, sem desfazer o que a Administração mudou. */
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"

import { papel, permissao } from "../../src/schema"
import { gravarPapeisDeReferencia, PAPEIS_DE_REFERENCIA, PAPEL_ADMINISTRADOR } from "../../src/sementes/referencia"
import { comAutor } from "../../src/transacao"
import { incluirPrimeiroAdministrador, papeisDoUsuario, permissoesDoUsuario } from "../../src/usuarios"
import { type Banco, bancoDeTeste } from "../apoio"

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

  it("inclui o papel que falta, com as permissões dele", async () => {
    await comAutor(banco.db, autor, async (tx) => {
      const [alocacao] = await tx.select().from(papel).where(eq(papel.nome, "alocação"))
      await tx.delete(papel).where(eq(papel.id, alocacao.id))
    })

    await comAutor(banco.db, autor, (tx) => gravarPapeisDeReferencia(tx))

    expect(await permissoesDoPapel("alocação")).toEqual(PAPEIS_DE_REFERENCIA[0].permissoes)
  })
})
