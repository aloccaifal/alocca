import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { salas } from "@/components/allocation/rooms-data"
import { RoomInspection } from "@/components/inspection/inspection-form"
import { lerSemestreDeTrabalho } from "@/lib/server/contexto"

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
      {/* O semestre de trabalho vem do banco, na requisição. */}
      <Suspense fallback={<RoomInspection slug={sala} />}>
        <ComSemestre slug={sala} />
      </Suspense>
    </div>
  )
}

async function ComSemestre({ slug }: { slug: string }) {
  let semestre: string | null = null
  try {
    semestre = (await lerSemestreDeTrabalho()).codigo
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando. Sem semestre, o título só não diz qual.
    unstable_rethrow(erro)
  }
  return <RoomInspection slug={slug} semestre={semestre} />
}
