/**
 * Fase 4, no PostgreSQL 18 do Docker: a disputa entre duas gravações na mesma
 * sala (RN31, RNF012) e o cliente do app (node-postgres).
 *
 * Roda com `pnpm test:banco:postgres`, com o banco de pé (`pnpm db:subir`).
 * Sem o banco, os testes são pulados. Cada execução cria um banco temporário,
 * com as migrações e os dados de exemplo, e o apaga no fim.
 */
import { fileURLToPath } from "node:url"

import { config } from "dotenv"
import { sql } from "drizzle-orm"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { type BancoDoApp, banco, criarBanco } from "../../src/cliente"
import { usosDaSala } from "../../src/consultas"
import { reserva, reservaFaixa, semestre, usoFixo } from "../../src/schema"
import { comAutor, ConflitoDeUso, conferirConflito, travarSalas } from "../../src/transacao"
import { desativarUsuario, incluirUsuario, UsuarioRecusado } from "../../src/usuarios"
import type { Transacao } from "../../src/tipos"
import { DADOS_DE_EXEMPLO } from "../regras/exemplo"

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true })
const URL_DO_APP = new URL(process.env.DATABASE_URL ?? "postgres://aloca:aloca@localhost:5432/aloca")
const NOME_TEMPORARIO = `aloca_teste_${process.pid}_${Date.now()}`
const urlDoBanco = (nome: string) => Object.assign(new URL(URL_DO_APP), { pathname: `/${nome}` }).toString()

/** O PostgreSQL do Docker está de pé? */
async function postgresDisponivel() {
  const cliente = new Client({ connectionString: urlDoBanco("postgres"), connectionTimeoutMillis: 2_000 })
  try {
    await cliente.connect()
    return true
  } catch {
    return false
  } finally {
    await cliente.end().catch(() => {})
  }
}

const disponivel = await postgresDisponivel()
if (!disponivel) console.warn("PostgreSQL fora do ar: os testes de concorrência foram pulados. Rode pnpm db:subir.")

/** Roda um comando no banco `postgres` do servidor (criar e apagar o banco temporário). */
async function noServidor(comando: string) {
  const cliente = new Client({ connectionString: urlDoBanco("postgres") })
  await cliente.connect()
  try {
    await cliente.query(comando)
  } finally {
    await cliente.end()
  }
}

/** Uma promessa que outra parte do teste resolve, para ordenar as duas gravações. */
function sinal() {
  let resolver!: () => void
  const promessa = new Promise<void>((r) => (resolver = r))
  return { promessa, dar: () => resolver() }
}

