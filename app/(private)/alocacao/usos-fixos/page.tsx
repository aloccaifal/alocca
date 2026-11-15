import type { Metadata } from "next"

import { FixedUsesPanel } from "@/components/salas/uses/uses-panel"

export const metadata: Metadata = {
  title: "Usos fixos e destinações",
}

export default function FixedUsesPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Usos fixos e destinações
          </h1>
          <p className="max-w-[600px] pt-1 text-sm text-muted-foreground">
            Turnos inteiros de salas reservados no semestre. Saem das sugestões de
            alocação.
          </p>
        </div>
      </div>

      <FixedUsesPanel />
    </div>
  )
}
