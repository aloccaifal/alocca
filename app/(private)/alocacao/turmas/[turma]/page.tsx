import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { ClassDetail } from "@/components/salas/classes/class-detail"
import { turmas } from "@/components/salas/classes/classes-data"

/**
 * Uma rota por turma (Figma 111:2). O fixture é estático, então cada turma já
 * existe como página prerenderada — nada de buscar no request: /alocacao/turmas
 * e este detalhe são a mesma natureza de tela.
 */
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

  // /alocacao/turmas/qualquer-coisa: não existe, não é tela vazia.
  if (!turma) notFound()

  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      <ClassDetail turma={turma} />
    </div>
  )
}
