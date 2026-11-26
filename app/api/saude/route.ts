import { connection } from "next/server"

import { bancoResponde } from "@/lib/server/saude"

/**
 * A conferência de saúde da implantação: 200 com o banco no ar, 503 sem ele. Aberta, sem sessão,
 * e sem dado nenhum além do "ok". O Docker e o proxy chamam a cada poucos segundos.
 */
export async function GET() {
  // Lida a cada chamada: nunca do cache do build.
  await connection()
  const ok = await bancoResponde()
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } })
}
