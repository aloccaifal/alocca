import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { ClassDetail } from "@/components/salas/classes/class-detail"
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
  return { title: turma ? `${turma.codigo} · Turmas` : "Turma" }
}

export default async function DetalheTurmaPage({
  params,
}: {
  params: Promise<{ turma: string }>
}) {
  const { turma: slug } = await params
  const turma = turmas.find((t) => t.id === slug)

  if (!turma) notFound()

  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      <ClassDetail turma={turma} />
    </div>
  )
}
