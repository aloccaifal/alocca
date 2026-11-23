import type { Metadata } from "next"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { RoomMapPanel } from "@/components/room-map/room-map-panel"
import { explicacoesSalas } from "@/components/calendar/calendar-data"
import { MarcarVersaoButton } from "@/components/allocation/mark-version-button"
import { lerTotalDePendencias } from "@/lib/pendencias/dados"

export const metadata: Metadata = {
  title: "Mapa de salas",
}

export default function RoomMapPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Mapa de salas
            <InfoNote assunto="mapa" texto={explicacoesSalas.mapa} />
          </h1>
          <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
            Sala de referência de cada turma, por bloco e turno. É o documento que o
            campus consulta.
          </p>
        </div>
      </div>

      <RoomMapPanel
        marcarVersao={
          // A contagem das pendências vem do banco, por requisição: o botão chega antes dela.
          <Suspense fallback={<MarcarVersaoButton />}>
            <MarcarVersao />
          </Suspense>
        }
      />
    </div>
  )
}

async function MarcarVersao() {
  return <MarcarVersaoButton totalDePendencias={await lerTotalDePendencias()} />
}
