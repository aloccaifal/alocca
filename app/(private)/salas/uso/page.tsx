import type { Metadata } from "next"

import { InfoNote } from "@/components/salas/info-note"
import { UsagePanel } from "@/components/salas/usage/usage-panel"
import { explicacoesSalas } from "@/components/salas/calendar/calendar-data"

export const metadata: Metadata = {
  title: "Uso e aproveitamento",
}

/**
 * Tela Uso e aproveitamento (protótipo `TELAS.indicadores`): taxa de uso e
 * aproveitamento por sala, mais as turmas que pedem sala menor ou maior.
 */
export default function UsagePage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Uso e aproveitamento das salas
            <InfoNote assunto="uso" texto={explicacoesSalas.uso} />
          </h1>
          <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
            Semana típica do semestre. Ajuda a ver sala sobrando e turma em sala
            grande demais.
          </p>
        </div>
      </div>

      <UsagePanel />
    </div>
  )
}
