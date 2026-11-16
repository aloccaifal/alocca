import type { Metadata } from "next"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { FreeRoomsPanel } from "@/components/free-rooms/free-rooms-panel"
import { explicacoesSalas } from "@/components/calendar/calendar-data"
import { turnos, type Turno } from "@/components/classes/classes-data"

export const metadata: Metadata = {
  title: "Salas livres",
}

export default function FreeRoomsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Salas livres
            <InfoNote assunto="sala livre" texto={explicacoesSalas.salaLivre} />
          </h1>
          <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
            Encontre uma sala para uma data e faixas de horário. Considera aulas, usos
            fixos, reservas, exceções e dias sem aula.
          </p>
        </div>
      </div>

      {/*
       * O searchParams só chega na requisição. Até lá, a busca no dia e turno
       * padrão segura o lugar, igual à tela aberta sem filtro, para não piscar.
       */}
      <Suspense fallback={<FreeRoomsPanel />}>
        {searchParams.then(({ data, turno }) => {
          const turnoValido = turnos.find((t) => t === turno) as Turno | undefined

          return (
            <FreeRoomsPanel
              dataInicial={typeof data === "string" ? data : undefined}
              turnoInicial={turnoValido}
            />
          )
        })}
      </Suspense>
    </div>
  )
}
