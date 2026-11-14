import type { Metadata } from "next"

import { InfoNote } from "@/components/salas/info-note"
import { FitsPanel } from "@/components/salas/fits/fits-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import { descricaoEncaixes, explicacaoEncaixe } from "@/components/salas/fits/fits-data"

export const metadata: Metadata = {
  title: "Encaixes",
}

/**
 * Tela Encaixes (protótipo `telas-alocacao.js`): a lista de aulas sem sala e as
 * salas que podem recebê-las. `?aula=` abre uma aula específica — é assim que o
 * "Encaixar" da tela da turma chega aqui com a aula já escolhida.
 */
export default async function FitsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { aula } = await searchParams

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

        <FitsPanel aulaInicial={typeof aula === "string" ? aula : undefined} />
      </TooltipProvider>
    </div>
  )
}
