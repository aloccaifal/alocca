import type { Metadata } from "next"

import { InfoNote } from "@/components/salas/info-note"
import { InspectionPanel } from "@/components/salas/inspection/inspection-panel"
import { explicacoesVistoria } from "@/components/salas/inspection/inspection-data"

export const metadata: Metadata = {
  title: "Vistoria",
}

/**
 * Tela Vistoria (protótipo `TELAS.vistoria`): o campus medido sala por sala. A
 * capacidade que a alocação usa nasce aqui.
 */
export default function InspectionPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-col">
        <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
          Vistoria das salas
          <InfoNote assunto="vistoria" texto={explicacoesVistoria.lista} />
        </h1>
        <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">
          Conte as cadeiras e confira os itens. O que a vistoria mede é o que a
          alocação usa como capacidade da sala.
        </p>
      </div>

      <InspectionPanel />
    </div>
  )
}
