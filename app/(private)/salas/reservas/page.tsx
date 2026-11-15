import type { Metadata } from "next"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import {
  BookingsPanel,
  type NovoPrefill,
} from "@/components/bookings/bookings-panel"
import { explicacoesSalas } from "@/components/calendar/calendar-data"
import { turnos, type Turno } from "@/components/classes/classes-data"

export const metadata: Metadata = {
  title: "Reservas",
}

export default function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Reservas
            <InfoNote assunto="reserva" texto={explicacoesSalas.reserva} />
          </h1>
          <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
            Usos pontuais de salas em datas do semestre: eventos, reposições e
            atividades.
          </p>
        </div>
      </div>

      {/*
       * O searchParams só chega na requisição. Até lá, a lista sem formulário
       * aberto segura o lugar, igual à tela aberta sem ?nova nem ?reserva, para
       * não piscar.
       */}
      <Suspense fallback={<BookingsPanel />}>
        {searchParams.then(({ nova, sala, data, turno, faixas, reserva }) => {
          const prefill: NovoPrefill | undefined =
            nova === "1"
              ? {
                  sala: typeof sala === "string" ? sala : undefined,
                  data: typeof data === "string" ? data : undefined,
                  turno:
                    (turnos.find((t) => t === turno) as Turno | undefined) ??
                    undefined,
                  faixas:
                    typeof faixas === "string"
                      ? faixas
                          .split(",")
                          .map((f) => Number(f))
                          .filter((f) => !Number.isNaN(f))
                      : undefined,
                }
              : undefined

          return (
            <BookingsPanel
              nova={prefill}
              editarId={typeof reserva === "string" ? reserva : undefined}
            />
          )
        })}
      </Suspense>
    </div>
  )
}
