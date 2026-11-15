import type { Metadata } from "next"
import { CircleCheck } from "lucide-react"

import { InfoNote } from "@/components/salas/info-note"
import { explicacaoPendencias } from "@/components/salas/backlog/backlog-data"
import { BacklogPanel } from "@/components/salas/backlog/panel"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export const metadata: Metadata = {
  title: "Pendências",
}

export default function BacklogPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider delayDuration={200}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex flex-col">
            <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
              Pendências do semestre
              <InfoNote assunto="pendência" texto={explicacaoPendencias} />
            </h1>
            <p className="max-w-[600px] pt-1 text-sm text-muted-foreground">
              Turmas e aulas que precisam de atenção antes da divulgação do mapa.
              Clique no nome da turma, ou em Resolver, para tratar.
            </p>
          </div>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                aria-disabled
                className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:bg-primary"
              >
                <CircleCheck />
                Marcar versão como divulgada
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-64 text-[13px]">
              Ainda não existe divulgação de mapa no sistema: sem o serviço de
              versões, marcar a versão fica desativado.
            </TooltipContent>
          </Tooltip>
        </div>

        <BacklogPanel />
      </TooltipProvider>
    </div>
  )
}
