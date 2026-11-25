import type { cadastros, disponibilidade } from "@aloca/contracts"
import { SemPermissao } from "@aloca/services"
import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { descricaoAgenda } from "@/components/agenda/agenda-data"
import { diasDaSemana, filtrosDaUrl, segundaDaSemana } from "@/components/agenda/agenda-filters"
import { dataDeAbertura } from "@/components/calendar/calendar-logic"
import { SchedulePanel } from "@/components/agenda/agenda-panel"
import { explicacoesSalas } from "@/components/calendar/calendar-data"
import { dataEmDia } from "@/components/room-map/map-view"
import { InfoNote } from "@/components/shared/info-note"
import { Notice } from "@/components/shared/notice"
import {
  desfazerEventualidadeAction,
  previaDoDesfazerAction,
  registrarEventualidadeAction,
  salasLivresAction,
} from "@/lib/agenda/actions"
import { lerAgendaDoDia, lerEventualidades, lerSemanaDaSala } from "@/lib/agenda/dados"
import { lerResumoDoMapa } from "@/lib/mapa/dados"
import { gradesDasPlacasAction } from "@/lib/placas/actions"
import { lerSalasParaReservar } from "@/lib/reservas/dados"
import { lerSemestreDaTela } from "@/lib/server/contexto"
import { hoje } from "@/lib/server/hoje"
import { paraResultado } from "@/lib/server/resultado"
import { lerBlocosComSala } from "@/lib/salas/dados"
import { lerTurmasDoSemestre, lerTurnosComFaixas } from "@/lib/turmas/dados"

export const metadata: Metadata = {
  title: "Agenda acadêmica",
}

type Busca = Record<string, string | string[] | undefined>

const acoes = {
  registrar: registrarEventualidadeAction,
  previaDoDesfazer: previaDoDesfazerAction,
  desfazer: desfazerEventualidadeAction,
  salasLivres: salasLivresAction,
}

export default function AcademicCalendarPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Agenda acadêmica
            <InfoNote assunto="agenda" texto={explicacoesSalas.agenda} />
          </h1>
          <p className="max-w-[680px] pt-1 text-sm text-muted-foreground">{descricaoAgenda}</p>
        </div>
      </div>

      {/* O banco e o searchParams só chegam na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando a agenda…</p>}>
        <Agenda searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

/** A turma só aparece no filtro de quem consulta turmas: sem a permissão, o filtro some e a agenda fica. */
async function lerTurmasParaFiltrar() {
  try {
    return (await lerTurmasDoSemestre()).map((t) => ({ id: t.id, nome: t.nome, turnoId: t.turno.id }))
  } catch (erro) {
    if (erro instanceof SemPermissao) return []
    throw erro
  }
}

async function Agenda({ searchParams }: { searchParams: Promise<Busca> }) {
  const url = filtrosDaUrl(await searchParams)
  const dataDeHoje = hoje()
  // O resumo do mapa (para a grade exportada da semana) não depende das outras leituras: começa já.
  // O catch evita a rejeição solta se a página sair antes; o erro volta no await lá embaixo.
  const resumoPedido = url.modo === "dia" ? undefined : lerResumoDoMapa()
  resumoPedido?.catch(() => {})

  let turnos: cadastros.TurnoComFaixas[]
  let blocos: Awaited<ReturnType<typeof lerBlocosComSala>>
  let turmas: Awaited<ReturnType<typeof lerTurmasParaFiltrar>>
  let salas: Awaited<ReturnType<typeof lerSalasParaReservar>>
  let semestre: Awaited<ReturnType<typeof lerSemestreDaTela>>
  try {
    ;[turnos, blocos, turmas, salas, semestre] = await Promise.all([
      lerTurnosComFaixas(),
      lerBlocosComSala(),
      lerTurmasParaFiltrar(),
      lerSalasParaReservar(),
      lerSemestreDaTela(),
    ])
  } catch (falha) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(falha)
    return (
      <Notice tom="critico" titulo="Não deu para abrir a agenda.">
        {paraResultado(falha).motivo}
      </Notice>
    )
  }
  if (!turnos.length) {
    return (
      <Notice tom="atencao" titulo="O semestre não tem turnos com faixas de horário.">
        Cadastre os turnos e as faixas de horário antes de abrir a agenda.
      </Notice>
    )
  }

  // Fora do semestre de trabalho, a agenda abre no dia letivo mais perto dele, e diz por quê.
  const abertura = dataDeAbertura(dataDeHoje, semestre)
  const data = url.data ?? abertura.data
  const turno = turnos.find((t) => t.id === url.turnoId) ?? turnos[0]
  const salaId = url.salaId ?? salas?.[0]?.id
  const filtros = { ...url, data, turnoId: turno.id, ...(salaId === undefined ? {} : { salaId }) }
  const semanaDeDias = diasDaSemana(data)

  let dia: disponibilidade.AgendaDoDia | null = null
  let semana: disponibilidade.AgendaDoDia[] | null = null
  let eventos: disponibilidade.EventualidadesDoPeriodo | null = null
  let erro: string | undefined
  try {
    if (url.modo === "dia") {
      const fimDeSemana = [0, 6].includes(new Date(`${data}T00:00:00Z`).getUTCDay())
      ;[dia, eventos] = await Promise.all([
        fimDeSemana ? null : lerAgendaDoDia({ data, turnoId: turno.id, blocoId: url.blocoId, turmaId: url.turmaId }),
        lerEventualidades({ de: data, ate: data }),
      ])
    } else if (salaId !== undefined) {
      ;[semana, eventos] = await Promise.all([lerSemanaDaSala(salaId, data), lerEventualidades({ de: segundaDaSemana(data), ate: semanaDeDias[4], salaId })])
    }
  } catch (falha) {
    unstable_rethrow(falha)
    erro = paraResultado(falha).motivo
  }

  // A grade exportada leva a versão do mapa no rodapé, como a placa; só a semana da sala exporta.
  const exportarGrade =
    resumoPedido === undefined
      ? undefined
      : { semestre: semestre.codigo, versao: (await resumoPedido)?.versaoAtual ?? null, data: dataEmDia(dataDeHoje), gradesDasPlacas: gradesDasPlacasAction }

  return (
    <SchedulePanel
      filtros={filtros}
      dia={dia}
      semana={semana}
      eventos={eventos}
      erro={erro}
      turnos={turnos}
      blocos={blocos}
      turmas={turmas}
      salas={salas}
      hoje={dataDeHoje}
      acoes={acoes}
      exportarGrade={exportarGrade}
      aviso={url.data ? undefined : (abertura.aviso ?? undefined)}
    />
  )
}