describe.skipIf(!disponivel)("no PostgreSQL do Docker", () => {
  let db: BancoDoApp

  beforeAll(async () => {
    await noServidor(`create database ${NOME_TEMPORARIO}`)
    db = criarBanco(urlDoBanco(NOME_TEMPORARIO), { conexoes: 4 })
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) })
    await db.pool.query(DADOS_DE_EXEMPLO)
  })

  afterAll(async () => {
    await db?.pool.end()
    await noServidor(`drop database if exists ${NOME_TEMPORARIO} with (force)`)
  })

  /** Quantas conexões estão esperando uma trava neste banco. */
  async function esperandoTrava() {
    const { rows } = await db.pool.query<{ n: number }>(
      `select count(*)::int as n from pg_stat_activity where datname = $1 and wait_event_type = 'Lock'`,
      [NOME_TEMPORARIO],
    )
    return rows[0].n
  }

  async function ateAlguemEsperar() {
    for (let i = 0; i < 100; i++) {
      if ((await esperandoTrava()) > 0) return
      await new Promise((r) => setTimeout(r, 20))
    }
    throw new Error("a segunda gravação não ficou esperando a trava")
  }

  /**
   * Duas gravações na sala 2, quarta 29/04, 1ª aula da manhã: um uso fixo não
   * letivo no turno da manhã e uma reserva. A primeira grava e segura a
   * transação aberta; a segunda começa enquanto isso.
   */
  async function disputa(comTrava: boolean, data: string) {
    const primeiraGravou = sinal()
    const podeTerminar = sinal()
    const alvo = { salaId: 2, data, faixaIds: [1] }

    const preparar = async (tx: Transacao) => {
      if (comTrava) await travarSalas(tx, [alvo.salaId])
      await conferirConflito(tx, alvo)
    }

    const primeira = comAutor(db, 1, async (tx) => {
      await preparar(tx)
      await tx.insert(usoFixo).values({ semestreId: 1, salaId: 2, turnoId: 1, atividade: `Monitoria ${data}` })
      primeiraGravou.dar()
      await podeTerminar.promessa
    })

    await primeiraGravou.promessa
    const segunda = comAutor(db, 1, async (tx) => {
      await preparar(tx)
      const [nova] = await tx
        .insert(reserva)
        .values({
          semestreId: 1,
          salaId: 2,
          data,
          responsavelNome: "Coordenação de Hotelaria",
          responsavelVinculo: "coordenação de curso",
          finalidade: "evento",
          participantesPrevistos: 30,
        })
        .returning({ id: reserva.id })
      await tx.insert(reservaFaixa).values({ reservaId: nova.id, faixaHorarioId: 1, salaId: 2, data, situacao: "ativa" })
    })

    // Com a trava, a segunda fica parada nela até a primeira terminar.
    if (comTrava) await ateAlguemEsperar()
    else await segunda.catch(() => {})
    podeTerminar.dar()

    return Promise.allSettled([primeira, segunda])
  }

  it("com a trava, a segunda gravação espera, vê o uso da primeira e acusa conflito (RN31, RNF012)", async () => {
    const [primeira, segunda] = await disputa(true, "2026-04-29")

    expect(primeira.status).toBe("fulfilled")
    expect(segunda.status).toBe("rejected")
    expect((segunda as PromiseRejectedResult).reason).toBeInstanceOf(ConflitoDeUso)
    expect((await usosDaSala(db, 2, "2026-04-29", "2026-04-29")).filter((u) => u.faixaHorarioId === 1)).toEqual([
      expect.objectContaining({ tipo: "uso_fixo" }),
    ])
  })

  it("sem a trava, as duas gravam o mesmo uso: é o problema que a trava resolve", async () => {
    // Limpa o uso fixo do teste anterior, para a sala começar livre.
    await comAutor(db, 1, (tx) => tx.delete(usoFixo).where(sql`${usoFixo.salaId} = 2`))

    const [primeira, segunda] = await disputa(false, "2026-05-06")

    expect(primeira.status).toBe("fulfilled")
    expect(segunda.status).toBe("fulfilled")
    const tipos = (await usosDaSala(db, 2, "2026-05-06", "2026-05-06"))
      .filter((u) => u.faixaHorarioId === 1)
      .map((u) => u.tipo)
    expect(tipos.sort()).toEqual(["reserva", "uso_fixo"])
  })

  it("dois administradores que desativam um ao outro ao mesmo tempo: só um consegue", async () => {
    // Papel com permissão de alterar a Administração, dado ao usuário 1 e a um segundo usuário.
    const segundo = await comAutor(db, 1, async (tx) => {
      const { rows } = await tx.execute<{ id: number }>(
        sql`insert into papel (nome) values ('Administrador') returning id`,
      )
      await tx.execute(sql`insert into permissao (papel_id, area, nivel) values (${rows[0].id}, 'administracao', 'consultar_e_alterar')`)
      await tx.execute(sql`insert into usuario_papel (usuario_id, papel_id) values (1, ${rows[0].id})`)
      return rows[0].id
    })
    const ana = await incluirUsuario(db, 1, {
      nome: "Ana Souza",
      login: "ana.souza",
      email: "ana.souza@ifal.edu.br",
      senha: "senha-da-ana",
      papelIds: [segundo],
    })

    const resultados = await Promise.allSettled([desativarUsuario(db, 1, ana.id), desativarUsuario(db, ana.id, 1)])

    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    const recusada = resultados.find((r) => r.status === "rejected") as PromiseRejectedResult
    expect(recusada.reason).toBeInstanceOf(UsuarioRecusado)
    const { rows } = await db.pool.query<{ ativos: number }>(
      "select count(*)::int as ativos from usuario where id in (1, $1) and ativo",
      [ana.id],
    )
    expect(rows[0].ativos).toBe(1)
  })

  it("o cliente lê date como texto, timestamptz como Date, e usa o fuso do campus", async () => {
    const [linha] = await db.select({ inicio: semestre.inicio, criadoEm: semestre.criadoEm }).from(semestre).limit(1)
    expect(linha.inicio).toBe("2026-02-09")
    expect(linha.criadoEm).toBeInstanceOf(Date)

    const { rows } = await db.pool.query<{ fuso: string }>("select current_setting('TimeZone') as fuso")
    expect(rows[0].fuso).toBe("America/Maceio")
  })

  it("banco() usa o DATABASE_URL e devolve sempre o mesmo pool", async () => {
    const anterior = process.env.DATABASE_URL
    process.env.DATABASE_URL = urlDoBanco(NOME_TEMPORARIO)
    try {
      const primeiro = banco()
      expect(banco()).toBe(primeiro)
      const { rows } = await primeiro.pool.query<{ banco: string }>("select current_database() as banco")
      expect(rows[0].banco).toBe(NOME_TEMPORARIO)
      await primeiro.pool.end()
    } finally {
      process.env.DATABASE_URL = anterior
      delete (globalThis as { __alocaBanco?: unknown }).__alocaBanco
    }
  })
})
