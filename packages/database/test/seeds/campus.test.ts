import { count } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"

import * as schema from "../../src/schema"
import { semearSalas } from "../../src/seeds/campus"
import { SementeRecusada } from "../../src/seeds/demo"
import { lerDadosDoPrototipo } from "../../src/seeds/prototype"
import { incluirPrimeiroAdministrador } from "../../src/users"
import { type Banco, bancoDeTeste } from "../support"

let banco: Banco
let autorId: number

async function contar(tabela: typeof schema.sala | typeof schema.bloco | typeof schema.semestre | typeof schema.turma | typeof schema.vistoria) {
  const [{ n }] = await banco.db.select({ n: count() }).from(tabela)
  return n
}

beforeEach(async () => {
  banco = await bancoDeTeste()
  const { usuario } = await incluirPrimeiroAdministrador(banco.db, {
    nome: "Paulo Henrique Lima",
    login: "paulo.lima",
    email: "paulo.lima@ifal.edu.br",
    senha: "senha-do-paulo",
  })
  autorId = usuario.id
}, 120_000)

describe("semearSalas", () => {
  it("grava blocos, itens e salas do protótipo e nada de semestre ou turma", async () => {
    const D = lerDadosDoPrototipo()
    const r = await semearSalas(banco.db, autorId)
    expect(r.salas).toBe(D.salas.length)
    expect(r.blocos).toBe(D.blocos.length)
    expect(await contar(schema.sala)).toBe(r.salas)
    expect(await contar(schema.bloco)).toBe(r.blocos)
    expect(await contar(schema.semestre)).toBe(0)
    expect(await contar(schema.turma)).toBe(0)
    expect(await contar(schema.vistoria)).toBe(0)
  })

  it("recusa quando já há sala", async () => {
    await semearSalas(banco.db, autorId)
    await expect(semearSalas(banco.db, autorId)).rejects.toBeInstanceOf(SementeRecusada)
  })
})
