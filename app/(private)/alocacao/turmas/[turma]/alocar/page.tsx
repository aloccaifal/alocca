import type { Metadata } from "next"

import { AlocacaoTurmaRota } from "@/components/classes/class-routes"
import { turmas } from "@/components/classes/classes-data"

export function generateStaticParams() {
  return turmas.map((t) => ({ turma: t.id }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ turma: string }>
}): Promise<Metadata> {
  const { turma: slug } = await params
  const turma = turmas.find((t) => t.id === slug)
  return {
    title: turma
      ? `${turma.sala ? "Troca de sala" : "Alocação"} da ${turma.codigo}`
      : "Alocação",
  }
}

export default async function AlocacaoTurmaPage({
  params,
}: {
  params: Promise<{ turma: string }>
}) {
  const { turma: slug } = await params

  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      <AlocacaoTurmaRota slug={slug} />
    </div>
  )
}
