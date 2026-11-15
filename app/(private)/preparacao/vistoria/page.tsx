import type { Metadata } from "next"

import { InfoNote } from "@/components/salas/info-note"
import { InspectionPanel } from "@/components/salas/inspection/inspection-panel"
import { PrintFormButton } from "@/components/salas/inspection/print-form-dialog"
import { explicacoesVistoria } from "@/components/salas/inspection/inspection-data"
import { SEMESTRE_DE_TRABALHO } from "@/components/salas/semesters/semester-data"

export const metadata: Metadata = {
  title: "Vistoria",
}

/**
 * Tela Vistoria (protótipo `TELAS.vistoria`): o campus medido sala por sala, bloco
 * por bloco. A capacidade que a alocação usa nasce aqui.
 */
export default function InspectionPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Vistoria de {SEMESTRE_DE_TRABALHO}
            <InfoNote assunto="vistoria" texto={explicacoesVistoria.lista} />
          </h1>
          <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">
            Conferência de cadeiras e itens de vistoria de cada sala. A capacidade vem da
            vistoria mais recente.
          </p>
        </div>

        <PrintFormButton />
      </div>

      <InspectionPanel />
    </div>
  )
}
