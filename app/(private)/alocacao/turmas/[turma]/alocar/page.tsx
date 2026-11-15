import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { AllocationPanel } from "@/components/salas/allocation/panel"
import { turmas } from "@/components/salas/classes/classes-data"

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
  const turma = turmas.find((t) => t.id === slug)

  if (!turma) notFound()

  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      <AllocationPanel turma={turma} />
    </div>
  )
}
