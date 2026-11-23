import type { Metadata } from "next"
import { Suspense } from "react"

import { PlacasRota } from "@/components/room-map/signs-route"
import { lerResumoDoMapa } from "@/lib/mapa/dados"

export const metadata: Metadata = {
  title: "Placas das salas",
}

export default function PlacasPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      {/* As placas datam o dia de hoje e levam a versão do mapa: ambos são da visita, não do build. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando as placas…</p>}>
        <Placas />
      </Suspense>
    </div>
  )
}

async function Placas() {
  const resumo = await lerResumoDoMapa()
  return <PlacasRota versao={resumo?.versaoAtual ?? null} />
}
