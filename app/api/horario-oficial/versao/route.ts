import { NextResponse } from "next/server"

import { SEMESTRE_DE_TRABALHO } from "@/components/semesters/semester-data"
import { saveImport, latestSchedule } from "@/lib/official-schedule/database"
import { importPayload } from "@/lib/official-schedule/payload"
import { usuarioAtual } from "@/lib/session"

/**
 * O horário oficial no banco. `POST` grava uma importação como versão nova; `GET` devolve a versão
 * mais recente para a aplicação hidratar ao abrir. Sem o `GET`, o que foi gravado não aparece em
 * lugar nenhum depois de recarregar a página.
 */
export async function POST(request: Request) {
  const user = await usuarioAtual()
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, reason: "Corpo da requisição não é JSON." }, { status: 400 })
  }
  const payload = importPayload.safeParse(body)
  if (!payload.success) {
    return NextResponse.json(
      { ok: false, reason: payload.error.issues[0]?.message ?? "Payload inválido." },
      { status: 400 },
    )
  }
  try {
    const result = await saveImport(user.id, payload.data)
    return NextResponse.json({ ok: true, ...result })
  } catch (e) {
    return NextResponse.json(
      { ok: false, reason: e instanceof Error ? e.message : "Falha ao gravar no banco." },
      { status: 500 },
    )
  }
}

export async function GET() {
  const user = await usuarioAtual()
  const { schedule, versions } = await latestSchedule(SEMESTRE_DE_TRABALHO)
  return NextResponse.json({ ok: true, importadaPor: user.nome, versions, ...schedule })
}
