import type { Metadata } from "next"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { FitsPanel } from "@/components/fits/fits-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import { descricaoEncaixes, explicacaoEncaixe } from "@/components/fits/fits-data"

export const metadata: Metadata = {
  title: "Encaixes",
}

export default function FitsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider delayDuration={200}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex flex-col">
            <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
              Encaixes de aulas sem sala
              <InfoNote assunto="encaixe" texto={explicacaoEncaixe} />
            </h1>
            <p className="max-w-[600px] pt-1 text-sm text-muted-foreground">
              {descricaoEncaixes}
            </p>
          </div>
        </div>

        {/*
         * O searchParams só chega na requisição. Até lá, a lista sem aula aberta
         * segura o lugar, igual à tela aberta sem ?aula, para não piscar.
         */}
        <Suspense fallback={<FitsPanel />}>
          {searchParams.then(({ aula }) => (
            <FitsPanel aulaInicial={typeof aula === "string" ? aula : undefined} />
          ))}
        </Suspense>
      </TooltipProvider>
    </div>
  )
}
