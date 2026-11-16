import type { Metadata } from "next"

import { InfoNote } from "@/components/shared/info-note"
import { ClassesPanel } from "@/components/classes/panel"
import { explicacaoTurmas } from "@/components/classes/classes-data"
import { ImportarEstimativasButton } from "@/components/classes/importar-estimativas-button"
import { NovaTurmaButton } from "@/components/classes/nova-turma-button"
import {
  TooltipProvider,
} from "@/components/ui/tooltip"

export const metadata: Metadata = {
  title: "Turmas",
}

export default function ClassesPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider delayDuration={200}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex flex-col">
            <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
              Turmas do semestre
              <InfoNote assunto="turma" texto={explicacaoTurmas} />
            </h1>
            <p className="max-w-[600px] pt-1 text-sm text-muted-foreground">
              Atribua a sala de referência de cada turma no seu turno. As aulas
              da turma herdam a sala, exceto laboratórios e disciplinas fora da
              sala. As turmas vêm do horário oficial; as que chegarem depois
              podem ser incluídas aqui.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <ImportarEstimativasButton />
            <NovaTurmaButton />
          </div>
        </div>

        <ClassesPanel />
      </TooltipProvider>
    </div>
  )
}
