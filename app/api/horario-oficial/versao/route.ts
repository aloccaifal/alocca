import { banco } from "@aloca/banco"
import { lerHorarioOficial, listarVersoesDoHorario, registrarImportacaoOficial } from "@aloca/banco/horario"
import { NextResponse } from "next/server"

import { SEMESTRE_DE_TRABALHO } from "@/components/semesters/semester-data"
import { payloadDaImportacao } from "@/lib/horario-oficial/payload"
import { usuarioAtual } from "@/lib/sessao"

/**
 * O horário oficial no banco. `POST` grava uma importação como versão nova; `GET` devolve a versão
 * mais recente para a aplicação hidratar ao abrir. Sem o `GET`, o que foi gravado não aparece em
 * lugar nenhum depois de recarregar a página.
 */
export async function POST(requisicao: Request) {
  const usuario = await usuarioAtual()
  let corpo: unknown
  try {
    corpo = await requisicao.json()
  } catch {
    return NextResponse.json({ ok: false, motivo: "Corpo da requisição não é JSON." }, { status: 400 })
  }
  const payload = payloadDaImportacao.safeParse(corpo)
  if (!payload.success) {
    return NextResponse.json(
      { ok: false, motivo: payload.error.issues[0]?.message ?? "Payload inválido." },
      { status: 400 },
    )
  }
  try {
    const resultado = await registrarImportacaoOficial(banco(), usuario.id, payload.data)
    return NextResponse.json({ ok: true, ...resultado })
  } catch (e) {
    return NextResponse.json(
      { ok: false, motivo: e instanceof Error ? e.message : "Falha ao gravar no banco." },
      { status: 500 },
    )
  }
}

export async function GET() {
  const usuario = await usuarioAtual()
  const [horario, versoes] = await Promise.all([
    lerHorarioOficial(banco(), SEMESTRE_DE_TRABALHO),
    listarVersoesDoHorario(banco(), SEMESTRE_DE_TRABALHO),
  ])
  return NextResponse.json({ ok: true, importadaPor: usuario.nome, versoes, ...horario })
}
