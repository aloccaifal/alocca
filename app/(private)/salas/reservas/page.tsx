import type { Metadata } from "next"

import { InfoNote } from "@/components/salas/info-note"
import {
  BookingsPanel,
  type NovoPrefill,
} from "@/components/salas/bookings/bookings-panel"
import { explicacoesSalas } from "@/components/salas/calendar/calendar-data"
import { turnos, type Turno } from "@/components/salas/classes/classes-data"

export const metadata: Metadata = {
  title: "Reservas",
}

/**
 * Tela Reservas (protótipo `TELAS.reservas`). Os parâmetros vêm de outras telas:
 * `?nova=1&sala=&data=&turno=&faixas=` abre o formulário com a faixa que a
 * pessoa acabou de ver livre; `?reserva=` abre uma reserva para alterar.
 */
export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { nova, sala, data, turno, faixas, reserva } = await searchParams

  const prefill: NovoPrefill | undefined =
    nova === "1"
      ? {
          sala: typeof sala === "string" ? sala : undefined,
          data: typeof data === "string" ? data : undefined,
          turno: (turnos.find((t) => t === turno) as Turno | undefined) ?? undefined,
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

      <BookingsPanel
        nova={prefill}
        editarId={typeof reserva === "string" ? reserva : undefined}
      />
    </div>
  )
}
