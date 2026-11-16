import type { Metadata } from "next"

import { salas } from "@/components/allocation/rooms-data"
import { RoomInspection } from "@/components/inspection/inspection-form"

export const metadata: Metadata = {
  title: "Vistoria da sala",
}

/*
 * Como em /alocacao/turmas/[turma]: prerenderiza uma página por sala do
 * cadastro, com o caminho conhecido no build. Sala que entrar depois ainda abre,
 * renderizada na requisição.
 */
export function generateStaticParams() {
  return salas.map((s) => ({ sala: s.codigo }))
}

export default async function RoomInspectionPage({
  params,
}: {
  params: Promise<{ sala: string }>
}) {
  const { sala } = await params

  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      <RoomInspection slug={sala} />
    </div>
  )
}
