import type { Metadata } from "next"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { SchedulePanel } from "@/components/agenda/agenda-panel"
import { descricaoAgenda } from "@/components/agenda/agenda-data"
import { explicacoesSalas } from "@/components/calendar/calendar-data"
import { isDataIso } from "@/components/calendar/calendar-logic"
import { turnos, type Turno } from "@/components/classes/classes-data"

export const metadata: Metadata = {
  title: "Agenda acadêmica",
}

export default function AcademicCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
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

      {/*
       * O searchParams só chega na requisição. Até lá, a agenda no dia e turno
       * padrão segura o lugar, igual à tela aberta sem filtro, para não piscar.
       */}
      <Suspense fallback={<SchedulePanel />}>
        {searchParams.then(({ data, turno }) => {
          const turnoValido = turnos.find((t) => t === turno) as Turno | undefined

          const dataValida =
            typeof data === "string" && isDataIso(data) ? data : undefined

          return (
            <SchedulePanel
              dataInicial={dataValida}
              turnoInicial={turnoValido}
            />
          )
        })}
      </Suspense>
    </div>
  )
}
