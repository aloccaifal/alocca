/**
 * Apoio de testes no PostgreSQL 18 do Docker para os outros pacotes
 * (`@aloca/database/testing/postgres`): um banco temporário com as migrações
 * reais e a semente de demonstração, para as disputas entre duas gravações que
 * o PGlite, de conexão única, não mostra.
 *
 * Só para testes. Precisa do banco de pé (`pnpm db:subir`); o banco `aloca`
 * não é tocado.
 */
import { fileURLToPath } from "node:url"

import { config } from "dotenv"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { Client } from "pg"

import { type BancoDoApp, criarBanco } from "../src/client"
import { semearDemonstracao } from "../src/seeds/demo"
import { incluirPrimeiroAdministrador } from "../src/users"

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true })
const URL_DO_APP = new URL(process.env.DATABASE_URL ?? "postgres://aloca:aloca@localhost:5432/aloca")
const urlDoBanco = (nome: string) => Object.assign(new URL(URL_DO_APP), { pathname: `/${nome}` }).toString()

/** Senha dos usuários de exemplo no banco temporário. */
const SENHA = "senha-de-teste"

/** O PostgreSQL do Docker está de pé? */
export async function postgresDisponivel() {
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

async function noServidor(comando: string) {
  const cliente = new Client({ connectionString: urlDoBanco("postgres") })
  await cliente.connect()
  try {
    await cliente.query(comando)
  } finally {
    await cliente.end()
  }
}

export interface BancoPostgresDeTeste {
  db: BancoDoApp
  /** O nome do banco temporário, para olhar as travas em `pg_stat_activity`. */
  nome: string
  administradorId: number
  /** Fecha o pool e apaga o banco temporário. */
  apagar: () => Promise<void>
}

/**
 * Um banco temporário com as migrações e os dados do protótipo: o
 * administrador inicial (Paulo) e os usuários de exemplo, como em
 * `bancoDeDemonstracao`. As gravações ficam no banco até `apagar`.
 */
export async function bancoPostgresDeDemonstracao(opcoes: { conexoes?: number } = {}): Promise<BancoPostgresDeTeste> {
  const nome = `aloca_teste_${process.pid}_${Date.now()}`
  await noServidor(`create database ${nome}`)
  const db = criarBanco(urlDoBanco(nome), { conexoes: opcoes.conexoes ?? 6 })
  const apagar = async () => {
    await db.pool.end()
    await noServidor(`drop database if exists ${nome} with (force)`)
  }
  try {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) })
    const { usuario } = await incluirPrimeiroAdministrador(db, {
      nome: "Paulo Henrique Lima",
      login: "paulo.lima",
      email: "paulo.lima@ifal.edu.br",
      senha: SENHA,
    })
    await semearDemonstracao(db, usuario.id, { senhaDosUsuarios: SENHA })
    return { db, nome, administradorId: usuario.id, apagar }
  } catch (erro) {
    await apagar()
    throw erro
  }
}
