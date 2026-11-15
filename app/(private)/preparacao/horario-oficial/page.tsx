import type { Metadata } from "next"
import { use } from "react"

import { InfoNote } from "@/components/salas/info-note"
import { SchedulePanel } from "@/components/salas/schedule/schedule-panel"
import { ImportarPlanilhaButton } from "@/components/salas/schedule/importar-planilha-button"
import { explicacoesHorario } from "@/components/salas/schedule/schedule-data"

export const metadata: Metadata = {
  title: "Horário oficial",
}

/**
 * Tela Horário oficial (protótipo `TELAS.horario`): importar o horário publicado e
 * conferir, na aba ao lado, o que a nova versão mudou na grade do semestre.
 */
export default function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string }>
}) {
  const { aba } = use(searchParams)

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

      <SchedulePanel abaInicial={aba ?? "importacao"} />
    </div>
  )
}
