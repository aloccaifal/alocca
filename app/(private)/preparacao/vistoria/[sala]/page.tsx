import type { Metadata } from "next"

import { RoomInspection } from "@/components/salas/inspection/inspection-form"

export const metadata: Metadata = {
  title: "Vistoria da sala",
}

/**
 * Uma sala por vez (protótipo `TELAS.vistoriar`). A sala é resolvida na loja do
 * cadastro, então sala cadastrada nesta sessão tem a mesma tela que sala do fixture.
 */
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
