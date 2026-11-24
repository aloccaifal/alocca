import type { Metadata } from "next"
import { SemPermissao } from "@aloca/services"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { BookingsTabs } from "@/components/bookings/bookings-tabs"
import { filtrosDasExcecoes } from "@/components/bookings/exceptions-filters"
import { ExceptionsPanel } from "@/components/bookings/exceptions-panel"
import { explicacoesSalas } from "@/components/calendar/calendar-data"
import { InfoNote } from "@/components/shared/info-note"
import {
  alterarMotivoDaEventualidadeAction,
  desfazerEventualidadeAction,
  previaDoDesfazerAction,
  registrarEventualidadeAction,
  salasLivresAction,
} from "@/lib/agenda/actions"
import { lerExcecoes } from "@/lib/agenda/excecoes"
import { hoje } from "@/lib/server/hoje"
import { paraResultado } from "@/lib/server/resultado"
import { lerTurmasDoSemestre } from "@/lib/turmas/dados"

export const metadata: Metadata = {
  title: "Exceções por data",
}

type Busca = Record<string, string | string[] | undefined>

const acoes = {
  registrar: registrarEventualidadeAction,
  previaDoDesfazer: previaDoDesfazerAction,
  desfazer: desfazerEventualidadeAction,
  salasLivres: salasLivresAction,
  alterarMotivo: alterarMotivoDaEventualidadeAction,
}

export default function ExceptionsPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-col">
        <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
          Exceções por data
          <InfoNote assunto="eventualidade" texto={explicacoesSalas.eventualidade} />
        </h1>
        <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
          Liberam salas numa data: turma fora (visita técnica) ou aula que não vai ocorrer.
        </p>
      </div>
      <BookingsTabs atual="/salas/reservas/excecoes" />

      {/* O banco e o searchParams só chegam na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando as exceções…</p>}>
        <Excecoes searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

/** As turmas só entram na nova exceção para quem consulta turmas; sem isso, a lista continua. */
async function lerTurmasParaExcecao() {
  try {
    return (await lerTurmasDoSemestre()).map((t) => ({ id: t.id, nome: t.nome }))
  } catch (erro) {
    if (erro instanceof SemPermissao) return []
    throw erro
  }
}

async function Excecoes({ searchParams }: { searchParams: Promise<Busca> }) {
  const filtros = filtrosDasExcecoes(await searchParams)
  let dados: Awaited<ReturnType<typeof lerExcecoes>> | null = null
  let turmas: { id: number; nome: string }[] = []
  let erro: string | undefined
  try {
    ;[dados, turmas] = await Promise.all([lerExcecoes(filtros), lerTurmasParaExcecao()])
  } catch (falha) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(falha)
    erro = paraResultado(falha).motivo
  }
  return <ExceptionsPanel filtros={filtros} dados={dados} erro={erro} turmas={turmas} hoje={hoje()} acoes={acoes} />
}
