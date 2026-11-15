import type { Metadata } from "next"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { SchedulePanel } from "@/components/schedule/schedule-panel"
import { ImportarPlanilhaButton } from "@/components/schedule/importar-planilha-button"
import { explicacoesHorario } from "@/components/schedule/schedule-data"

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
            Importe o horário publicado pela coordenação. O sistema lê turmas, disciplinas,
            docentes, faixas de horário e laboratórios. Sem o arquivo publicado, use a
            planilha modelo.
          </p>
        </div>

        <ImportarPlanilhaButton />
      </div>

      {/*
       * O searchParams só chega na requisição. Até lá, o painel na aba padrão
       * segura o lugar, igual à tela aberta sem ?aba, para não piscar.
       */}
      <Suspense fallback={<SchedulePanel abaInicial="importacao" />}>
        {searchParams.then(({ aba }) => (
          <SchedulePanel abaInicial={aba ?? "importacao"} />
        ))}
      </Suspense>
    </div>
  )
}
