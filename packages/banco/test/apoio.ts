import { fileURLToPath } from "node:url"

import { PGlite } from "@electric-sql/pglite"
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist"
import { drizzle } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"

import { relacoes } from "../src/relacoes"

const pastaMigracoes = fileURLToPath(new URL("../drizzle", import.meta.url))

/**
 * Banco de teste: um PostgreSQL 18 embutido (PGlite), em memória, com as
 * migrações reais aplicadas. Cada chamada cria um banco novo.
 */
export async function bancoDeTeste() {
  const cliente = new PGlite({ extensions: { btree_gist } })
  // No Drizzle 1.0, o schema não vai mais no drizzle(): as consultas relacionais
  // usam `relations`. O Better Auth recebe o schema pelo próprio adaptador.
  const db = drizzle({ client: cliente, relations: relacoes })
  await migrate(db, { migrationsFolder: pastaMigracoes })
  return { cliente, db }
}
