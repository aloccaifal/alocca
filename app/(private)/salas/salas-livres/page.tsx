import type { Metadata } from "next"

import { InfoNote } from "@/components/salas/info-note"
import { FreeRoomsPanel } from "@/components/salas/free-rooms/free-rooms-panel"
import { explicacoesSalas } from "@/components/salas/calendar/calendar-data"
import { turnos, type Turno } from "@/components/salas/classes/classes-data"

export const metadata: Metadata = {
  title: "Salas livres",
}

/**
 * Tela Salas livres (protótipo `TELAS.busca`): a sala para uma data e faixas.
 * `?data=` e `?turno=` chegam de outra tela — a Agenda manda para cá quem quer
 * ver o que está livre naquele dia.
 */
export default async function FreeRoomsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { data, turno } = await searchParams
  const turnoValido = turnos.find((t) => t === turno) as Turno | undefined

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

      <FreeRoomsPanel
        dataInicial={typeof data === "string" ? data : undefined}
        turnoInicial={turnoValido}
      />
    </div>
  )
}
