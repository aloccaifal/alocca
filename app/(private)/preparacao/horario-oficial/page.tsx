import { NaoEncontrado, SemPermissao } from "@aloca/services"
import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { SchedulePanel } from "@/components/schedule/schedule-panel"
import { explicacoesHorario } from "@/components/schedule/schedule-data"
import { lerSemestreDeTrabalho } from "@/lib/server/contexto"
import { paraResultado } from "@/lib/server/resultado"
import { lerTurnosComFaixas } from "@/lib/turmas/dados"

export const metadata: Metadata = {
  title: "Horário oficial",
}

export default function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string }>
}) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Horário oficial
            <InfoNote assunto="horário oficial" texto={explicacoesHorario.tela} />
          </h1>
          <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">
            Importe o PDF do horário oficial publicado pelo D.E. O sistema lê turmas,
            disciplinas, docentes, faixas de horário e laboratórios. Sem o PDF, use a
            planilha modelo.
          </p>
        </div>
      </div>

      {/*
       * O searchParams só chega na requisição. Até lá, o painel na aba padrão
       * segura o lugar, igual à tela aberta sem ?aba, para não piscar.
       */}
      <Suspense fallback={<SchedulePanel initialTab="importacao" />}>
        <Horario searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

/**
 * As faixas do semestre dão o horário de cada aula da planilha modelo. Sem acesso a elas, ou com o banco
 * fora, a tela abre do mesmo jeito e só a planilha não grava.
 */
async function lerFaixasParaPlanilha() {
  try {
    return (await lerTurnosComFaixas()).map((t) => ({ nome: t.nome, faixas: t.faixas.map(({ ordem, inicio, fim }) => ({ ordem, inicio, fim })) }))
  } catch (erro) {
    unstable_rethrow(erro)
    if (!(erro instanceof SemPermissao)) paraResultado(erro)
    return null
  }
}

/** Sem semestre de trabalho a tela abre, e a importação diz que não tem onde gravar. */
async function lerSemestreParaImportar() {
  try {
    const { codigo, inicio, fim } = await lerSemestreDeTrabalho()
    return { codigo, inicio, fim }
  } catch (erro) {
    unstable_rethrow(erro)
    if (!(erro instanceof NaoEncontrado)) paraResultado(erro)
    return null
  }
}

async function Horario({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const [{ aba }, turnos, semestre] = await Promise.all([searchParams, lerFaixasParaPlanilha(), lerSemestreParaImportar()])
  return <SchedulePanel initialTab={aba ?? "importacao"} turnos={turnos} semestre={semestre} />
}
