import type { Metadata } from "next"

import { VersoesTela } from "@/components/room-map/versions-screen"

export const metadata: Metadata = {
  title: "Versões",
}

export default function VersoesMapaPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-col">
        <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
          Versões do mapa de salas
        </h1>
        <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
          Cada divulgação fica registrada com o que mudou em relação à anterior.
        </p>
      </div>

      <VersoesTela />
    </div>
  )
}
