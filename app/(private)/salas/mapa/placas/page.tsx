import type { Metadata } from "next"
import { Suspense } from "react"

import { PlacasRota } from "@/components/room-map/signs-route"

export const metadata: Metadata = {
  title: "Placas das salas",
}

export default function PlacasPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      {/* As placas datam o dia de hoje: a data é da visita, não do build (Cache Components). */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando as placas…</p>}>
        <PlacasRota />
      </Suspense>
    </div>
  )
}
