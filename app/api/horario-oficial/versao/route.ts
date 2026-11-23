import { NextResponse } from "next/server"

import { SEMESTRE_DE_TRABALHO } from "@/components/semesters/semester-data"
import { latestSchedule, saveImport } from "@/lib/official-schedule/database"
import { statusDoErro } from "@/lib/official-schedule/http-status"
import { usuarioAtual } from "@/lib/session"

/**
 * O horário oficial no banco. `POST` grava uma importação como versão nova (o serviço valida a
 * entrada e as regras); `GET` devolve o horário que vale hoje para a aplicação hidratar ao abrir.
 */
function falha(e: unknown) {
  const status = statusDoErro(e)
  const reason = status === 500 ? "Falha ao gravar no banco." : e instanceof Error ? e.message : String(e)
  if (status === 500) console.error(e)
  return NextResponse.json({ ok: false, reason }, { status })
}

export async function POST(request: Request) {
  const user = await usuarioAtual()
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, reason: "Corpo da requisição não é JSON." }, { status: 400 })
  }
  try {
    const result = await saveImport(user.id, body as Parameters<typeof saveImport>[1])
    return NextResponse.json({ ok: true, ...result })
  } catch (e) {
    return falha(e)
  }
}

export async function GET() {
  const user = await usuarioAtual()
  try {
    const { schedule, versions } = await latestSchedule(SEMESTRE_DE_TRABALHO, user.id)
    return NextResponse.json({ ok: true, importadaPor: user.nome, versions, ...schedule })
  } catch (e) {
    return falha(e)
  }
}
