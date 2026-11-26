import "server-only"

import { banco } from "@aloca/database"
import { sql } from "drizzle-orm"

/** Quanto a conferência espera o banco, contando a espera por uma conexão do pool. */
const LIMITE_MS = 3000

/**
 * O banco responde a tempo? Para a conferência de saúde da implantação (Docker, proxy).
 * O limite é só daqui: o pool do app não ganha tempo máximo de consulta.
 */
export async function bancoResponde(limiteMs = LIMITE_MS): Promise<boolean> {
  let relogio: ReturnType<typeof setTimeout> | undefined
  const esgotou = new Promise<false>((resolve) => {
    relogio = setTimeout(() => resolve(false), limiteMs)
  })
  const consulta = banco()
    .execute(sql`select 1`)
    .then(() => true as const)
    // Falhou, ou falhou depois de esgotado o tempo: nunca vira rejeição sem tratamento.
    .catch(() => false as const)
  try {
    return await Promise.race([consulta, esgotou])
  } finally {
    clearTimeout(relogio)
  }
}
