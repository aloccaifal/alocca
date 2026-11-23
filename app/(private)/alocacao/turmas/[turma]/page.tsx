import type { alocacao, cadastros } from "@aloca/contracts"
import type { Metadata } from "next"
import { notFound, redirect, unstable_rethrow } from "next/navigation"

import { ClassDetail } from "@/components/classes/class-detail"
import { codigoDaTurma } from "@/components/classes/logic"
import { Notice } from "@/components/shared/notice"
import { lerFaixasDoTurno, lerTurmaDetalhada } from "@/lib/turmas/dados"
import { idDaRota, resolverRota } from "@/lib/turmas/url"
import { paraResultado } from "@/lib/server/resultado"

type Props = { params: Promise<{ turma: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { turma: param } = await params
  const id = idDaRota(param)
  try {
    const turma = id === null ? null : await lerTurmaDetalhada(id)
    return { title: turma ? `${codigoDaTurma(turma.nome)} · Turmas` : "Turma" }
  } catch (erro) {
    unstable_rethrow(erro)
    // A página mostra o motivo; o título não tem o que inventar.
    return { title: "Turma" }
  }
}

/*
  O id da URL e o banco só chegam na requisição: o loading.tsx do segmento é a fronteira
  de Suspense. O id decide a turma; o slug só se corrige.
*/
export default async function DetalheTurmaPage({ params }: Props) {
  const { turma: param } = await params
  const id = idDaRota(param)
  if (id === null) notFound()

  let turma: alocacao.TurmaDetalhada | null
  let faixas: cadastros.FaixaDoTurno[] = []
  try {
    turma = await lerTurmaDetalhada(id)
    if (turma) faixas = await lerFaixasDoTurno(turma.turno.id)
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    return (
      <div className="flex flex-1 flex-col px-7 py-6">
        <Notice tom="critico" titulo="Não deu para ler a turma.">
          {paraResultado(erro).motivo}
        </Notice>
      </div>
    )
  }

  // Fora do try: notFound e redirect lançam, e o Next precisa recebê-los.
  const rota = resolverRota(param, turma)
  if (!turma || rota.tipo === "404") notFound()
  if (rota.tipo === "redirect") redirect(rota.para)

  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      <ClassDetail turma={turma} faixas={faixas} />
    </div>
  )
}
