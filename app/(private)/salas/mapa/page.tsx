import type { Metadata } from "next"

import { InfoNote } from "@/components/salas/info-note"
import { RoomMapPanel } from "@/components/salas/room-map/room-map-panel"
import { explicacoesSalas } from "@/components/salas/calendar/calendar-data"

export const metadata: Metadata = {
  title: "Mapa de salas",
}

/**
 * Tela Mapa de salas (protótipo `TELAS.mapa`): a alocação do semestre por sala e
 * turno. Exportar, placas e versões ficam desativados — são serviços que ainda
 * não existem neste sistema.
 */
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

      <RoomMapPanel />
    </div>
  )
}
