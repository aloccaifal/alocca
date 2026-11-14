import type { Metadata } from "next"

import { InfoNote } from "@/components/salas/info-note"
import { SchedulePanel } from "@/components/salas/agenda/agenda-panel"
import { descricaoAgenda } from "@/components/salas/agenda/agenda-data"
import { explicacoesSalas } from "@/components/salas/calendar/calendar-data"
import { isDataIso } from "@/components/salas/calendar/calendar-logic"
import { turnos, type Turno } from "@/components/salas/classes/classes-data"

export const metadata: Metadata = {
  title: "Agenda acadêmica",
}

/**
 * Tela Agenda acadêmica (protótipo `TELAS.agenda`): o dia real de cada sala.
 * `?data=` chega de outra tela — é assim que se abre um dia específico.
 */
export default async function AcademicCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { data, turno } = await searchParams
  const turnoValido = turnos.find((t) => t === turno) as Turno | undefined
  /* `?data=` chega de fora: só entra data que existe no calendário. */
  const dataValida = typeof data === "string" && isDataIso(data) ? data : undefined

  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Agenda acadêmica
            <InfoNote assunto="agenda" texto={explicacoesSalas.agenda} />
          </h1>
          <p className="max-w-[680px] pt-1 text-sm text-muted-foreground">
            {descricaoAgenda}
          </p>
        </div>
      </div>

      <SchedulePanel
        dataInicial={dataValida}
        turnoInicial={turnoValido}
      />
    </div>
  )
}
