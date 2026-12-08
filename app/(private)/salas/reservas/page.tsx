import type { disponibilidade } from "@aloca/contracts"
import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { filtrosDaUrl, pedidoDaLista, prefillDaUrl } from "@/components/bookings/booking-filters"
import { BookingsPanel } from "@/components/bookings/bookings-panel"
import { BookingsTabs } from "@/components/bookings/bookings-tabs"
import { explicacoesSalas } from "@/components/calendar/calendar-data"
import type { AcoesDaImportacao } from "@/components/import/service-import-dialog"
import { InfoNote } from "@/components/shared/info-note"
import { Notice } from "@/components/shared/notice"
import { importarAction, previaDaImportacaoAction } from "@/lib/cadastros/actions"
import {
  alterarReservaAction,
  cancelarReservaAction,
  cancelarSerieAction,
  previaDaAlteracaoAction,
  previaDaReservaAction,
  registrarReservaAction,
} from "@/lib/reservas/actions"
import { lerImportacaoDeReservas, lerReserva, lerReservas, lerSalasParaReservar, lerTurnosParaReservar } from "@/lib/reservas/dados"
import { hoje } from "@/lib/server/hoje"
import { paraResultado } from "@/lib/server/resultado"

export const metadata: Metadata = {
  title: "Reservas",
}

type Busca = Record<string, string | string[] | undefined>

const acoes = {
  previa: previaDaReservaAction,
  previaDaAlteracao: previaDaAlteracaoAction,
  registrar: registrarReservaAction,
  alterar: alterarReservaAction,
  cancelar: cancelarReservaAction,
  cancelarSerie: cancelarSerieAction,
}

/** A importação das reservas recorrentes, pela importação por planilha das outras telas (RF095). */
const importacao: AcoesDaImportacao = { previa: previaDaImportacaoAction, importar: importarAction }

export default function BookingsPage({ searchParams }: { searchParams: Promise<Busca> }) {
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

      <BookingsTabs atual="/salas/reservas" />

      {/* O banco e o searchParams só chegam na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando as reservas…</p>}>
        <Reservas searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Reservas({ searchParams }: { searchParams: Promise<Busca> }) {
  const busca = await searchParams
  const filtros = filtrosDaUrl(busca)
  const prefill = prefillDaUrl(busca)
  const reservaPedida = typeof busca.reserva === "string" && /^\d+$/.test(busca.reserva) ? Number(busca.reserva) : null

  let lista: disponibilidade.ListaDeReservas | null = null
  let erro: string | undefined
  let editar: disponibilidade.ReservaDaLista | null = null
  let paraImportar: { semestreId: number } | null = null
  let turnos: Awaited<ReturnType<typeof lerTurnosParaReservar>>
  let salas: Awaited<ReturnType<typeof lerSalasParaReservar>>
  try {
    ;[turnos, salas] = await Promise.all([lerTurnosParaReservar(), lerSalasParaReservar()])
  } catch (falha) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(falha)
    return (
      <Notice tom="critico" titulo="Não deu para abrir as reservas.">
        {paraResultado(falha).motivo}
      </Notice>
    )
  }
  try {
    ;[lista, editar, paraImportar] = await Promise.all([
      lerReservas(pedidoDaLista(filtros)),
      reservaPedida === null ? null : lerReserva(reservaPedida),
      lerImportacaoDeReservas(),
    ])
  } catch (falha) {
    unstable_rethrow(falha)
    erro = paraResultado(falha).motivo
  }

  return (
    <BookingsPanel
      lista={lista}
      erro={erro}
      filtros={filtros}
      turnos={turnos}
      salas={salas}
      hoje={hoje()}
      acoes={acoes}
      prefill={prefill}
      editar={editar}
      importacao={paraImportar ? { semestreId: paraImportar.semestreId, acoes: importacao } : null}
    />
  )
}
