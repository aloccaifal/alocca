import "server-only"

import { banco } from "@aloca/database"
import { sql } from "drizzle-orm"

/** O banco responde? Para a conferência de saúde da implantação (Docker, proxy). */
export async function bancoResponde(): Promise<boolean> {
  try {
    await banco().execute(sql`select 1`)
    return true
  } catch {
    return false
  }
}
