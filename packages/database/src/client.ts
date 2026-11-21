/**
 * O banco do app: um pool de conexões do node-postgres com o Drizzle.
 *
 * Só roda no servidor. O `server-only` faz o Next.js recusar o build se um
 * componente de cliente importar este módulo.
 */
import "server-only"

import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import { relacoes } from "./relations"

/** Fuso do campus. Datas e horas do banco são lidas e gravadas nele (arquitetura, A11). */
export const FUSO = "America/Maceio"

/** Cria um banco com um pool próprio. Fora dos testes, use `banco()`. */
export function criarBanco(url: string, opcoes: { conexoes?: number } = {}) {
  const pool = new Pool({
    connectionString: url,
    max: opcoes.conexoes ?? 10,
    // O contêiner do Docker já usa esse fuso; aqui fica explícito para qualquer servidor.
    options: `-c TimeZone=${FUSO}`,
  })
  return Object.assign(drizzle({ client: pool, relations: relacoes }), { pool })
}

export type BancoDoApp = ReturnType<typeof criarBanco>

// Uma instância só por processo. Em desenvolvimento, o Next recarrega os módulos
// a cada mudança; guardar no globalThis evita abrir um pool novo em cada recarga.
const global = globalThis as typeof globalThis & { __alocaBanco?: BancoDoApp }

/**
 * O banco do app, pelo `DATABASE_URL`. O pool é criado na primeira chamada, e
 * a primeira conexão só abre na primeira consulta.
 */
export function banco(): BancoDoApp {
  if (!global.__alocaBanco) {
    const url = process.env.DATABASE_URL
    if (!url) {
      throw new Error("DATABASE_URL não está definida. Copie o .env.example para .env (README, seção Banco de dados).")
    }
    global.__alocaBanco = criarBanco(url)
  }
  return global.__alocaBanco
}
